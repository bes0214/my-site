/* Sample the transition from the original art. Render the opening on its clean sky and type plate. */
window.loadOpeningArtwork = function(onLoad) {
  const img = new Image();
  img.src=window.portableOpeningArt?.cover || 'assets/brand-loop.webp';
  const plate=new Image(),title=new Image(),light=new Image(),pearls=new Image(),grain=new Image();
  plate.src=window.portableOpeningArt?.plate || 'assets/brand-stage.webp';
  title.src=window.portableOpeningArt?.title || 'assets/brand-type.png';
  light.src=window.portableOpeningArt?.light || 'assets/brand-light.png';
  pearls.src=window.portableOpeningArt?.pearls || 'assets/brand-pearls.webp';
  grain.src=window.portableOpeningArt?.grain || 'assets/brand-grain.webp';
  Promise.all([img.decode(),plate.decode(),title.decode(),light.decode(),pearls.decode().catch(()=>null),grain.decode().catch(()=>null)]).then(() => {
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
    brush.drawImage(plate,0,0);
    onLoad(plate,beads,brush.getImageData(0,0,bitmap.width,bitmap.height).data,title,light,pearls,grain);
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
    uniform float aspect,opacity,artwork;
    void main(){
      float width=min(1.,1.90/aspect);
      vec2 uv=(screen-vec2(.5,.48))*vec2(1.,1./aspect)/(width*vec2(1.,676./1586.))+.5;
      vec4 sampleAtRest=texture2D(art,uv);
      vec3 color=sampleAtRest.rgb;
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
  const u=Object.fromEntries(['art','aspect','opacity','artwork'].map(k=>[k,gl.getUniformLocation(program,k)]));
  return (aspect,opacity,artwork)=>{
    if(opacity<=0)return;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(corner);gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(u.art,0);
    gl.uniform1f(u.aspect,aspect);gl.uniform1f(u.opacity,opacity);gl.uniform1f(u.artwork,artwork);
    gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(corner);gl.enable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
  };
};
