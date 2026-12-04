/* A persistent cloud of evenly sampled points travels through the film scenes and into the storyboard workspace. */
(() => {
  const canvas = document.getElementById('particles');
  const closingButton=document.querySelector('#closing [data-open-brief]');
  const gl = canvas.getContext('webgl', {alpha:true, antialias:false, depth:true, premultipliedAlpha:true});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 740px)');
  let seed = 18317;
  function random() { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; }
  const tau = Math.PI * 2;
  const openingFlowRate = 1.35;
  const finalDensity = .14;
  // Each silhouette shares the same bead identities so adjacent forms can fold into one another.
  // Project each sculpture across the viewport, including its off-screen edges.
  function industryArc(u,v,w,loose) {
    const a=u*tau,c=Math.cos(a),s=Math.sin(a);
    const x=Math.sign(c)*Math.abs(c)**.69,y=Math.sign(s)*Math.abs(s)**.69;
    const ridge=(.5+.5*Math.cos(2*a-.68))**1.55;
    const radius=Math.sqrt(w)*(1+1.2*loose),front=Math.sin(tau*v+a)*radius;
    const edge=(.17+.83*ridge)*radius*Math.cos(tau*v+a)*.043;
    return [.91+x*(.26+edge)-.045*y,.51+y*(.45+edge)-.108*x+front*edge*.16,front*(.2+.8*ridge)+.28*Math.sin(a+.68)];
  }
  const portal=[[.09,.30],[.65,.07],[.69,.77],[.12,.95]];
  function gateCorner(i,depth){
    const [x,y]=portal[i];
    return [x+(1.05-x)*.43*depth,y+(.15-y)*.43*depth];
  }
  function gates(u,v,w,loose){
    const edge=Math.floor(u*4),along=u*4-edge;
    const depth=v>.84?along:Number(v>.46);
    const a=gateCorner(edge,depth),b=gateCorner((edge+1)%4,depth);
    const t=v>.84?0:along;
    const side=(w-.5)*(.035+.033*loose),lift=Math.sin(v*81)*(.013+.018*loose);
    return [a[0]+(b[0]-a[0])*t+side,a[1]+(b[1]-a[1])*t+lift,depth-.45+side*5];
  }
  function tracks(u,v,w,loose){
    // Two low banking lines follow the coast, almost meeting at the horizon.
    const lane=v>.5?1:-1;
    const spread=.012+.022*(1-u);
    const bank=.068*Math.sin(tau*(.83*u-.14));
    const grain=(w-.5)*(.017+.024*loose)+.004*Math.sin(47*v);
    return [1.12*u-.06,.79-.16*u-bank+lane*spread+grain,
            .48*Math.cos(Math.PI*u)+lane*.15+grain*4];
  }
  function smoke(u,v,w,loose){
    // A side-lit sheet rises from one source, twists and opens into wisps.
    const edge=2*v-1,turn=1.1+u*8.1;
    const width=.009+.158*u**.93;
    const roll=turn+edge*(1.85+1.0*Math.sin(4*u));
    const drift=.32+.20*u+.074*Math.sin(u*7.8-.7)+.025*Math.sin(u*14);
    const haze=(w-.5)*(.004+.033*u)*(1+2*loose);
    return [drift+width*(Math.sin(roll)-Math.sin(turn)+edge*.45)+haze,
            1.09-1.19*u+.09*u*(Math.cos(roll)-Math.cos(turn))+haze*.55,
            .72*Math.cos(roll)+.18*edge];
  }
  function filaments(u,v,w,loose){
    // Threads bunch at the left, cross in depth, then separate into individual tips.
    const strand=Math.min(23,Math.floor(v*24));
    const angle=strand*2.399963, twist=angle+7.8*u+.72*Math.sin(5*u+angle);
    const fan=.022+.195*u+.073*Math.sin(Math.PI*u);
    const fiber=v*24-strand-.5;
    const haze=(w-.5)*(.003+.020*loose)+.0025*fiber;
    const center=.78-.26*u-.079*Math.sin(4.6*u-.25);
    return [-.09+1.27*u+(.065+.09*u)*Math.cos(twist)+.026*Math.sin(angle),
            center+fan*(.65*Math.sin(twist)+.48*Math.sin(angle)) + haze,
            .7*Math.cos(twist)+.2*Math.sin(angle)];
  }
  const shapes={fan:industryArc,frames:gates,tracking:tracks,light:smoke,cut:filaments};
  const projections={
    fan:[0,0,1,1],frames:[-.20,-.03,1.52,1.12],tracking:[0,0,1,1],
    light:[0,0,1,1],cut:[0,0,1,1]
  };
  let clearAreas=new Float32Array(16),protection=0;
  const shapePoints = {};
  let shapeFrom='fan',shapeTo='fan',shapeMix=0,flowWeight=0,sky=1;
  let smokeWeight=0,filamentWeight=0;
  let buttonDirty=true;
  let closing=0,buttonX=.5,buttonY=.5,buttonHalfHeight=.025;
  const count = compact.matches ? 23800 : 52500;
  const field = new Float32Array(count * 15);
  function strip(u,v) {
    const turn = u*2.25*Math.PI-.7;
    const width = (v-.5)*.66;
    const x = (u-.5)*2.13;
    const bend = .30*Math.sin(turn) + .41*x;
    const twist = .85*Math.sin(turn);
    return [x-.11*width, bend+width*Math.cos(twist), .38*Math.cos(turn)+width*Math.sin(twist)];
  }
  function frame(u,v,w) {
    const angle = u*tau;
    const a = Math.cos(angle), b = Math.sin(angle);
    const round = (value) => Math.sign(value)*Math.pow(Math.abs(value),.29);
    const radius = .93 + .065*v;
    const x = 1.12*radius*round(a), y = .65*radius*round(b);
    const z = (w-.5)*.56;
    return [x*.90+z*.70, y+.16*x+z*.22, z-.42*x];
  }
  for (let i=0; i<count; i++) {
    const row=i*15;
    const u=random(),v=random(),shine=random();
    // These coordinates are replaced with samples from the opening artwork on load.
    const first=[Math.cos(u*tau)*.64,Math.sin(u*tau)*.30,(v-.5)*.16];
    const band=Math.floor(random()*18);
    let ribbonU=random(), ribbonV=random();
    for (let retry=0; retry<12; retry++) {
      const sprocket=(ribbonV<.18 && ribbonV>.055)||(ribbonV>.82 && ribbonV<.945);
      const phase=(ribbonU*30)%1;
      if(!sprocket || phase<.23 || phase>.79) break;
      ribbonU=random(); ribbonV=random();
    }
    const second=strip(ribbonU,ribbonV);
    const third=frame(random(),random(),band/17);
    const noise=(random()-.5)*.012;
    const spray=i%49===0;
    for(let j=0;j<3;j++){
      if(spray){ const factor=1+random()*.37;first[j]*=factor;second[j]*=factor;third[j]*=factor; }
      field[row+j]=first[j]+noise;field[row+3+j]=second[j]+noise;field[row+6+j]=third[j]+noise;
      field[row+9+j]=(random()-.5)*3.6;
    }
    field[row+12]=Math.min(1, .08 + .54*Math.pow(u,1.4) + .20*Math.pow(v,2) + .22*random() + (shine<.065?.56:0));
    field[row+13]=random();field[row+14]=random();
  }
  // A bead follows its own contour without taking shortcuts across gate corners.
  const pathLength={fan:.029,frames:.021,tracking:.061,light:.040,cut:.048};
  function segment(name,u) {
    const half=pathLength[name]/2;
    if(name==='fan')return [(u-half+1)%1,(u+half)%1];
    const parts=name==='frames'?4:1;
    const lower=Math.floor(u*parts)/parts,upper=lower+1/parts;
    return [Math.max(lower+.000001,u-half),Math.min(upper-.000001,u+half)];
  }
  // Two signed projected offsets share the fourth float of each shape attribute.
  // This keeps both morph endpoints within the eight attributes guaranteed by WebGL 1.
  const deltaUnit=.32/2047;
  const deltaCode=value=>Math.max(0,Math.min(4095,2048+Math.round(value/deltaUnit)));
  for(const [name,shape] of Object.entries(shapes)) {
    const points=new Float32Array(count*4);
    const [left,top,width,height]=projections[name];
    for(let i=0;i<count;i++) {
      const at=i*15, out=i*4;
      const loose=Math.max(0,(field[at+14]-.957)/.043)**2;
      const [start,end]=segment(name,Math.min(field[at+13],.999999));
      const v=field[at+9]/3.6+.5,w=field[at+11]/3.6+.5;
      const a=shape(start,v,w,loose),b=shape(end,v,w,loose);
      points[out]=left+(a[0]+b[0])*.5*width;
      points[out+1]=top+(a[1]+b[1])*.5*height;
      points[out+2]=(a[2]+b[2])*.5;
      points[out+3]=deltaCode((b[0]-a[0])*width)*4096+deltaCode((b[1]-a[1])*height);
    }
    shapePoints[name]=points;
  }
  let progress=0, pointerX=0,pointerY=0, px=0,py=0, clock=0, previous=0, request=0, paused=reduced.matches;
  const pause=document.getElementById('pause');
  let paint, openingImage, openingPlane, drawVolume, uploadSamples;
  const brandColors=new Uint8Array(count*3);

  // Use the artwork's mid-blue before its full per-bead samples arrive.
  const baseBlue=[11,110,195];
  for(let i=0;i<count;i++)brandColors.set(baseBlue,i*3);
  const openingWidth=aspect=>Math.min(1,1.90/aspect);
  function smoothRange(start,end,value){
    const t=Math.max(0,Math.min(1,(value-start)/(end-start)));
    return t*t*(3-2*t);
  }
  function plateOpacity(state){
    const v=Math.max(0,Math.min(1,(state-.05)/.31));
    return 1-v*v*(3-2*v);
  }
  // ResizeObserver supplies CSS dimensions without forcing layout in the render loop.
  let viewWidth=canvas.clientWidth,viewHeight=canvas.clientHeight;
  new ResizeObserver(([entry])=>{
    buttonDirty=true;viewWidth=entry.contentRect.width;viewHeight=entry.contentRect.height;invalidate();
  }).observe(canvas);
  let renderScale=1,frameWindow=0,frameSamples=0,lastQualityDrop=0;
  if(gl) {
    // The opening plate is stationary. Composite it once underneath the moving beads.
    const plateCanvas=document.createElement('canvas');
    plateCanvas.setAttribute('aria-hidden','true');
    plateCanvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none';
    plateCanvas.hidden=true;canvas.before(plateCanvas);
    const plateContext=plateCanvas.getContext('2d',{alpha:false});
    const vs=`
      precision highp float;
      attribute vec3 aFirst,aSecond,aThird,aScatter,aSeed,aBrandColor;
      uniform float uProgress,uTime,uAspect,uDensity,uCompact,uReduced;
      uniform vec2 uPointer;
      attribute vec4 aShapeFrom,aShapeTo;
      uniform float uShapeMix,uFlow,uClosing;
      uniform vec3 uButton;
      uniform vec2 uMaterial;
      uniform vec4 uClear[4];
      uniform float uProtect;
      varying vec3 color;
      varying float opacity;
      vec2 pathDelta(float code) {
        return (vec2(floor(code/4096.),mod(code,4096.))-2048.)*${deltaUnit};
      }
      void main(){
        float state=clamp(uProgress,0.,3.);
        // On white, thin the cloud by a stable per-bead rank so the blues stay saturated.
        float density=mix(1.,${finalDensity},smoothstep(2.,3.,state));
        float rank=clamp(aScatter.y/3.6+.5,0.,1.);
        color=aBrandColor;
        // Cull transparent beads before transforming or rasterizing them.
        float maxRank=max(uFlow<1.?density+.035:0.,uFlow>0.?.565:0.);
        if(rank>maxRank || (uClosing>=1. && aSeed.z<.78)){
          gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;opacity=0.;return;
        }
        vec2 screen=vec2(0.);
        float depth=0.;
        opacity=0.;gl_PointSize=1.;
        if(uFlow<1.){
          float f=state>=3.?1.:fract(state);
          float blend=smoothstep(.12,.90,f);
          float burst=sin(blend*3.14159265)*(1.-uReduced);
          vec3 optic=aFirst;
          float spin=.12*sin(uTime*.21);
          optic.xy=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*optic.xy;
          vec3 a=state<1.?optic:(state<2.?aSecond:aThird);
          vec3 b=state>=1. && state<2.?aThird:aSecond;
          vec3 p=mix(a,b,blend);
          p+=aScatter*burst*(.61+.27*aSeed.y);
          float t=uTime*.24;
          float rot=.14*sin(t)+uPointer.x*.13;
          float tilt=.065*cos(t*.81)+uPointer.y*.08;
          p.xz=mat2(cos(rot),-sin(rot),sin(rot),cos(rot))*p.xz;
          p.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p.yz;
          float perspective=3.9/(3.9-p.z);
          float size=mix(.73,min(.70,uAspect*.82),uCompact);
          float center=mix(.00,.41,smoothstep(.20,.95,state));
          center=mix(center,.44,smoothstep(1.20,1.95,state));
          vec2 base=mix(vec2(center,.015),vec2(.03,-.26),uCompact);
          float gallery=smoothstep(.42,.93,state)*(1.-smoothstep(1.15,1.66,state))+smoothstep(2.15,2.90,state);
          screen=base+vec2(p.x/uAspect,p.y)*perspective*size*(1.+.76*gallery);
          float opening=1.-smoothstep(.10,.74,state);
          vec2 beadScreen=vec2(aFirst.x,aFirst.y*uAspect)*min(1.,1.90/uAspect)+vec2(0.,.04);
          float openingTime=uTime*${openingFlowRate};
          beadScreen+=vec2(.004*sin(aFirst.y*9.+openingTime*.52),.004*cos(aFirst.x*8.-openingTime*.48))+uPointer*.002;
          screen=mix(screen,beadScreen,opening)+opening*burst*aScatter.xy*.62;
          // Part of the same filmstrip cloud bends around the screening wall as it settles.
          float angle=aSeed.y*6.2831853+.035*sin(t);
          float thickness=1.+.16*aScatter.x;
          vec2 orbit=thickness*vec2(cos(angle),sin(angle));
          vec2 surround=mix(vec2(.40+.64*orbit.x+.13*orbit.y,-.04+.94*orbit.y),
                            vec2(.02+.94*orbit.x,-.32+.43*orbit.y),uCompact);
          screen=mix(screen,surround,gallery*smoothstep(.69,.84,aSeed.z));
          depth=-p.z*.22;
          gl_PointSize=uDensity*clamp((1.50+3.25*pow(aSeed.z,2.4))*perspective*(1.-burst*.31),.65,5.);
          float coverage=1.-smoothstep(density,density+.035,rank);
          opacity=(1.-burst*.42)*smoothstep(.06,.39,state)*coverage;
          gl_PointSize*=mix(.7,1.,smoothstep(.04,.38,state))*(1.-.32*gallery);
        }
        if(uFlow>0.){
          vec3 form=mix(aShapeFrom.xyz,aShapeTo.xyz,uShapeMix);
          float phase=fract(uTime*(.19+.08*aSeed.y)+13.73*aSeed.z+29.41*aSeed.y);
          vec2 delta=mix(pathDelta(aShapeFrom.w),pathDelta(aShapeTo.w),uShapeMix);
          float flowAlpha=smoothstep(0.,.12,phase)*(1.-smoothstep(.84,1.,phase));
          float breath=sin(uTime*.13);
          vec2 pos=form.xy+delta*(phase-.5);
          vec2 shortSide=vec2(min(1.,1./uAspect),min(1.,uAspect));
          pos+=shortSide*form.z*(vec2(.007*breath,.004*cos(uTime*.11))+uPointer*vec2(.035,.027));
          vec2 away=pos-(uPointer*.5+.5);
          float local=exp(-19.*dot(away*vec2(uAspect,1.),away*vec2(uAspect,1.)));
          pos+=away*local*.28*length(uPointer);
          screen=mix(screen,vec2(pos.x*2.-1.,1.-pos.y*2.),uFlow);
          depth=mix(depth,-form.z*.12,uFlow);
          float shellCoverage=1.-smoothstep(.53,.565,rank);
          float beadSize=(1.8+2.6*pow(aSeed.z,2.))*(1.+.17*form.z);
          // Mist uses soft grains; the filaments carry a few brighter traveling beads.
          beadSize*=1.-.25*uMaterial.x-uMaterial.y*(.62-.91*smoothstep(.90,1.,aSeed.z));
          shellCoverage*=1.-.40*uMaterial.x;
          gl_PointSize=mix(gl_PointSize,uDensity*beadSize,uFlow);
          opacity=mix(opacity,shellCoverage*flowAlpha*clamp(.9+.1*form.z,.72,1.),uFlow);
          if(uProtect>0.){
            float visibility=1.;
            for(int i=0;i<4;i++){
              vec2 d=max(max(uClear[i].xy-pos,pos-uClear[i].zw),vec2(0.));
              visibility=min(visibility,smoothstep(0.,.052,length(d*vec2(uAspect,1.))));
            }
            opacity*=mix(1.,.13+.87*visibility,uProtect*uFlow);
          }
          color*=1.+.075*uFlow*form.z;
        }
        if(uClosing>0.) {
          // The far end dissolves as beads enter; the near end disappears under the CTA.
          float travel=fract(aSeed.y+uTime*.050);
          float tail=pow(1.-travel,1.55);
          float reach=smoothstep(.78,.95,aSeed.z);
          float side=clamp((.5-uButton.x)*5.,-1.,1.);
          vec2 offset=vec2(side*.29*tail,-.16*tail-.065*sin(tail*3.14159));
          offset+=vec2(aScatter.x*.009,aScatter.z*.014)*tail;
          vec2 dest=uButton.xy+offset*reach;
          // A tilted aperture gathers the field before it folds down to the invitation.
          float gather=smoothstep(0.,.48,uClosing)*(1.-uReduced);
          float fold=smoothstep(.38,1.,uClosing);
          float angle=aSeed.y*6.2831853+.08*sin(uTime*.12);
          vec2 oval=vec2(cos(angle),sin(angle))*(1.+.065*aScatter.z);
          vec2 aperture=mix(vec2(.52,.48),uButton.xy,.24);
          aperture+=vec2(.42*oval.x,.285*oval.y-.105*oval.x);
          screen=mix(screen,vec2(2.*aperture.x-1.,1.-2.*aperture.y),gather);
          screen=mix(screen,vec2(dest.x*2.-1.,1.-dest.y*2.),fold);
          // As the invitation appears, absorb the stream inside the actual pill.
          float arrival=(.5-.5*screen.y-uButton.y)/uButton.z;
          opacity*=1.-smoothstep(.40,.64,uClosing)*smoothstep(-.45,.35,arrival);
          opacity*=1.-uClosing*(1.-smoothstep(0.,.14,travel));
        }
        gl_Position=vec4(screen,clamp(depth,-.99,.99),1.);
      }`;
    const fs=`
      precision mediump float;
      varying vec3 color;
      varying float opacity;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float r=dot(uv,uv);
        if(r>1.||opacity<=0.)discard;
        float glow=pow(max(0.,1.-length(uv+vec2(.32,.37))),3.);
        gl_FragColor=vec4(color*(1.-.24*r)+.31*glow,opacity*(1.-smoothstep(.60,1.,r)));
      }`;
    function shader(kind,source){const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
    const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,field,gl.STATIC_DRAW);
    const colorBuffer=gl.createBuffer();
    const attributes=['aFirst','aSecond','aThird','aScatter','aSeed'].map(name=>gl.getAttribLocation(program,name));
    const colorAttribute=gl.getAttribLocation(program,'aBrandColor');
    const shapeAttributes=['aShapeFrom','aShapeTo'].map(k=>gl.getAttribLocation(program,k));
    const shapeBuffers={};
    for(const [key,points] of Object.entries(shapePoints)){
      const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);shapeBuffers[key]=buf;
    }
    function bindCloud(){
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      attributes.forEach((at,i)=>{gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,3,gl.FLOAT,false,60,i*12);});
      gl.bindBuffer(gl.ARRAY_BUFFER,colorBuffer);gl.enableVertexAttribArray(colorAttribute);
      gl.vertexAttribPointer(colorAttribute,3,gl.UNSIGNED_BYTE,true,0,0);
      [shapeFrom,shapeTo].forEach((key,i)=>{
        const at=shapeAttributes[i];
        gl.bindBuffer(gl.ARRAY_BUFFER,shapeBuffers[key]);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,4,gl.FLOAT,false,0,0);
      });
    }
    uploadSamples=(pixels,title,light,pearls,grain)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,field,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER,colorBuffer);gl.bufferData(gl.ARRAY_BUFFER,brandColors,gl.STATIC_DRAW);
      openingPlane=window.createOpeningPlane(gl,shader,openingImage,pixels);
      drawVolume=window.createOpeningVolume(gl,null,shader,title,light,pearls,grain);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER,colorBuffer);gl.bufferData(gl.ARRAY_BUFFER,brandColors,gl.STATIC_DRAW);
    const uniform=Object.fromEntries(['Progress','Time','Aspect','Density','Compact','Reduced','Pointer','Flow','ShapeMix','Clear[0]','Protect','Closing','Button','Material'].map(k=>[k,gl.getUniformLocation(program,'u'+k)]));
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
    // Keep original draw order while omitting beads that the shader always culls.
    function visibleIndices(include){
      const indices=new Uint16Array(count);
      let used=0;
      for(let i=0;i<count;i++)if(include(field[i*15+10]/3.6+.5,field[i*15+14]))indices[used++]=i;
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices.subarray(0,used),gl.STATIC_DRAW);
      return {buffer,used};
    }
    const flowing=visibleIndices(rank=>rank<=.566);
    const finalPage=visibleIndices(rank=>rank<=finalDensity+.036);
    const atButton=visibleIndices((rank,shine)=>rank<=finalDensity+.036 && shine>=.779);
    let boundFrom,boundTo,plateViewWidth=0,plateViewHeight=0,plateDpr=0;
    paint=()=>{
      if(!viewWidth||!viewHeight)return;
      const atOpening=progress<=.05 && sky===1 && flowWeight===0;
      const density=Math.min(devicePixelRatio,atOpening?2:1.5,
        Math.sqrt((atOpening?4800000:1450000)/(viewWidth*viewHeight)))*renderScale;
      const w=Math.round(viewWidth*density),h=Math.round(viewHeight*density);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const state=progress;
      const cachedPlate=!!(atOpening && openingPlane && plateContext);
      if(plateCanvas.hidden===cachedPlate)plateCanvas.hidden=!cachedPlate;
      if(cachedPlate){
        // Resize and populate the backing only when its pixel dimensions change.
        if(viewWidth!==plateViewWidth || viewHeight!==plateViewHeight || devicePixelRatio!==plateDpr){
          openingPlane(w/h,1,1);
          plateCanvas.width=w;plateCanvas.height=h;
          plateContext.drawImage(canvas,0,0);
          plateViewWidth=viewWidth;plateViewHeight=viewHeight;plateDpr=devicePixelRatio;
          gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        }
        drawVolume(w,h,clock,1,px,py);boundFrom=null;
      }else if(openingPlane && sky>0){
        const plate=plateOpacity(state);
        openingPlane(w/h,sky,plate);
        if(plate>0)drawVolume(w,h,clock,sky*plate,px,py);
        boundFrom=null;
      }
      if(state<=.06 && flowWeight===0)return;
      if(boundFrom!==shapeFrom || boundTo!==shapeTo){
        bindCloud();boundFrom=shapeFrom;boundTo=shapeTo;
      }
      gl.uniform1f(uniform.Progress,state);gl.uniform1f(uniform.Time,clock);gl.uniform1f(uniform.Aspect,w/h);
      gl.uniform1f(uniform.Density,density);gl.uniform1f(uniform.Compact,+compact.matches);gl.uniform1f(uniform.Reduced,+(paused||reduced.matches));
      gl.uniform4fv(uniform['Clear[0]'],clearAreas);gl.uniform1f(uniform.Protect,protection);
      gl.uniform2f(uniform.Material,smokeWeight,filamentWeight);
      gl.uniform1f(uniform.Flow,flowWeight);gl.uniform1f(uniform.ShapeMix,shapeMix);
      gl.uniform1f(uniform.Closing,closing);gl.uniform3f(uniform.Button,buttonX,buttonY,buttonHalfHeight);
      gl.uniform2f(uniform.Pointer,px,py);
      const subset=flowWeight===1?flowing:state>=3 && flowWeight===0?(closing>=1?atButton:finalPage):null;
      if(subset){
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,subset.buffer);
        gl.drawElements(gl.POINTS,subset.used,gl.UNSIGNED_SHORT,0);
      }else gl.drawArrays(gl.POINTS,0,count);
    };
  } else {
    const ctx=canvas.getContext('2d');
    const clearSky=document.createElement('canvas');
    const sprites=document.createElement('canvas');
    const spriteSize=12;
    sprites.width=spriteSize*32;sprites.height=spriteSize;
    clearSky.width=2;clearSky.height=96;
    uploadSamples=(_pixels,title,light,pearls,grain)=>{
      drawVolume=window.createOpeningVolume(null,ctx,null,title,light,pearls,grain);
      const skyBrush=clearSky.getContext('2d');
      for(const [column,pos] of [[0,.008],[1,.992]]){
        skyBrush.drawImage(openingImage,Math.floor(pos*openingImage.width),0,1,openingImage.height,column,0,1,clearSky.height);
      }
      const swatches=Array.from({length:32},()=>[0,0,0,0]);
      for(let i=0;i<count;i++){
        const at=i*3, bin=swatches[brandColors[at+1]>>3];
        bin[0]+=brandColors[at];bin[1]+=brandColors[at+1];bin[2]+=brandColors[at+2];bin[3]++;
      }
      const brush=sprites.getContext('2d');
      for(let i=0;i<32;i++){
        const [r,g,b,n]=swatches[i];if(!n)continue;
        const x=(i+.5)*spriteSize,y=spriteSize/2;
        const shade=brush.createRadialGradient(x-1.8,y-2,0,x,y,y);
        const tint=(factor,light)=>'rgb('+[r,g,b].map(sum=>Math.min(255,Math.round(sum/n*factor+light))).join(',')+')';
        shade.addColorStop(0,tint(1,65));shade.addColorStop(.42,tint(1,0));shade.addColorStop(1,tint(.70,0));
        brush.fillStyle=shade;brush.beginPath();brush.arc(x,y,y,0,tau);brush.fill();
      }
    };
    paint=()=>{
      const w=Math.round(viewWidth),h=Math.round(viewHeight);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      ctx.clearRect(0,0,w,h);
      const state=progress;
      // Return from the frame to the filmstrip using the same scatter and easing.
      const position=state>2?4-state:state;
      const plate=plateOpacity(position), fraction=openingWidth(w/h);
      if(openingImage && sky>0){
        const imgHeight=w*fraction*openingImage.height/openingImage.width;
        const top=h*.48-imgHeight/2;
        ctx.globalAlpha=sky;
        if(top>0)ctx.drawImage(clearSky,0,0,2,1,0,0,w,top+1);
        ctx.drawImage(clearSky,0,top,w,imgHeight);
        if(top+imgHeight<h)ctx.drawImage(clearSky,0,95,2,1,0,top+imgHeight-1,w,h-top-imgHeight+1);
        ctx.globalAlpha=1;
      }
      if(openingImage && plate>0){
        const iw=w*fraction, ih=iw*openingImage.height/openingImage.width;
        const left=(w-iw)/2,top=h*.48-ih/2;
        ctx.globalAlpha=plate;
        ctx.drawImage(openingImage,left,top,iw,ih);
        ctx.globalAlpha=1;
        if(sky*plateOpacity(state)>0)drawVolume(w,h,clock,sky*plateOpacity(state),px,py);
      }
      if(plate===1 || !openingImage)return;
      const ci=Math.min(1,Math.floor(position)), f=position-ci, t=f*f*(3-2*f);
      const center=compact.matches?.515:(ci===0?.5+.205*t:.705+.015*t);
      const scale=compact.matches?Math.min(h*.35,w*.40):h*.365;
      const fade=paused?0:Math.sin(t*Math.PI)*.61;
      const tail=Math.max(0,state-2);
      const density=1-(1-finalDensity)*tail*tail*(3-2*tail);
      const from=shapePoints[shapeFrom],to=shapePoints[shapeTo];
      const shortSide=Math.min(w,h),breath=Math.sin(clock*.13),roll=Math.cos(clock*.11);
      const pointerStrength=Math.hypot(px,py);
      const gather=paused?0:smoothRange(0,.48,closing),fold=smoothRange(.38,1,closing);
      const absorption=smoothRange(.40,.64,closing);
      const apertureTurn=.08*Math.sin(clock*.12);
      const apertureX=.52+(buttonX-.52)*.24,apertureY=.48+(buttonY-.48)*.24;
      // Keep the software renderer responsive on machines without GPU support.
      const stride=Math.max(3,Math.ceil(count/6000));
      const softSize=Math.min(1.45,Math.sqrt(stride/3));
      const sway=Math.sin(clock*.24)*.14;
      const opening=1-Math.min(1,position/.65),compactView=compact.matches;
      const tubeOpacity=.93*(1-.40*smokeWeight);
      for(let i=0;i<count;i+=stride){
        const s=i*15,a=s+ci*3,b=a+3;
        const rank=field[s+10]/3.6+.5;
        const baseAlpha=rank<density?1-plate:0;
        const phase=flowWeight>0?(clock*(.19+.08*field[s+13])+13.73*field[s+14]+29.41*field[s+13])%1:0;
        const tubeAlpha=rank<.55 && flowWeight>0?tubeOpacity*smoothRange(0,.12,phase)*(1-smoothRange(.84,1,phase)):0;
        let alpha=baseAlpha*(1-flowWeight)+tubeAlpha*flowWeight;
        if(alpha<=0)continue;
        const x=field[a]*(1-t)+field[b]*t+field[s+9]*fade;
        const y=field[a+1]*(1-t)+field[b+1]*t+field[s+10]*fade;
        const z=field[a+2]*(1-t)+field[b+2]*t;
        const perspective=3.9/(3.9-z);

        const bx=w*(.5+field[s]*fraction/2),by=h*.48-field[s+1]*w*fraction/2;
        const sx=center*w+(x+sway*z)*scale*perspective;
        const sy=h*(compactView?.63:.49)-y*scale*perspective;
        let drawX=sx*(1-opening)+bx*opening,drawY=sy*(1-opening)+by*opening,size=1.7;
        if(flowWeight>0){
          const j=i*4, depth=from[j+2]+(to[j+2]-from[j+2])*shapeMix;
          const start=from[j+3],end=to[j+3],travel=(phase-.5)*deltaUnit;
          const dxCode=(1-shapeMix)*Math.floor(start/4096)+shapeMix*Math.floor(end/4096)-2048;
          const dyCode=(1-shapeMix)*(start%4096)+shapeMix*(end%4096)-2048;
          let x0=(from[j]+(to[j]-from[j])*shapeMix+dxCode*travel)*w+shortSide*depth*(.007*breath+.035*px);
          let y0=(from[j+1]+(to[j+1]-from[j+1])*shapeMix+dyCode*travel)*h+shortSide*depth*(.004*roll+.027*py);
          const dx=x0-w*(px*.5+.5),dy=y0-h*(py*.5+.5);
          const local=.28*pointerStrength*Math.exp(-19*(dx*dx+dy*dy)/(h*h));
          x0+=dx*local;y0+=dy*local;
          if(protection>0){
            let visibility=1;
            for(let k=0;k<16;k+=4){
              const dx=Math.max(0,clearAreas[k]*w-x0,x0-clearAreas[k+2]*w);
              const dy=Math.max(0,clearAreas[k+1]*h-y0,y0-clearAreas[k+3]*h);
              visibility=Math.min(visibility,smoothRange(0,.052,Math.hypot(dx,dy)/h));
            }
            alpha*=1-.87*(1-visibility)*protection*flowWeight;
          }
          drawX+=(x0-drawX)*flowWeight;drawY+=(y0-drawY)*flowWeight;
          const materialSize=1-.25*smokeWeight-filamentWeight*(.62-.91*smoothRange(.90,1,field[s+14]));
          size+=((2.1+2.8*field[s+14]**2)*(1+.17*depth)*materialSize-size)*flowWeight;
        }
        if(closing>0){
          const travel=(field[s+13]+clock*.050)%1,tail=(1-travel)**1.55;
          const r=Math.min(1,Math.max(0,(field[s+14]-.78)/.17)),reach=r*r*(3-2*r);
          const side=Math.max(-1,Math.min(1,(.5-buttonX)*5));
          const destX=w*(buttonX+(side*.29+field[s+9]*.009)*tail*reach);
          const destY=h*(buttonY+(-.16*tail-.065*Math.sin(tail*Math.PI)+field[s+11]*.014*tail)*reach);
          const angle=field[s+13]*tau+apertureTurn,radius=1+.065*field[s+11];
          const rx=Math.cos(angle)*radius,ry=Math.sin(angle)*radius;
          drawX+=(w*(apertureX+.42*rx)-drawX)*gather;
          drawY+=(h*(apertureY+.285*ry-.105*rx)-drawY)*gather;
          drawX+=(destX-drawX)*fold;drawY+=(destY-drawY)*fold;
          const arrival=(drawY/h-buttonY)/buttonHalfHeight;
          alpha*=1-absorption*smoothRange(-.45,.35,arrival);
          const fadeIn=Math.min(1,travel/.14);alpha*=1-closing*(1-fadeIn*fadeIn*(3-2*fadeIn));
        }
        if(drawX < -8 || drawX > w+8 || drawY < -8 || drawY > h+8)continue;
        size*=softSize;
        ctx.globalAlpha=alpha;
        const bin=brandColors[i*3+1]>>3;
        ctx.drawImage(sprites,bin*spriteSize,0,spriteSize,spriteSize,drawX-size/2,drawY-size/2,size,size);
      }
      ctx.globalAlpha=1;
    };
  }
  window.loadOpeningArtwork((img,beads,pixels,title,light,pearls,grain)=>{
    if(!beads.length)return;
    openingImage=img;
    for(let i=0;i<count;i++){
      const [x,y,r,g,b]=beads[Math.floor(random()*beads.length)];
      const k=i*15;field[k]=2*(x/img.width-.5);field[k+1]=2*(img.height*.5-y)/img.width;field[k+2]=(random()-.5)*.15;
      brandColors.set([r,g,b],i*3);
    }
    if(uploadSamples)uploadSamples(pixels,title,light,pearls,grain);
    document.querySelector('.stage').classList.add('art-ready');invalidate();
  });
  function draw(now){
    request=0;
    if(document.hidden)return;
    // Change quality only after sustained frame pressure, never for an isolated long frame.
    if(gl && !paused && previous){
      frameWindow+=Math.min(now-previous,100);frameSamples++;
      if(frameSamples>=45){
        const mean=frameWindow/frameSamples;
        if(mean>24){renderScale=Math.max(.80,renderScale-.10);lastQualityDrop=now;}
        else if(mean<17.5 && now-lastQualityDrop>6000 && renderScale<1)renderScale=Math.min(1,renderScale+.05);
        frameSamples=0;frameWindow=0;
      }
    }
    const elapsed=!paused&&previous?Math.min((now-previous)/1000,.06):0;
    clock+=elapsed;
    previous=now;
    const follow=1-Math.exp(-elapsed*5.5);
    px+=(pointerX-px)*follow;py+=(pointerY-py)*follow;
    if(closing>0 && buttonDirty){
      buttonDirty=false;
      const view=canvas.getBoundingClientRect(),button=closingButton.getBoundingClientRect();
      buttonX=(button.left+button.width/2-view.left)/view.width;
      buttonY=(button.top+button.height/2-view.top)/view.height;
      buttonHalfHeight=Math.max(1,button.height/2)/view.height;
    }
    paint();
    if(!paused)invalidate();
  }
  function invalidate(){if(!request&&!document.hidden)request=requestAnimationFrame(draw);}
  function pauseState(){
    pause.textContent=paused?'播放动效':'暂停动效';
    pause.setAttribute('aria-pressed',String(paused));pause.classList.toggle('paused',paused);invalidate();
  }
  pause.addEventListener('click',()=>{paused=!paused;previous=0;pauseState();});
  reduced.addEventListener('change',()=>{paused=reduced.matches;previous=0;pauseState();});
  document.addEventListener('pointermove',e=>{
    if(paused || e.pointerType==='touch')return;
    pointerX=e.clientX/innerWidth*2-1;pointerY=e.clientY/innerHeight*2-1;
  });
  function releasePointer(){pointerX=0;pointerY=0;}
  document.documentElement.addEventListener('pointerleave',releasePointer);
  window.addEventListener('blur',releasePointer);
  document.addEventListener('visibilitychange',()=>{previous=0;if(document.hidden)releasePointer();invalidate();});
  const refreshButton=()=>{buttonDirty=true;invalidate();};
  new ResizeObserver(refreshButton).observe(closingButton);
  closingButton.addEventListener('transitionend',refreshButton);
  window.particleScene={set(value,from,to,mix,weight,skyOpacity,closingProgress,rects,maskWeight){
    progress=value;flowWeight=weight;sky=skyOpacity;
    shapeFrom=from||to||'fan';shapeTo=to||from||'fan';shapeMix=mix;
    smokeWeight=(1-mix)*Number(shapeFrom==='light')+mix*Number(shapeTo==='light');
    filamentWeight=(1-mix)*Number(shapeFrom==='cut')+mix*Number(shapeTo==='cut');
    buttonDirty=true;closing=closingProgress;clearAreas=rects;protection=maskWeight;
    invalidate();
  }};
  window.addEventListener('resize',invalidate);
  pauseState();invalidate();
})();
