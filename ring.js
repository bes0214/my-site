(() => {
  const canvas = document.querySelector('#mobius');
  const stage = canvas.parentElement;
  const poster = stage.querySelector('img');
  const readyPoster = () => { if (poster.naturalWidth) stage.classList.add('poster-ready'); };
  poster.addEventListener('load', readyPoster);
  readyPoster();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // The WebGL shader is too heavy for software rendering and low-end GPUs:
  // it renders a couple of frames then locks the browser. Static poster +
  // lightweight CSS motion is the default. Opt in with ?ring=webgl only on
  // capable hardware.
  if (!new URLSearchParams(location.search).has('ring')) return;
  const gl = canvas.getContext('webgl', {alpha:true, antialias:true, premultipliedAlpha:false, powerPreference:'low-power'});
  if (!gl) return;
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return;

  const vertex = `
  attribute vec3 position, normal;
  attribute vec2 surface;
  varying vec3 P, N;
  varying vec2 st;
  uniform vec3 angles;
  mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
  mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
  mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
  void main(){
    mat3 rot=rz(angles.z)*rx(angles.x)*ry(angles.y);
    P=rot*position; N=rot*normal; st=surface;
    float w=1.0-P.z*.085;
    gl_Position=vec4(P.xy*.495,-P.z*.23,w);
  }`;
  const fragment = `
  precision highp float;
  varying vec3 P,N;varying vec2 st;
  float band(float x,float c,float w){return exp(-pow((x-c)/w,2.));}
  void main(){
    vec3 n=normalize(N);
    vec3 v=normalize(vec3(-P.xy*.09,1.));
    n=faceforward(n,-v,n);
    vec3 r=reflect(-v,n);
    float fresnel=pow(1.-max(dot(n,v),0.),2.4);
    float hi=r.y+.37*r.x;
    float strip=band(hi,.34,.11);
    float seam=band(r.x-.35*r.z,-.71,.04);
    float dark=band(hi,-.13,.18);
    vec3 titanium=mix(vec3(.10,.25,.39),vec3(.66,.84,.94),.50+.50*r.y);
    vec3 c=titanium*(1.-.63*dark);
    c+=vec3(.46,.56,.63)*strip+vec3(.16,.55,.64)*seam;
    c+=vec3(.17,.26,.39)*band(r.y+.44*r.z,-.60,.14);
    float edge=smoothstep(.9,.993,abs(st.y));
    float filament=pow(.5+.5*cos(6.28318*st.y*7.),16.);
    c+=vec3(.055,.15,.19)*filament;
    c=mix(c,vec3(.67,.94,1.),.41*fresnel+.29*edge);
    float alpha=clamp(.37+.35*fresnel+.27*dark+.19*strip+.28*edge,.37,.92);
    gl_FragColor=vec4(clamp(c,0.,1.),alpha);
  }`;
  function shader(type,source) {
    const s=gl.createShader(type); gl.shaderSource(s,source); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program); if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  function surface(u,t) {
    // The elliptical centreline carries exactly one half-turn per circuit.
    const x=Math.cos(u), y=Math.sin(u), major=1.59, minor=.82;
    const outward=Math.hypot(x/major,y/minor);
    const twist=.5*u+.78;
    const width=.35*Math.cos(t), thickness=.038*Math.sin(t);
    const radial=width*Math.cos(twist)-thickness*Math.sin(twist);
    return [major*x+radial*x/(major*outward),
            minor*y+radial*y/(minor*outward),
            width*Math.sin(twist)+thickness*Math.cos(twist)];
  }
  const vertices=[], indices=[], rows=212, cols=44, tau=2*Math.PI;
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const u=tau*i/rows,t=tau*j/cols,p=surface(u,t);
    const du=surface(u+.0001,t).map((a,k)=>a-p[k]),dt=surface(u,t+.0001).map((a,k)=>a-p[k]);
    const n=[du[1]*dt[2]-du[2]*dt[1],du[2]*dt[0]-du[0]*dt[2],du[0]*dt[1]-du[1]*dt[0]];
    const l=Math.hypot(...n);vertices.push(...p,...n.map(x=>x/l),u,Math.cos(t));
    if(i<rows&&j<cols){const a=i*(cols+1)+j,b=a+cols+1;indices.push(a,b,a+1,a+1,b,b+1);}
  }
  const vertexBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  [['position',3,0],['normal',3,12],['surface',2,24]].forEach(([name,size,offset])=>{
    const loc=gl.getAttribLocation(program,name);if(loc>=0){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,32,offset);}
  });
  const elements=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  const angles=gl.getUniformLocation(program,'angles');gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
  let progress=0,visible=true,raf=0,last=0,slow=0,stopped=false;
  function paint(time){
    if(stopped)return;
    const pixel=Math.min(devicePixelRatio||1,1);
    const size=Math.min(640,Math.max(1,Math.round(stage.offsetWidth*pixel)));
    if(canvas.width!==size||canvas.height!==size){canvas.width=size;canvas.height=size;gl.viewport(0,0,size,size);}
    const t=motion.matches?0:time*.00021;
    gl.uniform3f(angles,-.30+.79*progress+.035*Math.sin(t),-.12+1.02*Math.sin(progress*Math.PI)+.34*progress+.035*Math.sin(t*.76),-.34-.42*progress+.025*Math.sin(t*.6));
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    stage.classList.add('running');
  }
  function frame(time){
    raf=0;if(stopped||!visible||document.hidden)return;
    if(time-last>50||motion.matches){
      const t0=performance.now();
      paint(time);last=time;
      // If a frame takes too long repeatedly, stop the WebGL loop and show
      // the static poster instead of locking up the browser.
      if(performance.now()-t0>28){if(++slow>=6){stopped=true;stage.classList.remove('running');return}}else slow=0;
    }
    if(!motion.matches)raf=requestAnimationFrame(frame);
  }
  function wake(){if(!stopped&&!raf&&visible&&!document.hidden)raf=requestAnimationFrame(frame);}
  window.addEventListener('ring-scroll',e=>{progress=e.detail;wake()});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake()}).observe(stage);
  new ResizeObserver(()=>{paint(performance.now());wake()}).observe(stage);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();visible=false;stage.classList.remove('running')});
  
  document.addEventListener('visibilitychange',wake);motion.addEventListener('change',wake);
  paint(0);wake();
})();
