/* Use the supplied artwork as the settled frame, then release its blue beads into the live cloud. */
window.loadOpeningArtwork = function(onLoad) {
  const img = new Image();
  const guard = new Image();
  img.src=window.portableOpeningArt?.cover || 'assets/brand-loop.webp';
  guard.src=window.portableOpeningArt?.mask || 'assets/brand-motion.png';
  const readyGuard=guard.decode().then(()=>guard).catch(()=>null);
  Promise.all([img.decode(),readyGuard]).then(([,motionMask]) => {
    const bitmap = document.createElement('canvas');
    bitmap.width = img.naturalWidth;
    bitmap.height = img.naturalHeight;
    const brush = bitmap.getContext('2d', {willReadFrequently:true});
    brush.drawImage(img,0,0);
    const pixels = brush.getImageData(0,0,bitmap.width,bitmap.height).data;
    const beads = [];
    for (let y=0; y<bitmap.height; y+=2) {
      for (let x=0; x<bitmap.width; x+=2) {
        const offset=4*(y*bitmap.width+x);
        const r=pixels[offset],g=pixels[offset+1],b=pixels[offset+2];
        if(b-r>61 && b-g>14 && g>r+13) beads.push([x,y,r,g,b]);
      }
    }
    // Alpha is the allowed displacement, including a feathered guard around letter edges.
    // Keep the original opaque image for the 2D fallback.
    let mask;
    if(motionMask){
      brush.drawImage(motionMask,0,0);
      mask=brush.getImageData(0,0,bitmap.width,bitmap.height).data;
    }
    for(let i=3;i<pixels.length;i+=4)pixels[i]=mask ? mask[i-3] : 0;
    onLoad(img,beads,pixels);
  }).catch(()=>{});
};

window.createOpeningPlane = function(gl,shader,img,pixels) {
  const vertex=shader(gl.VERTEX_SHADER,`
    attribute vec2 corner;
    varying vec2 screen;
    void main(){
      screen=vec2(.5+.5*corner.x,.5-.5*corner.y);
      gl_Position=vec4(corner,0.,1.);
    }`);
  const fragment=shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    varying vec2 screen;
    uniform sampler2D art;
    uniform float aspect,time,opacity,artwork;
    uniform vec2 pointer;
    void main(){
      float width=min(1.,1.90/aspect);
      vec2 uv=(screen-vec2(.5,.48))*vec2(1.,1./aspect)/(width*vec2(1.,676./1586.))+.5;
      vec4 sampleAtRest=texture2D(art,uv);
      float bead=smoothstep(.17,.34,sampleAtRest.b-sampleAtRest.r)*sampleAtRest.a;
      vec2 ripple=vec2(sin(uv.y*7.+time*.52),cos(uv.x*8.-time*.48));
      vec2 drift=bead*(ripple*vec2(.0037,.0058)+pointer*vec2(.002,.003));
      vec3 color=texture2D(art,uv+drift).rgb;
      color+=bead*.028*pow(max(0.,sin(uv.x*19.+uv.y*13.-time*.82)),7.);
      float boundary=uv.y<.5 ? 0. : 1.;
      vec3 edge=mix(texture2D(art,vec2(.09,boundary)).rgb,texture2D(art,vec2(.91,boundary)).rgb,clamp(uv.x,0.,1.));
      float inside=smoothstep(-.045,.095,min(uv.y,1.-uv.y));
      if(artwork<1.){
        vec3 clean=mix(texture2D(art,vec2(.008,uv.y)).rgb,texture2D(art,vec2(.992,uv.y)).rgb,clamp(uv.x,0.,1.));
        color=mix(clean,color,artwork);
      }
      color=mix(edge,color,inside);
      gl_FragColor=vec4(color*opacity,opacity);
    }`);
  const program=gl.createProgram();
  gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const corner=gl.getAttribLocation(program,'corner');
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,img.naturalWidth,img.naturalHeight,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  const u=Object.fromEntries(['art','aspect','time','opacity','pointer','artwork'].map(k=>[k,gl.getUniformLocation(program,k)]));
  return (aspect,time,opacity,px,py,artwork)=>{
    if(opacity<=0)return;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(corner);gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(u.art,0);
    gl.uniform1f(u.aspect,aspect);gl.uniform1f(u.time,time);gl.uniform1f(u.opacity,opacity);gl.uniform1f(u.artwork,artwork);gl.uniform2f(u.pointer,px,py);
    gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(corner);gl.enable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
  };
};
