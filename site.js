(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.hero');
  const track = hero.parentElement;
  const words = [...document.querySelectorAll('.word')];
  let scrollFrame=0;
  function compose(){
    scrollFrame=0;
    const rect=track.getBoundingClientRect();
    const p=reduced.matches?0:Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height-hero.offsetHeight)));
    const x=p*2;
    hero.style.setProperty('--word-x',(-100*x)+'%');
    words.forEach((word,i)=>word.style.setProperty('--turn',Math.max(-1,Math.min(1,i-x))*23+'deg'));
    hero.style.setProperty('--ring-x',Math.sin(p*Math.PI*1.8)*Math.min(95,innerWidth*.075)+'px');
    hero.style.setProperty('--ring-y',-Math.sin(p*Math.PI)*hero.offsetHeight*.05+'px');
    hero.style.setProperty('--ring-s',1+.13*Math.sin(p*Math.PI)+.13*p);
    hero.style.setProperty('--progress',p);
    window.dispatchEvent(new CustomEvent('ring-scroll',{detail:p}));
  }
  function schedule(){if(!scrollFrame)scrollFrame=requestAnimationFrame(compose)}
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);reduced.addEventListener('change',schedule);compose();
  const entrance = new IntersectionObserver(entries=>{
    entries.forEach(({target,isIntersecting})=>{if(isIntersecting){target.classList.add('play');entrance.unobserve(target)}});
  },{threshold:.13});
  document.querySelectorAll('.reveal,.frame,.shelf').forEach(el=>entrance.observe(el));

  // Each mask is drawn from the local glyph stroke or the button outline.
  // The rest of its canvas stays completely transparent.
  const pointer = matchMedia('(hover:hover) and (pointer:fine)');
  if(pointer.matches){
    const code='render(frame)  ::  camera.move  /  CN.ONE  + 1  /  ';
    const targets=[...document.querySelectorAll('[data-edge],[data-rim]')];
    targets.forEach(el=>{
      const rim=el.hasAttribute('data-rim');
      el.classList.add('edge-host');
      let layer,ink,ctx,stamp,w=0,h=0,d=1,x=0,y=0,frame=0,active=false,alpha=0,last=0;
      function build(){
        if(!layer){
          layer=document.createElement('canvas');layer.className='edge-film';layer.setAttribute('aria-hidden','true');
          el.append(layer);ctx=layer.getContext('2d');stamp=document.createElement('canvas');ink=stamp.getContext('2d');
        }
        w=el.offsetWidth;h=el.offsetHeight;d=Math.min(devicePixelRatio||1,1.5);
        if(!w||!h)return;
        layer.width=stamp.width=Math.ceil(w*d);layer.height=stamp.height=Math.ceil(h*d);
        ctx.setTransform(d,0,0,d,0,0);ink.setTransform(d,0,0,d,0,0);ink.strokeStyle='#fff';
        if(rim){ink.lineWidth=3;ink.beginPath();ink.roundRect(1.5,1.5,w-3,h-3,h/2);ink.stroke();return}
        const style=getComputedStyle(el),size=parseFloat(style.fontSize);
        ink.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
        if('letterSpacing' in ink)ink.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
        ink.textBaseline='alphabetic';ink.lineJoin='round';ink.lineWidth=Math.max(1.6,Math.min(6.5,size*.038));
        const label=el.firstChild.textContent,metrics=ink.measureText(label);
        const asc=metrics.fontBoundingBoxAscent??size*.82,desc=metrics.fontBoundingBoxDescent??size*.18;
        ink.strokeText(label,0,(h-asc-desc)/2+asc);
      }
      function draw(now){
        frame=0;
        const dt=Math.max(8,Math.min(40,now-last));last=now;
        alpha+=((active?1:0)-alpha)*(1-Math.exp(-dt/72));
        ctx.clearRect(0,0,w,h);if(alpha<.017&&!active)return;
        const radius=Math.min(100,Math.max(56,innerWidth*.06)),left=Math.max(0,x-radius),right=Math.min(w,x+radius);
        const top=Math.max(0,y-radius),bottom=Math.min(h,y+radius);
        ctx.globalCompositeOperation='source-over';ctx.fillStyle=rim?'#e88762':'#a44834';ctx.fillRect(left,top,right-left,bottom-top);
        ctx.font='bold 10px monospace';ctx.fillStyle='#fff2d7';ctx.textBaseline='top';
        const period=Math.max(12,ctx.measureText(code).width);
        for(let row=Math.floor(top/11);row<=Math.ceil(bottom/11);row++){
          const phase=reduced.matches?0:(now*.035*(row%2?1:-1)+row*24);
          let start=left+((phase-left)%period)-period;
          let guard=0;
          for(;start<right&&guard++<200;start+=period)ctx.fillText(code,start,row*11);
        }
        ctx.globalCompositeOperation='destination-in';ctx.drawImage(stamp,0,0,w,h);
        const feather=ctx.createRadialGradient(x,y,0,x,y,radius);
        feather.addColorStop(0,'rgba(0,0,0,'+alpha+')');feather.addColorStop(.38,'rgba(0,0,0,'+alpha*.91+')');feather.addColorStop(1,'transparent');
        ctx.fillStyle=feather;ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
        if(active||alpha>.017)frame=requestAnimationFrame(draw);
      }
      function wake(){if(!frame)frame=requestAnimationFrame(draw)}
      function move(e){const r=el.getBoundingClientRect();x=(e.clientX-r.left)*w/r.width;y=(e.clientY-r.top)*h/r.height;wake()}
      el.addEventListener('pointerenter',e=>{build();active=true;move(e)});
      el.addEventListener('pointermove',move);el.addEventListener('pointerleave',()=>{active=false;if(layer)wake()});
    });
  }

  const covers=[...document.querySelectorAll('.cover')], shelf=document.querySelector('.shelf');
  let index=0, shelfVisible=false, previewsPaused=false;
  const formats=['mpJKm','PNMBC','gQvc5'];
  const dialog=document.querySelector('#player'), full=document.querySelector('#full-film');
  function syncPreviews(){
    // Only the centred cover plays its preview video. The other two stay on
    // static posters — same look, a third of the decoding/compositing load.
    covers.forEach((cover,i)=>{
      const v=cover.querySelector('video');
      if(!shelfVisible||document.hidden||dialog.open||previewsPaused||i!==index){v.pause();return}
      if(!v.getAttribute('src'))v.src=v.dataset.src;
      v.muted=true;v.play().catch(()=>{});
    });
  }
  new IntersectionObserver(([e])=>{shelfVisible=e.isIntersecting;syncPreviews()},{threshold:.02}).observe(shelf);
  document.addEventListener('visibilitychange',syncPreviews);
  const total=covers.length;
  const count=document.querySelector('#film-count');
  let position=0, targetPosition=0, pitch=0, stripFrame=0;
  function paintStrip(value){
    position=value;
    for(const [i,cover] of covers.entries()){
      let slot=i-position;
      slot-=total*Math.round(slot/total);
      const distance=Math.min(1,Math.abs(slot));
      cover.style.setProperty('--travel',(slot*pitch).toFixed(2)+'px');
      cover.style.setProperty('--parallax',(slot*-6.5).toFixed(3)+'%');
      cover.style.setProperty('--exposure',(1-distance*.30).toFixed(3));
    }
  }
  function measureStrip(){
    pitch=covers[0].offsetHeight+Math.max(8,Math.min(15,shelf.clientWidth*.017));
    paintStrip(position);shelf.classList.add('strip-ready');
  }
  new ResizeObserver(measureStrip).observe(shelf);measureStrip();
  function go(next){
    cancelAnimationFrame(stripFrame);targetPosition=next;
    index=((Math.round(next)%total)+total)%total;
    covers.forEach((cover,i)=>{
      const relative=(i-index+total)%total;
      cover.dataset.pos=relative===total-1?-1:relative;
    });
    count.textContent=String(index+1).padStart(2,'0')+' / '+String(total).padStart(2,'0');
    syncPreviews();
    const from=position,distance=next-from,started=performance.now(),duration=670;
    if(reduced.matches||Math.abs(distance)<.002){paintStrip(next);return}
    function step(now){
      const t=Math.min(1,(now-started)/duration);
      const eased=t<.45?Math.pow(t/.45,2.1)*.45:1-.55*Math.pow((1-t)/.55,3.2);
      paintStrip(from+distance*eased);
      if(t<1)stripFrame=requestAnimationFrame(step);
    }
    stripFrame=requestAnimationFrame(step);
  }
  function select(delta){go(targetPosition+delta)}
  function canScrollToFilm(){
    const rect=shelf.getBoundingClientRect();
    // Wrap around: first <-> last. Claim the wheel whenever the shelf is
    // centred in the viewport, regardless of which film is current.
    return rect.top<innerHeight*.52 && rect.bottom>innerHeight*.40;
  }
  document.querySelector('#prev').onclick=()=>select(-1);
  document.querySelector('#next').onclick=()=>select(1);
  shelf.addEventListener('keydown',e=>{
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();select(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1);
    } else if(e.target===shelf&&['Enter',' '].includes(e.key)){e.preventDefault();covers[index].click()}
  });
  const toggle=document.querySelector('#preview-toggle');
  toggle.onclick=()=>{
    previewsPaused=!previewsPaused;
    toggle.setAttribute('aria-pressed',previewsPaused);
    toggle.setAttribute('aria-label',previewsPaused?'播放动态封面':'暂停动态封面');
    toggle.firstElementChild.textContent=previewsPaused?'▷':'Ⅱ';syncPreviews();
  };
  let lastWheel=-Infinity,lastWheelDirection=0,wheelSum=0,wheelClaimed=false;
  shelf.addEventListener('wheel',e=>{
    if(e.ctrlKey)return;
    const horizontal=Math.abs(e.deltaX)>Math.abs(e.deltaY);
    const delta=(horizontal?e.deltaX:e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
    if(!delta)return;
    const now=performance.now(),direction=Math.sign(delta);
    if(now-lastWheel>155||direction!==lastWheelDirection){wheelSum=0;wheelClaimed=false}
    lastWheel=now;lastWheelDirection=direction;
    if(wheelClaimed){e.preventDefault();return}
    if(!horizontal&&!canScrollToFilm(direction))return;
    wheelSum+=Math.abs(delta);e.preventDefault();
    if(wheelSum>=18){wheelClaimed=true;select(direction)}
  },{passive:false});

  let touch=null,lastSwipe=-Infinity;
  shelf.addEventListener('touchstart',e=>{
    touch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,base:targetPosition,axis:null,delta:0}:null;
  },{passive:true});
  shelf.addEventListener('touchmove',e=>{
    if(!touch||e.touches.length!==1)return;
    const dx=touch.x-e.touches[0].clientX,dy=touch.y-e.touches[0].clientY;
    if(!touch.axis){
      if(Math.max(Math.abs(dx),Math.abs(dy))<7)return;
      touch.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
      if(touch.axis==='y'&&!canScrollToFilm()){touch=null;return}
      cancelAnimationFrame(stripFrame);
    }
    if(!e.cancelable){touch=null;go(targetPosition);return}
    e.preventDefault();touch.delta=touch.axis==='x'?dx:dy;
    const fraction=Math.max(-.96,Math.min(.96,touch.delta/Math.max(130,pitch*.78)));
    paintStrip(touch.base+fraction);
  },{passive:false});
  shelf.addEventListener('touchend',()=>{
    if(touch?.axis){
      lastSwipe=performance.now();
      const direction=Math.abs(touch.delta)>30?Math.sign(touch.delta):0;
      go(touch.base+direction);
    }
    touch=null;
  },{passive:true});
  shelf.addEventListener('touchcancel',()=>{if(touch?.axis)go(targetPosition);touch=null});

  let returnFocus;
  covers.forEach((cover,i)=>cover.addEventListener('click',()=>{
    if(performance.now()-lastSwipe<350)return;
    returnFocus=cover;full.src='assets/'+formats[i]+'.mp4';full.poster='assets/'+formats[i]+'.webp';
    const source=cover.getBoundingClientRect(),windowRect=shelf.getBoundingClientRect();
    dialog.showModal();document.body.style.overflow='hidden';syncPreviews();full.play().catch(()=>{});
    if(!reduced.matches){
      const dest=full.getBoundingClientRect();
      const y1=Math.max(0,windowRect.top,source.top),y2=Math.min(innerHeight,windowRect.bottom,source.bottom);
      const dx=(source.left+source.width/2)-(dest.left+dest.width/2);
      const dy=(y1+y2)/2-(dest.top+dest.height/2);
      const scale=Math.min(1,source.width/dest.width);
      const inset=Math.max(0,50-50*Math.max(0,y2-y1)/(dest.height*scale));
      full.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',clipPath:'inset('+inset+'% 0 round 12px)'},{transform:'none',clipPath:'inset(0 round 0px)'}],{duration:490,easing:'cubic-bezier(.19,.78,.18,1)'});
    }
  }));
  document.querySelector('#close-player').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{full.pause();full.removeAttribute('src');full.load();document.body.style.overflow='';returnFocus?.focus({preventScroll:true});syncPreviews()});

  const tabs=[...document.querySelectorAll('.step-tabs button')];
  function activate(button){
    tabs.forEach(tab=>{const on=tab===button;tab.setAttribute('aria-selected',on);tab.tabIndex=on?0:-1;document.getElementById(tab.getAttribute('aria-controls')).hidden=!on});
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>activate(tab));
    tab.addEventListener('keydown',e=>{
      const key=e.key;let next;
      if(key==='ArrowRight')next=(i+1)%tabs.length;else if(key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(key==='Home')next=0;else if(key==='End')next=tabs.length-1;else return;
      e.preventDefault();tabs[next].focus();activate(tabs[next]);
    });
  });
})();
