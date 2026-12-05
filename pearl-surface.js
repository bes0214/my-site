// The matte and lighting follow the posed ribbon. The bead map has no start
// frame: its two ends tile in both directions on the same continuous track.
window.createPearlSurface = function(gl, shader, photograph, grain, matte, table, stepCount, circulationRate) {
  const range=.94,tau=Math.PI*2,pivotX=750,pivotY=338,camera=3.9*530;
  const arc=new Float32Array(stepCount+1);
  for(let i=0;i<stepCount;i++){
    const a=i*8,b=((i+1)%stepCount)*8;
    arc[i+1]=arc[i]+Math.hypot(table[b]-table[a],table[b+1]-table[a+1]);
  }
  for(let i=0;i<stepCount;i++)arc[i]/=arc[stepCount];
  arc[stepCount]=1;
  function focusAt(i){
    const j=(i%stepCount)*8;
    const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
    return Math.min(1,smooth((table[j+1]-230)/220)+.54*smooth((table[j]-1050)/185));
  }
  function signedTravel(time){return time*circulationRate*.0311*12%1;}
  function crossTravel(time){return 2.4*Math.sin(time*.17)/52;}
  function grainTile(half){
    const c=document.createElement('canvas');c.width=grain.width;c.height=grain.height/2;
    c.getContext('2d').drawImage(grain,0,half*c.height,c.width,c.height,0,0,c.width,c.height);
    return c;
  }
  const nearTile=grainTile(0),farTile=grainTile(1);

  if(gl){
    const vertex=shader(gl.VERTEX_SHADER,`
      precision highp float;
      attribute vec4 station;
      attribute vec4 section;
      attribute vec3 surface;
      uniform vec2 viewport;
      uniform float scale,time;
      uniform vec4 rotation;
      varying vec2 strip,art;
      varying vec2 fold;
      varying float focus,acrossTube,surfaceRadius;
      void main(){
        float u=section.x,across=section.y,radius=section.z;
        acrossTube=across;surfaceRadius=radius;
        float depth=sqrt(max(0.,1.-across*across));
        float swell=2.8*sin(u*6.283185*2.-time*.68)+1.3*sin(u*6.283185*3.-time*.52);
        float roll=12.56637*u-time*.36;
        float restRadius=radius;
        radius*=1.+.09*sin(roll);
        swell+=3.4*cos(roll);
        vec2 pos=station.xy+station.zw*(radius*across+swell);
        float z=(station.y-338.)*.82+radius*depth;
        vec2 pivot=vec2(750.,338.);
        vec2 local=(pos-pivot)*vec2(1.,-1.)*(1.-z/2067.);
        float xx=rotation.x*local.x+rotation.y*z,zz=rotation.x*z-rotation.y*local.x;
        float yy=rotation.z*local.y+rotation.w*zz,viewZ=rotation.z*zz-rotation.w*local.y;
        pos=pivot+vec2(xx,-yy)*2067./(2067.-viewZ);
        strip=vec2(surface.y,.5+across*restRadius/224.);focus=surface.z;art=pos/vec2(1586.,676.);
        fold=vec2(section.w,surface.x);
        vec2 screen=vec2(.5,.48)+(pos-vec2(793.,338.))*scale/viewport;
        gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      }`);
    const fragment=shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec2 strip,art,fold;
      varying float focus,acrossTube,surfaceRadius;
      uniform sampler2D pearls,letters,nearBeads,farBeads;
      uniform float opacity;
      uniform vec2 grainOffset;
      ${openingArcFill.shader}
      void main(){
        // Lighting and width belong to this bend. Grain alone travels, on a
        // seamless tile in physical coordinates shared by the entire loop.
        vec2 uv=strip*vec2(12.,224./52.)-grainOffset;
        vec3 detail=mix(texture2D(farBeads,uv).rgb,texture2D(nearBeads,uv).rgb,focus);
        vec2 litUV=strip+vec2(0.,(detail.g-.5)*2./224.);
        vec4 base=texture2D(pearls,litUV);
        vec3 signedDetail=detail*2.-1.;
        vec3 color=base.rgb+max(signedDetail,0.)*(1.-base.rgb)+min(signedDetail,0.)*base.rgb;
        vec4 type=texture2D(letters,art);
        // Keep the continuous underpainting inside the core. The moving beads
        // alone describe the silhouette and the narrow turn through the O.
        float width=mix(.56,.94,smoothstep(17.,32.,surfaceRadius));
        float core=1.-smoothstep(width*.48,width,abs(acrossTube));
        float alpha=base.a*core*fold.y*(1.-type.a*(1.-type.r*smoothstep(.47,.53,fold.x)))*opacity;
        gl_FragColor=vec4(lightUpperArc(color,art,0.),alpha);
      }
`);
    const program=gl.createProgram();
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const rows=12, stride=11,vertices=new Float32Array((stepCount+1)*(rows+1)*stride);
    const triangles=new Uint16Array(stepCount*rows*6);
    let v=0,k=0;
    for(let i=0;i<=stepCount;i++){
      const j=(i%stepCount)*8;
      for(let row=0;row<=rows;row++){
        vertices.set([table[j],table[j+1],table[j+2],table[j+3],i/stepCount,
          range*(row*2/rows-1),table[j+4],table[j+5],table[j+6],arc[i],focusAt(i)],v);v+=stride;
        if(i===stepCount||row===rows)continue;
        const a=i*(rows+1)+row,b=a+rows+1;
        triangles.set([a,b,a+1,a+1,b,b+1],k);k+=6;
      }
    }
    const verts=gl.createBuffer(),indices=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,verts);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangles,gl.STATIC_DRAW);
    function texture(image,repeat){
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      let source=image;
      const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      if(image.width>limit){
        source=document.createElement('canvas');source.width=limit;source.height=image.height;
        source.getContext('2d').drawImage(image,0,0,source.width,source.height);
      }
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }
    const lightTexture=texture(photograph,false),nearTexture=texture(nearTile,true),farTexture=texture(farTile,true);

    const attrs=['station','section','surface'].map(k=>gl.getAttribLocation(program,k));
    const loc=Object.fromEntries(['pearls','letters','time','opacity','scale','viewport','rotation','grainOffset','nearBeads','farBeads'].map(k=>[k,gl.getUniformLocation(program,k)]));
    return (w,h,time,opacity,rotation,scale)=>{
      gl.useProgram(program);gl.disable(gl.DEPTH_TEST);
      gl.bindBuffer(gl.ARRAY_BUFFER,verts);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
      attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i===2?3:4,gl.FLOAT,false,44,i*16);});
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,matte);gl.uniform1i(loc.letters,0);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,lightTexture);gl.uniform1i(loc.pearls,1);
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,nearTexture);gl.uniform1i(loc.nearBeads,2);
      gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,farTexture);gl.uniform1i(loc.farBeads,3);
      gl.uniform1f(loc.time,time);gl.uniform1f(loc.opacity,opacity);gl.uniform1f(loc.scale,scale);gl.uniform2f(loc.grainOffset,signedTravel(time),crossTravel(time));
      gl.uniform2f(loc.viewport,w,h);gl.uniform4fv(loc.rotation,rotation);
      gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_SHORT,0);
      attrs.forEach(a=>gl.disableVertexAttribArray(a));gl.enable(gl.DEPTH_TEST);
    };
  }

  // Compose the same moving, seamless grain in physical arc coordinates before
  // projecting it into the two depth layers used by the software renderer.
  const material=document.createElement('canvas');material.width=2048;material.height=160;
  const w=material.width,h=material.height,brush=material.getContext('2d');
  const detail=document.createElement('canvas');detail.width=w;detail.height=h;
  const grainBrush=detail.getContext('2d');
  const farPattern=brush.createPattern(farTile,'repeat'),nearPattern=grainBrush.createPattern(nearTile,'repeat');
  const focusMask=grainBrush.createLinearGradient(0,0,w,0);
  for(let i=0;i<=stepCount;i+=8)focusMask.addColorStop(arc[i],'rgba(0,0,0,'+focusAt(i)+')');
  function drawGrain(c,pattern,dx,dy){
    c.save();
    const sx=w/(12*grain.width),sy=h*52/(224*nearTile.height);
    c.setTransform(sx,0,0,sy,dx,dy);c.fillStyle=pattern;
    c.fillRect(-dx/sx,-dy/sy,w/sx,h/sy);c.restore();
  }
  // Keep the sharp/soft transition in the bead texture, then apply hard light
  // only once, so a focus change cannot brighten the cross-section.
  const combined=document.createElement('canvas');combined.width=w;combined.height=h;
  const combinedBrush=combined.getContext('2d');
  const radii=new Float32Array(stepCount),swells=new Float32Array(stepCount);
  return (layers,time,rotation)=>{
    const dx=signedTravel(time)*w/12,dy=crossTravel(time)*h*52/224;
    drawGrain(combinedBrush,farPattern,dx,dy);
    grainBrush.globalCompositeOperation='source-over';drawGrain(grainBrush,nearPattern,dx,dy);
    grainBrush.globalCompositeOperation='destination-in';grainBrush.fillStyle=focusMask;grainBrush.fillRect(0,0,w,h);
    combinedBrush.drawImage(detail,0,0);
    brush.globalCompositeOperation='copy';brush.drawImage(photograph,0,0,w,h);
    brush.globalCompositeOperation='hard-light';brush.drawImage(combined,0,0);
    brush.globalCompositeOperation='destination-in';brush.drawImage(photograph,0,0,w,h);

    const [cy,sy,cp,sp]=rotation;
    for(let i=0;i<stepCount;i+=2){
      const phase=tau*i/stepCount,roll=2*phase-time*.36;
      radii[i]=table[i*8+4]*(1+.09*Math.sin(roll));
      swells[i]=3.4*Math.cos(roll)+2.8*Math.sin(2*phase-time*.68)+1.3*Math.sin(3*phase-time*.52);
    }
    function project(j,cross){
      const r=radii[j/8],swell=swells[j/8];
      const px=table[j]+table[j+2]*(r*cross+swell),py=table[j+1]+table[j+3]*(r*cross+swell);
      const z=(table[j+1]-pivotY)*.82+r*Math.sqrt(Math.max(0,1-cross*cross));
      const planar=1-z/camera,lx=(px-pivotX)*planar,ly=(pivotY-py)*planar;
      const xx=cy*lx+sy*z,zz=cy*z-sy*lx,yy=cp*ly+sp*zz;
      const persp=camera/(camera-cp*zz+sp*ly);
      return [pivotX+xx*persp,pivotY-yy*persp];
    }
    for(let i=0;i<stepCount;i+=2){
      const j=i*8,next=(i+2)%stepCount*8;
      if(table[j+6]<.01)continue;
      const c=layers[Number(table[j+5]>.5)],sx=c.canvas.width/1586,sy=c.canvas.height/676;
      const t=Math.max(0,Math.min(1,(table[j+4]-17)/15));
      const coreWidth=.56+.38*t*t*(3-2*t);
      const coreOpacity=.66*table[j+6];
      if(coreOpacity<.01)continue;
      // Follow the changing tangent on both sides of a tight bend. Using one
      // parallelogram across the full width leaves gaps at the inside edge.
      const bands=12;
      for(let row=0;row<bands;row++){
        const lower=range*(row*2/bands-1),upper=lower+2*range/bands,mid=(lower+upper)*.5;
        const edge=Math.max(0,Math.min(1,(Math.abs(mid)/coreWidth-.48)/.52));
        if(edge===1)continue;
        c.globalAlpha=coreOpacity*(1-edge*edge*(3-2*edge));
        const p=project(j,lower),r=project(j,upper);
        const center=project(j,mid),nextCenter=project(next,mid);
        const dx=nextCenter[0]-center[0],dy=nextCenter[1]-center[1];
        c.setTransform(dx*sx,dy*sy,(r[0]-p[0])*sx,(r[1]-p[1])*sy,p[0]*sx,p[1]*sy);
        const radius=table[j+4],top=h*(.5+lower*radius/224),height=h*(upper-lower)*radius/224;
        c.drawImage(material,w*arc[i],top,w*(arc[i+2]-arc[i]),height,-.04,-.012,1.10,1.024);
      }

    }
    for(const c of layers){c.globalAlpha=1;c.setTransform(c.canvas.width/1586,0,0,c.canvas.height/676,0,0);}
  };
};

