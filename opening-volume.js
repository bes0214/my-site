// Both the opening loop and the later sculptures use the same studio lighting and pearl finish.
const studioPearls=(()=>{
  const palette=[[170,170,194],[119,134,158],[43,74,115]];
  const paletteGL=palette.map(rgb=>'vec3('+rgb.map(n=>(n/255).toFixed(5)).join(',')+')');
  function smooth(lo,hi,value){
    const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));
    return t*t*(3-2*t);
  }
  function pigmentPosition(x,y,depth){
    return smooth(-.6,.65,(x-.51)*3+(y-.48)*1.12+.16*Math.sin(x*15+y*7)+.15*depth);
  }
  function pigmentAt(t) {
    const half=t<.5?0:1,f=smooth(half*.5,(half+1)*.5,t);
    return palette[half].map((channel,k)=>channel+(palette[half+1][k]-channel)*f);
  }
  const shader=`
      vec3 studioPearl(vec2 xy,float r,vec3 glass,vec4 material,vec2 artCenter) {
        float z=sqrt(1.-r);
        float diffuse=clamp(dot(vec3(xy,z),vec3(-.39,-.61,.69)),0.,1.);
        // The sampled studio light supplies the broad bends of blue and cyan.
        // Keep broad reflection on the lit rim and narrow glints on individual beads.
        float key=smoothstep(.34,.83,glass.g);
        float body=.57+.14*material.w+.24*key+.16*material.y+.13*diffuse+.10*(material.x-.5);
        vec3 blue=glass*body-vec3(.025,.022,.015)*(1.-key);
        float cobalt=smoothstep(.17,.36,glass.b-glass.g);
        blue+=vec3(0.,.015,.080)*cobalt*(1.-key);
        float pearl=smoothstep(.78,.995,material.y)*(.10+.35*cobalt+.12*key);
        blue=mix(blue,vec3(.61,.83,1.),pearl);
        float glint=pow(diffuse,11.)*(.27+.36*cobalt+.58*key)*(.52+.48*material.x);
        float rim=pow(1.-z,2.)*(.10+.20*key);
        blue=mix(blue,vec3(.94,.98,1.),clamp(1.35*glint+rim,0.,1.));
        // The pigment follows the bend while the sampled glass supplies the moving reflection.
        float t=smoothstep(-.6,.65,(artCenter.x-.51)*3.+(artCenter.y-.48)*1.12+
                             .16*sin(artCenter.x*15.+artCenter.y*7.)+.15*material.w);
        vec3 pigment=mix(mix(${paletteGL[0]},${paletteGL[1]},smoothstep(0.,.5,t)),
                         ${paletteGL[2]},smoothstep(.5,1.,t));
        float value=dot(blue,vec3(.23,.58,.19));
        vec3 flow=pigment*(.55+1.30*value);
        flow=mix(flow,mix(pigment,vec3(1.),.90),.83*smoothstep(.54,.94,value));
        return flow;
      }`;
  const atlases=new Map();
  function atlasFor(compact){
    if(atlases.has(compact))return atlases.get(compact);
    // Bake sphere shading into an atlas indexed by pigment, illumination and bead finish.
    const cell=compact?10:16,tones=compact?24:36,hues=compact?16:24,variants=compact?6:8;
    const atlas=document.createElement('canvas');
    atlas.width=tones*cell;atlas.height=hues*variants*cell;
    const brush=atlas.getContext('2d'),swatches=brush.createImageData(atlas.width,atlas.height);
    for(let hue=0;hue<hues;hue++){
      const pigment=pigmentAt(hue/(hues-1));
      for(let tone=0;tone<tones;tone++){
        const light=tone/(tones-1);
        for(let variant=0;variant<variants;variant++){
          const finish=variant/(variants-1);
          const top=(hue*variants+variant)*cell;
          for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
            const dx=2*(x+.5)/cell-1,dy=2*(y+.5)/cell-1,r=dx*dx+dy*dy;
            if(r>=1)continue;
            const diffuse=Math.max(0,-.39*dx-.61*dy+.69*Math.sqrt(1-r));
            const value=light*(.63+.19*light+.16*finish+.15*diffuse)+diffuse**11*(.44+.55*light);
            const glint=.83*smooth(.54,.94,value);
            const offset=4*((top+y)*atlas.width+tone*cell+x);
            for(let k=0;k<3;k++){
              const base=pigment[k]*(.55+1.30*value);
              swatches.data[offset+k]=base+(229.5+.10*pigment[k]-base)*glint;
            }
            swatches.data[offset+3]=255*smooth(0,.34,1-r);
          }
        }
      }
    }
    brush.putImageData(swatches,0,0);
    const result={atlas,cell,hues,tones,variants};
    atlases.set(compact,result);
    return result;
  }
  function lightShift(time){return .072*Math.sin(time*.34)+.023*Math.sin(time*.57);}
  // Unwrap the existing photograph of the studio light along the loop, retaining
  // both the long specular streaks and the dimmer light on either side.
  const profiles=new WeakMap();
  function lightProfile(light,track){
    if(profiles.has(light))return profiles.get(light);
    const sample=document.createElement('canvas');
    sample.width=light.width;sample.height=light.height;
    const ctx=sample.getContext('2d',{willReadFrequently:true});ctx.drawImage(light,0,0);
    const source=ctx.getImageData(0,0,light.width,light.height).data;
    const width=track.length/8,height=32,pixels=new Uint8Array(width*height*4);
    for(let i=0;i<width;i++)for(let j=0;j<height;j++){
      const at=i*8,across=(2*(j+.5)/height-1)*track[at+4];
      const x=Math.max(0,Math.min(light.width-1,Math.floor((track[at]+track[at+2]*across)*light.width/1586)));
      const y=Math.max(0,Math.min(light.height-1,Math.floor((track[at+1]+track[at+3]*across)*light.height/676)));
      const src=4*(y*light.width+x),dst=4*(j*width+i);
      pixels[dst]=source[src];pixels[dst+1]=source[src+1];pixels[dst+2]=source[src+2];pixels[dst+3]=255;
    }
    const result={width,height,pixels};profiles.set(light,result);return result;
  }
  return {shader,atlas:atlasFor,pigmentPosition,pigmentAt,lightShift,lightProfile};
})();

// A soft fill across the two upper bends lifts their shaded side while the
// original studio light continues to model each bead and travel around the loop.
const openingArcFill=(()=>{
  const lilac=[.39,.33,.53],ice=[.24,.54,.64];
  const glColor=rgb=>'vec3('+rgb.map(v=>v.toFixed(2)).join(',')+')';
  const shader=`
    vec3 lightUpperArc(vec3 bead,vec2 art,float depth) {
      float arc=smoothstep(.145,.235,art.x)*(1.-smoothstep(.675,.767,art.x))*
                (1.-smoothstep(.435,.545,art.y));
      float pigment=smoothstep(-.6,.65,(art.x-.51)*3.+(art.y-.48)*1.12+
                               .16*sin(art.x*15.+art.y*7.)+.15*depth);
      vec3 fill=mix(${glColor(lilac)},${glColor(ice)},smoothstep(0.,.48,pigment));
      return bead+(1.-clamp(bead,0.,1.))*arc*fill;
    }`;
  function smooth(a,b,x){
    const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
    return t*t*(3-2*t);
  }
  function weight(x,y){
    return smooth(.145,.235,x)*(1-smooth(.675,.767,x))*(1-smooth(.435,.545,y));
  }
  function gains(hue){
    const t=smooth(0,.48,hue);
    return lilac.map((v,i)=>v+(ice[i]-v)*t);
  }
  // Bake the fill into a second bead atlas once. Both atlases retain white
  // glints and use the same alpha contour and shading around each sphere.
  function litAtlas(source,cell,hues,variants){
    const result=document.createElement('canvas');
    result.width=source.width;result.height=source.height;
    const ctx=result.getContext('2d');ctx.drawImage(source,0,0);
    const image=ctx.getImageData(0,0,result.width,result.height),data=image.data;
    const rowLength=result.width*4*cell*variants;
    for(let hue=0;hue<hues;hue++){
      const gain=gains(hue/(hues-1)),end=rowLength*(hue+1);
      for(let i=rowLength*hue;i<end;i+=4)if(data[i+3]){
        for(let k=0;k<3;k++)data[i+k]+=(255-data[i+k])*gain[k];
      }
    }
    ctx.putImageData(image,0,0);return result;
  }
  return {shader,weight,gains,litAtlas};
})();

// The guide is in the original artwork's pixel coordinates. Each station gives the
// centre of the tube, its radius and whether it passes in front of the wordmark.
window.createOpeningVolume = function(gl, ctx, shader, title, light, pearls, grain, compact, onLightProfile) {
  const W=1586,H=676,TAU=2*Math.PI,steps=512;
  const guide=[
    [248,331,15,0],[295,283,29,0],[360,244,32,0],[425,237,34,0],[504,251,34,0],
    [613,280,32,0],[660,281,35,0],[754,241,37,0],[855,194,43,0],[963,153,52,0],
    [1055,137,58,0],[1126,143,62,0],[1191,172,58,0],[1230,216,54,0],
    [1241,277,54,0],[1213,351,54,0],[1159,411,52,0],[1075,460,48,0],
    [953,502,46,1],[823,528,49,1],[703,525,46,1],[593,508,38,1],
    [491,478,29,1],[425,449,21,1],[395,426,16,1],[379,409,14,0],
    [374,391,15,0],[381,375,15,0],[401,362,15,0],[431,348,14,0],
    [364,315,12,0],[309,351,12,0],[257,371,12,0]
  ];
  const samples=[];
  let length=0,prev=null;
  function spline(a,b,c,d,t){return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*b-3*c+d-a)));}
  for(let i=0;i<guide.length;i++){
    const at=j=>guide[(i+j+guide.length)%guide.length];
    for(let j=0;j<16;j++){
      const t=j/16,a=at(-1),b=at(0),c=at(1),d=at(2);
      const q=[0,1,2].map(k=>spline(a[k],b[k],c[k],d[k],t));
      const front=b[3]+(c[3]-b[3])*t;
      // Both ends of the fold disappear inside the N and O.
      const k=i+t;
      const visible=k<28.65?1:k<29?(29-k)/.35:k<32?0:k-32;
      if(prev)length+=Math.hypot(q[0]-prev[0],q[1]-prev[1])*Math.sqrt(Math.max(10,q[2])/38);
      samples.push([...q,front,visible,length]);prev=q;
    }
  }
  length+=Math.hypot(prev[0]-guide[0][0],prev[1]-guide[0][1])*Math.sqrt(guide[0][2]/38);
  samples.push([...samples[0].slice(0,5),length]);
  const route=[];let station=0;
  for(let i=0;i<steps;i++){
    const target=i*length/steps;
    while(samples[station+1][5]<target)station++;
    const a=samples[station],b=samples[station+1],f=(target-a[5])/(b[5]-a[5]);
    route.push(a.slice(0,5).map((v,k)=>v+(b[k]-v)*f));
  }
  const table=new Float32Array(steps*8);
  for(let i=0;i<steps;i++){
    const a=route[(i+steps-1)%steps],b=route[(i+1)%steps],q=route[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const twist=.72*Math.sin(TAU*i/steps+.7);
    table.set([q[0],q[1],(a[1]-b[1])/len,(b[0]-a[0])/len,q[2],q[3],q[4],twist],i*8);
  }
  if(onLightProfile)onLightProfile(studioPearls.lightProfile(light,table));
  let seed=91273;
  function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  const circulationRate=.80;
  const hasPearls=pearls?.naturalWidth>0 && grain?.naturalWidth>0;
  const fullCount=gl?(hasPearls?24000:46000):(hasPearls?4200:13500);
  const count=compact?Math.round(fullCount*.44):fullCount;
  const seeds=new Float32Array(count*8);
  for(let i=0;i<count;i++){
    const k=i/count, shell=k<.38?0:k<.80?1:k<.988?2:3;
    const r=shell===0?.77*Math.sqrt(random()):shell===1?.38+.54*Math.sqrt(random()):shell===2?.76+.24*random():.98+.12*random()**2;
    let size=(shell===0?5.0:shell===1?3.6:shell===2?2.9:2.2)*( .68+.85*random()**1.5);
    if(shell===3)size*=.84;
    if(compact)size*=1.24;
    // Broad, loosely grouped helices make the moving interior legible through gaps.
    const phase=random();
    const angle=(i%4)*TAU/4+TAU*phase*2+(random()-.5)*2.3;
    seeds.set([phase,r,angle,.5+shell*.13+random()*.12,
      size,random(),circulationRate*(.028+shell*.0031)*( .95+.10*random()),shell],i*8);
  }

  // A shorter surface mesh follows the same centreline at phone scale. Bead motion
  // and moving reflections still interpolate all 512 stations in both renderers.
  function createSurface(photograph,matte){
    if(!hasPearls)return null;
    const stride=compact?4:1,surfaceSteps=steps/stride;
    let surfaceTable=table;
    if(compact){
      surfaceTable=new Float32Array(surfaceSteps*8);
      for(let i=0;i<surfaceSteps;i++){
        const offset=i*stride*8;
        surfaceTable.set(table.subarray(offset,offset+8),i*8);
      }
    }
    return window.createPearlSurface(gl,shader,photograph,grain,matte,surfaceTable,surfaceSteps,circulationRate);
  }

  // Slide the photographed reflection along the tube in station coordinates.
  // The centreline and local radius keep the sampled light on the same side of each bend.
  function lightOffset(time) {
    return steps * studioPearls.lightShift(time);
  }

  const scaleFor=(width,height)=>Math.min(width,1.9*height)/W;
  // Match the storyboard camera and use its already-eased pointer. The art plane is
  // calibrated at neutral, so the photographed silhouette and lettering stay registered.
  const pivotX=750,pivotY=338,camera=3.9*530;
  function viewRotation(x,y){
    const yaw=x*.13,pitch=y*.08;
    return [Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch)];
  }
  // The near lip exits in front of the lower-right part of O, while the
  // left wall of its counter still occludes the return. Store that wall
  // separately so both renderers use the same cut at every pointer angle.
  const counterX=335,counterY=316;
  const counter=document.createElement('canvas');counter.width=112;counter.height=144;
  const wall=counter.getContext('2d');
  wall.drawImage(title,-counterX,-counterY);
  const cx=375-counterX,cy=407-counterY;
  const fade=wall.createLinearGradient(cx,cy,cx+1.6,cy+.8);
  fade.addColorStop(0,'#000');fade.addColorStop(1,'transparent');
  wall.globalCompositeOperation='source-in';wall.fillStyle=fade;wall.fillRect(0,0,counter.width,counter.height);

  if(gl){
    const vertex=shader(gl.VERTEX_SHADER,`
      precision highp float;
      attribute vec4 lane,bead;
      uniform sampler2D path,illumination;
      uniform float time,scale,lightShift;
      uniform vec2 viewport;
      uniform vec4 rotation;
      varying vec4 material;varying vec3 glass;
      varying vec2 artCenter;
      varying vec2 spriteUV;
      varying float front,coverage;
      void track(float index,out vec2 center,out vec4 frame,out vec2 fold){
        float u=(mod(index,512.)+.5)/512.;
        vec4 p=texture2D(path,vec2(u,.125));
        center=vec2(dot(p.rg,vec2(65280.,255.)),dot(p.ba,vec2(65280.,255.)))/65535.*vec2(1586.,676.);
        vec4 q=texture2D(path,vec2(u,.375));
        frame=vec4(q.xy*2.-1.,q.z*84.,q.w);
        fold=texture2D(path,vec2(u,.625)).rg;
      }
      void main(){
        float u=fract(lane.x+time*bead.z)*512.,i=floor(u);
        vec2 ca,cb,va,vb;vec4 fa,fb;
        track(i,ca,fa,va);track(i+1.,cb,fb,vb);
        vec2 center=mix(ca,cb,fract(u));vec4 frame=mix(fa,fb,fract(u));
        vec2 fold=mix(va,vb,fract(u));front=frame.w;coverage=fold.x;
        float angle=lane.z+(fold.y*2.-1.)+time*(.32+.12*lane.y)+.48*sin(6.283185*u/512.-time*.22);
        float across=lane.y*cos(angle),depth=lane.y*sin(angle);
        // Resolve the crossing per bead at the plane of the letter face.
        // Front/back ordering switches inside the aperture rather than bleeding over the ink.
        front=smoothstep(.47,.53,front+.12*depth);
        float swell=2.8*sin(u*(6.283185/512.)*2.-time*.68)+1.3*sin(u*(6.283185/512.)*3.-time*.52);
        // A long travelling compression carries the whole cross-section along the bend.
        float roll=12.56637*u/512.-time*.36;
        frame.z*=1.+.09*sin(roll);
        swell+=3.4*cos(roll);
        vec2 pos=center+frame.xy*frame.z*(across+.17*depth);
        float sampleU=mod(u+lightShift,512.);
        vec2 la,lb,unusedA,unusedB;vec4 lightFrameA,lightFrameB;
        track(floor(sampleU),la,lightFrameA,unusedA);
        track(floor(sampleU)+1.,lb,lightFrameB,unusedB);
        vec4 lightFrame=mix(lightFrameA,lightFrameB,fract(sampleU));
        vec2 lightPos=mix(la,lb,fract(sampleU))+lightFrame.xy*lightFrame.z*(across+.17*depth);
        glass=texture2D(illumination,lightPos/vec2(1586.,676.)).rgb;
        pos+=frame.xy*swell;
        float z=(center.y-${pivotY}.)*.82+frame.z*depth;
        vec2 pivot=vec2(${pivotX}.,${pivotY}.);
        vec2 local=(pos-pivot)*vec2(1.,-1.)*(1.-z/${camera}.);
        float turnedX=rotation.x*local.x+rotation.y*z;
        float turnedZ=rotation.x*z-rotation.y*local.x;
        float turnedY=rotation.z*local.y+rotation.w*turnedZ;
        float viewZ=rotation.z*turnedZ-rotation.w*local.y;
        float perspective=${camera}./(${camera}.-viewZ);
        pos=pivot+vec2(turnedX,-turnedY)*perspective;
        float facing=clamp(.49+.46*(-.33*frame.x*across-.78*frame.y*across+.57*depth),0.,1.);
        float focus=smoothstep(245.,495.,center.y)*.68+smoothstep(1060.,1250.,center.x)*.26;
        material=vec4(facing,bead.y,focus,depth);
        artCenter=pos/vec2(1586.,676.);
        vec2 screen=vec2(.5,.48)+(pos-vec2(793.,338.))*scale/viewport;
        gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),-.46*depth-.12*front,1.);
        gl_PointSize=max(1.1,bead.x*mix(.42,1.,smoothstep(12.,32.,frame.z))*scale*1.10*(.89+.30*depth)*(1.12+.26*focus));
        spriteUV=gl_PointSize/(scale*vec2(1586.,676.));
      }`);
    const fragment=shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D letters;
      uniform float opacity;
      varying vec4 material;varying vec3 glass;varying vec2 artCenter,spriteUV;varying float front,coverage;
      ${studioPearls.shader}
      ${openingArcFill.shader}
      void main(){
        vec2 xy=gl_PointCoord*2.-1.;
        float r=dot(xy,xy);
        if(r>=1. || coverage<.01)discard;
        vec4 type=texture2D(letters,artCenter+(gl_PointCoord-.5)*spriteUV);
        float alpha=(1.-smoothstep(.55+.24*material.z,1.,r))*(1.-type.a*(1.-type.r*front))*coverage*opacity;
        if(alpha<.018)discard;
        vec3 pearl=studioPearl(xy,r,glass,material,artCenter);
        gl_FragColor=vec4(lightUpperArc(pearl,artCenter,material.w),alpha);
      }`);
    const program=gl.createProgram();gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const bytes=new Uint8Array(steps*4*4);
    for(let i=0;i<steps;i++){
      const at=i*8,j=i*4,x=Math.round(table[at]/W*65535),y=Math.round(table[at+1]/H*65535);
      bytes.set([x>>8,x&255,y>>8,y&255],j);
      bytes.set([Math.round(127.5*(table[at+2]+1)),Math.round(127.5*(table[at+3]+1)),Math.round(table[at+4]/84*255),Math.round(table[at+5]*255)],steps*4+j);
      bytes.set([Math.round(table[at+6]*255),Math.round(127.5*(table[at+7]+1)),0,255],steps*8+j);
    }
    function texture(filter){
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;
    }
    const lookup=texture(gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,steps,4,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    const lighting=texture(gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,light);
    const typeMap=document.createElement('canvas');typeMap.width=title.width;typeMap.height=title.height;
    const ink=typeMap.getContext('2d');ink.drawImage(title,0,0);ink.globalCompositeOperation='source-atop';ink.drawImage(counter,counterX,counterY);
    const matte=texture(gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,typeMap);
    const surface=createSurface(pearls,matte);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,seeds,gl.STATIC_DRAW);
    const lane=gl.getAttribLocation(program,'lane'),bead=gl.getAttribLocation(program,'bead');
    const loc=Object.fromEntries(['path','illumination','letters','scale','viewport','time','opacity','rotation','lightShift'].map(k=>[k,gl.getUniformLocation(program,k)]));
    return (w,h,time,opacity,x,y)=>{
      const scale=scaleFor(w,h),rotation=viewRotation(x,y);
      if(surface)surface(w,h,time,opacity*.34,rotation,scale);
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.enableVertexAttribArray(lane);gl.vertexAttribPointer(lane,4,gl.FLOAT,false,32,0);
      gl.enableVertexAttribArray(bead);gl.vertexAttribPointer(bead,4,gl.FLOAT,false,32,16);
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,lighting);gl.uniform1i(loc.illumination,2);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,lookup);gl.uniform1i(loc.path,1);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,matte);gl.uniform1i(loc.letters,0);
      gl.uniform1f(loc.lightShift,lightOffset(time));gl.uniform1f(loc.scale,scale);gl.uniform2f(loc.viewport,w,h);gl.uniform1f(loc.time,time);
      gl.uniform1f(loc.opacity,opacity);gl.uniform4fv(loc.rotation,rotation);
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.drawArrays(gl.POINTS,0,count);
      gl.disableVertexAttribArray(lane);gl.disableVertexAttribArray(bead);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    };
  }

  // Use the same tracks and volume coordinates when WebGL is unavailable.
  const lightMap=document.createElement('canvas');
  lightMap.width=light.width;lightMap.height=light.height;
  const reader=lightMap.getContext('2d');reader.drawImage(light,0,0);
  const lighting=reader.getImageData(0,0,light.width,light.height).data;
  const layers=[document.createElement('canvas'),document.createElement('canvas')];
  const brushes=layers.map(c=>c.getContext('2d'));
  const {atlas,cell,hues,tones,variants}=studioPearls.atlas(compact);
  const {pigmentPosition,pigmentAt}=studioPearls;
  const litAtlas=openingArcFill.litAtlas(atlas,cell,hues,variants);
  // Tint the diffuse underlayer once in the same arc coordinates as its moving grain.
  function tintedPearls(){
    const diffuse=document.createElement('canvas');diffuse.width=2048;diffuse.height=160;
    const surfaceBrush=diffuse.getContext('2d');surfaceBrush.drawImage(pearls,0,0,diffuse.width,diffuse.height);
    const map=surfaceBrush.getImageData(0,0,diffuse.width,diffuse.height);
    const arc=[0];
    for(let i=0;i<steps;i++){
      const a=route[i],b=route[(i+1)%steps];
      arc.push(arc[i]+Math.hypot(b[0]-a[0],b[1]-a[1]));
    }
    let station=0;
    for(let x=0;x<diffuse.width;x++){
      const distance=x/diffuse.width*arc[steps];
      while(station<steps-1 && distance>=arc[station+1])station++;
      const q=route[station],next=route[(station+1)%steps];
      const f=(distance-arc[station])/(arc[station+1]-arc[station]);
      const u=(q[0]+(next[0]-q[0])*f)/W,v=(q[1]+(next[1]-q[1])*f)/H;
      const hue=pigmentPosition(u,v,0),pigment=pigmentAt(hue);
      const fill=openingArcFill.weight(u,v),gain=openingArcFill.gains(hue);
      for(let y=0;y<diffuse.height;y++){
        const at=4*(y*diffuse.width+x),v=(.23*map.data[at]+.58*map.data[at+1]+.19*map.data[at+2])/255;
        for(let k=0;k<3;k++){
          const color=pigment[k]*(.55+1.3*v);
          map.data[at+k]=color+Math.max(0,255-color)*fill*gain[k];
        }
      }
    }
    surfaceBrush.putImageData(map,0,0);return diffuse;
  }
  const surface=hasPearls && createSurface(tintedPearls(),null);
  return (w,h,time,opacity,x,y)=>{
    const iw=Math.min(w,h*1.9),ih=iw*H/W,scale=Math.min(1,iw/W),left=(w-iw)/2,top=h*.48-ih/2;
    for(const [i,layer] of layers.entries()){
      const width=Math.max(1,Math.round(W*scale)),height=Math.max(1,Math.round(H*scale));
      if(layer.width!==width || layer.height!==height){layer.width=width;layer.height=height;}
      brushes[i].setTransform(layer.width/W,0,0,layer.height/H,0,0);brushes[i].clearRect(0,0,W,H);
    }
    const rotation=viewRotation(x,y),[cy,sy,cp,sp]=rotation;
    if(surface)surface(brushes,time,rotation);
    const lightShift=lightOffset(time);
    for(let i=0;i<count;i++){
      const a=i*8,u=((seeds[a]+time*seeds[a+6])%1)*steps,j=Math.floor(u),f=u-j;
      const k=j*8,n=((j+1)%steps)*8;
      const lerp=i=>table[k+i]+(table[n+i]-table[k+i])*f;
      const visible=lerp(6);if(visible<.02)continue;
      const angle=seeds[a+2]+lerp(7)+time*(.32+.12*seeds[a+1])+.48*Math.sin(TAU*u/steps-time*.22),r=seeds[a+1];
      const across=r*Math.cos(angle),depth=r*Math.sin(angle),roll=2*TAU*u/steps-time*.36;
      const radius=lerp(4)*(1+.09*Math.sin(roll)),shift=radius*(across+.17*depth);
      const nx=lerp(2),ny=lerp(3);
      let bx=lerp(0)+nx*shift,by=lerp(1)+ny*shift;
      const sampleU=(u+lightShift+steps)%steps,station=Math.floor(sampleU);
      const aLight=station*8,bLight=((station+1)%steps)*8,blend=sampleU-station;
      const lightAt=index=>table[aLight+index]+(table[bLight+index]-table[aLight+index])*blend;
      const lightCross=lightAt(4)*(across+.17*depth);
      const lightX=lightAt(0)+lightAt(2)*lightCross,lightY=lightAt(1)+lightAt(3)*lightCross;
      const col=Math.max(0,Math.min(light.width-1,Math.floor(lightX/W*light.width)));
      const row=Math.max(0,Math.min(light.height-1,Math.floor(lightY/H*light.height)));
      const tone=Math.round(lighting[4*(row*light.width+col)+1]*(tones-1)/255);
      const swell=2.8*Math.sin(u*TAU/steps*2-time*.68)+1.3*Math.sin(u*TAU/steps*3-time*.52);
      bx+=nx*(swell+3.4*Math.cos(roll));by+=ny*(swell+3.4*Math.cos(roll));
      const z=(lerp(1)-pivotY)*.82+radius*depth,plane=1-z/camera;
      const lx=(bx-pivotX)*plane,ly=(pivotY-by)*plane;
      const turnedX=cy*lx+sy*z,turnedZ=cy*z-sy*lx;
      const turnedY=cp*ly+sp*turnedZ,viewZ=cp*turnedZ-sp*ly;
      const perspective=camera/(camera-viewZ);
      bx=pivotX+turnedX*perspective;by=pivotY-turnedY*perspective;
      const facing=.49+.46*(-.33*nx*across-.78*ny*across+.57*depth);
      const variant=Math.max(0,Math.min(variants-1,Math.round((seeds[a+5]+.42*(facing-.5))*(variants-1))));
      const size=seeds[a+4]*(.42+.58*Math.min(1,Math.max(0,(lerp(4)-12)/20)))*(1.52+.43*depth),brush=brushes[Number(lerp(5)+.12*depth>.5)];
      brush.globalAlpha=visible;
      const uArt=bx/W,vArt=by/H,fill=openingArcFill.weight(uArt,vArt);
      const hue=Math.round(pigmentPosition(uArt,vArt,depth)*(hues-1));
      const atlasX=tone*cell,atlasY=(hue*variants+variant)*cell,left=bx-size/2,top=by-size/2;
      brush.drawImage(fill===1?litAtlas:atlas,atlasX,atlasY,cell,cell,left,top,size,size);
      if(fill>0 && fill<1){
        brush.globalAlpha=visible*fill;
        brush.drawImage(litAtlas,atlasX,atlasY,cell,cell,left,top,size,size);
      }
    }
    brushes[0].globalAlpha=1;brushes[0].globalCompositeOperation='destination-out';brushes[0].drawImage(title,0,0,W,H);
    brushes[0].globalCompositeOperation='source-over';
    brushes[1].globalAlpha=1;brushes[1].globalCompositeOperation='destination-out';brushes[1].drawImage(counter,counterX,counterY);
    brushes[1].globalCompositeOperation='source-over';
    ctx.globalAlpha=opacity;for(const layer of layers)ctx.drawImage(layer,left,top,iw,ih);ctx.globalAlpha=1;
  };
};
