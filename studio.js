(() => {
  const stage=document.querySelector('.stage');
  const journey=document.querySelector('.journey');
  const backdrop=document.querySelector('.scene-backdrop');
  const closingScreen=document.getElementById('closing');
  const workspace=document.querySelector('.workspace-panel');
  const mast=document.getElementById('mast');
  const chapters = Array.from(document.querySelectorAll('[data-scene]'), el => ({
    el, key: el.dataset.scene, flow: el.dataset.flow,
    dark:el.hasAttribute('data-dark'), sky:Number(el.hasAttribute('data-sky')),
    textAreas:el.querySelectorAll('.industry-spread .chapter-copy,.industry-gallery'),
    cloud: Number(el.dataset.cloud), paper: Number(el.dataset.paper || 0), night: Number(el.dataset.night || 0)
  }));
  const last = chapters.length - 1;
  const keys = chapters.map(chapter => chapter.key);
  const screening = keys.indexOf('screening');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  journey.style.setProperty('--chapter-count',last);
  const clamp = value => Math.max(0, Math.min(1, value));
  const lerp = (a,b,t) => a + (b-a)*t;
  function smooth(x) { x=clamp(x); return x*x*(3-2*x); }
  const maskRects=new Float32Array(4*4);
  const industry=chapters.find(chapter=>chapter.key==='industries');
  const industryRects=new Float32Array(16);
  const rail=stage.querySelector('.stage-rail');
  let active=-1,updateFrame=0,range=1,journeyTop=0,closingSpan=1,viewHeight=1;
  let stops=[],turnFrame=0,settleTimer,gestureTimer;
  let lastWheel=-Infinity,wheelDirection=0,wheelTravel=0,wheelCommitted=false;
  let reverseTravel=0,tailMinimum=Infinity,previousDelta=0,committedAt=-Infinity,turnTarget=null;
  let touch=null;
  function measureEnding(){
    range=Math.max(1,journey.offsetHeight-stage.offsetHeight);
    journeyTop=journey.getBoundingClientRect().top+scrollY;
    const frame=industry.el.getBoundingClientRect(),view=backdrop.getBoundingClientRect();
    viewHeight=view.height;
    industryRects.fill(-4);
    industry.textAreas.forEach((area,i)=>{
      const r=area.getBoundingClientRect();
      industryRects.set([(r.left-frame.left)/view.width,(r.top-frame.top)/view.height,
                         (r.right-frame.left)/view.width,(r.bottom-frame.top)/view.height],4*i);
    });
    const step=range/last;
    stops=chapters.map((_,i)=>journeyTop+i*step);
    const scroller=document.scrollingElement;
    const end=Math.min(stops[last]+step,scroller.scrollHeight-scroller.clientHeight);
    closingSpan=Math.max(1,end-stops[last]);
    stops.push(end);
    schedule();
  }

  function update() {
    updateFrame = 0;
    const y=window.scrollY;
    const position = clamp((y-journeyTop)/range)*last;
    const first = Math.min(Math.floor(position),last-1);
    const a = chapters[first], b = chapters[first+1];
    const mix = smooth(position-first);
    const index = Math.round(position);
    const lowerPage = clamp(position-(last-1));
    const leave = smooth(lowerPage/.50), enter = smooth((lowerPage-.17)/.76);
    const paper = lerp(a.paper,b.paper,mix);
    const darkness = lerp(a.night,b.night,mix);
    const flowWeight = Math.round(lerp(Number(!!a.flow),Number(!!b.flow),mix)*10000)/10000;
    const sky = lerp(a.sky,b.sky,mix);
    backdrop.classList.toggle('studio-light',sky<1);
    backdrop.style.setProperty('--darkness',darkness.toFixed(4));
    backdrop.style.setProperty('--lower-page',paper.toFixed(4));
    mast.style.setProperty('--lower-page',paper.toFixed(4));
    rail.style.opacity=String(.8*(1-leave));
    stage.classList.toggle('reel-ready',Math.abs(position-screening)<.12 && !turnFrame && performance.now()-lastWheel>180);
    stage.classList.toggle('night',darkness>.53);
    const wash=lerp(Number(a.dark),Number(b.dark),mix);
    const darkInkSurface=wash>.49;
    mast.classList.toggle('night',darkness>.53||darkInkSurface);
    stage.classList.toggle('dark-chapter',darkInkSurface);
    mast.classList.toggle('paper',lowerPage>0&&!darkInkSurface);

    const closing=clamp((y-stops[last])/closingSpan);
    const caseExit=smooth(closing/.57);
    const inviteEnter=smooth((closing-.35)/.6);
    workspace.style.translate='0 '+(reduced.matches?0:-42*caseExit).toFixed(2)+'px';
    workspace.style.scale=reduced.matches?'1':String(1-.028*caseExit);
    closingScreen.style.visibility=closing>0?'visible':'hidden';
    closingScreen.style.opacity=inviteEnter;
    closingScreen.style.translate='0 '+(reduced.matches?0:38*(1-inviteEnter)).toFixed(2)+'px';
    if(closingScreen.inert!==(closing<.55)){
      closingScreen.inert=closing<.55;
      closingScreen.setAttribute('aria-hidden',String(closingScreen.inert));
    }
    backdrop.style.setProperty('--wash-weight',wash);
    chapters.forEach(({el}, i) => {
      const distance=position-i;
      let alpha=1-smooth((Math.abs(distance)-.12)/.46);
      let shift=-Math.max(-1,Math.min(1,distance))*40;
      if(i===last-1 && lowerPage>0) {
        alpha=1-leave;
        shift=-16*leave;
      } else if(i===last) {
        alpha=enter*(1-caseExit);
      }
      // Keep the outgoing and incoming text off each other; the particles bridge the gap.
      if(alpha===0 && el.style.visibility==='hidden')return;
      el.style.visibility=alpha>0?'visible':'hidden';
      el.style.opacity=alpha;
      if(i!==last) el.style.translate='0 '+(reduced.matches?0:shift.toFixed(2))+'px';
    });
    // Only the industry index softens its particles beneath the content.
    let protection=0;
    if(chapters[index]===industry){
      const shift=reduced.matches?0:-(position-index)*40/viewHeight;
      maskRects.set(industryRects);
      for(let i=0;i<industry.textAreas.length;i++){
        maskRects[4*i+1]+=shift;maskRects[4*i+3]+=shift;
      }
      protection=Number(industry.el.style.opacity);
    }
    window.particleScene?.set(lerp(a.cloud,b.cloud,mix),a.flow,b.flow,mix,flowWeight,sky,closing,maskRects,protection);
    if(active!==index) {
      active=index;
      stage.dataset.chapter=keys[index];
      chapters.forEach(({el},i)=>{
        el.inert=i!==index;
        el.setAttribute('aria-hidden',String(el.inert));
      });
      stage.dispatchEvent(new CustomEvent('chapterchange',{detail:keys[index]}));
    }
    const caseInert=index!==last||closing>=.5;
    if(workspace.inert!==caseInert){
      workspace.inert=caseInert;workspace.setAttribute('aria-hidden',String(caseInert));
    }
  }
  function schedule() { if(!updateFrame) updateFrame=requestAnimationFrame(update); }
  function goToStop(index,instant=false){
    if(index<0 || index>=stops.length)return;
    cancelAnimationFrame(turnFrame);turnFrame=0;turnTarget=null;
    clearTimeout(settleTimer);
    const from=scrollY,start=performance.now();
    const closing=index===stops.length-1;
    const target=()=>stops[closing?stops.length-1:Math.min(index,stops.length-1)];
    if(instant || reduced.matches || Math.abs(target()-from)<2){
      window.scrollTo({top:target(),behavior:'instant'});schedule();return;
    }
    turnTarget=index;
    const duration=Math.min(530,260+175*Math.sqrt(Math.abs(target()-from)/Math.max(viewHeight,1)));
    function advance(now){
      const t=clamp((now-start)/duration);
      window.scrollTo({top:lerp(from,target(),1-(1-t)**3),behavior:'instant'});
      if(t<1)turnFrame=requestAnimationFrame(advance);
      else {turnFrame=0;turnTarget=null;}
      cancelAnimationFrame(updateFrame);update();
    }
    turnFrame=requestAnimationFrame(advance);
  }
  function nearestStop(){
    return stops.reduce((best,y,i)=>Math.abs(y-scrollY)<Math.abs(stops[best]-scrollY)?i:best,0);
  }
  function stepPage(direction){
    if(!turnFrame)goToStop(nearestStop()+direction);
  }
  function jump(key,instant=false){goToStop(keys.indexOf(key),instant);}
  function jumpToHash(instant=false) {
    const hash=location.hash.slice(1);
    if(hash==='intro') {
      history.replaceState(history.state,'','#industries');
      jump('industries',instant);
    } else if(hash==='closing') {
      goToStop(stops.length-1,instant);
    } else {
      jump(hash==='script'?'storyboard':hash,instant);
    }
  }
  function localControl(target){
    return target.closest?.('dialog,.reel-ready .reel-scroll');
  }
  window.addEventListener('wheel',event=>{
    if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY ||
       Math.abs(event.deltaX)>Math.abs(event.deltaY) || localControl(event.target))return;
    if(event.cancelable)event.preventDefault();
    const now=performance.now(),gap=now-lastWheel;
    const direction=Math.sign(event.deltaY);
    const unit=event.deltaMode===1?16:event.deltaMode===2?viewHeight:1;
    const delta=Math.abs(event.deltaY)*unit;
    // A new push may arrive before the previous animation or inertial tail ends.
    const pulse=gap>=65 && (event.deltaMode!==0 || delta>=48);
    if(wheelCommitted && now-committedAt>90)tailMinimum=Math.min(tailMinimum,delta);
    const renewed=wheelCommitted && now-committedAt>170 && tailMinimum<=8 &&
                  delta>=18 && delta>=tailMinimum*2.5 && delta>previousDelta;
    if(wheelCommitted && direction!==wheelDirection && gap<=155 && event.deltaMode===0){
      reverseTravel+=delta;
      if(reverseTravel<18)return;
    }else reverseTravel=0;
    if(gap>155 || pulse || renewed || direction!==wheelDirection){
      wheelTravel=direction!==wheelDirection?Math.max(0,reverseTravel-delta):0;
      reverseTravel=0;wheelCommitted=false;
    }
    wheelDirection=direction;lastWheel=now;previousDelta=delta;
    wheelTravel+=delta;
    clearTimeout(gestureTimer);gestureTimer=setTimeout(schedule,190);
    if(wheelCommitted || wheelTravel<18 && event.deltaMode===0)return;
    wheelCommitted=true;committedAt=now;tailMinimum=Infinity;
    const base=turnTarget??nearestStop();
    const next=base+direction;
    if(next>=0 && next<stops.length)goToStop(next);
  },{passive:false});
  window.addEventListener('touchstart',event=>{
    touch=event.touches.length===1 && !localControl(event.target)
      ? {x:event.touches[0].clientX,y:event.touches[0].clientY,turned:false}:null;
  },{passive:true});
  window.addEventListener('touchmove',event=>{
    if(!touch || event.touches.length!==1)return;
    const dx=touch.x-event.touches[0].clientX,dy=touch.y-event.touches[0].clientY;
    if(!touch.turned && Math.abs(dx)>Math.abs(dy))return;
    if(event.cancelable)event.preventDefault();
    if(!touch.turned && Math.abs(dy)>=24){touch.turned=true;stepPage(Math.sign(dy));}
  },{passive:false});
  window.addEventListener('touchend',()=>{touch=null;},{passive:true});
  window.addEventListener('touchcancel',()=>{touch=null;},{passive:true});
  window.addEventListener('keydown',event=>{
    if(event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
       event.target.closest?.('dialog,input,textarea,select,[contenteditable="true"]'))return;
    if(event.key===' ' && event.target.closest?.('a,button'))return;
    const down=event.key==='PageDown' || event.key==='ArrowDown' || (event.key===' '&&!event.shiftKey);
    const up=event.key==='PageUp' || event.key==='ArrowUp' || (event.key===' '&&event.shiftKey);
    if(down||up){event.preventDefault();if(!event.repeat)stepPage(down?1:-1);}
  });
  // Native scrollbar, keyboard and restored scroll positions also settle on a fully visible page.
  window.addEventListener('scroll',()=>{
    if(turnFrame)return;
    schedule();clearTimeout(settleTimer);
    settleTimer=setTimeout(()=>{
      const index=nearestStop();
      if(Math.abs(stops[index]-scrollY)>2)goToStop(index);
    },190);
  },{passive:true});
  window.addEventListener('hashchange',()=>jumpToHash());
  for(const link of document.querySelectorAll('a[href^="#"]')) {
    const key=link.hash.slice(1);
    if(!keys.includes(key)) continue;
    link.addEventListener('click',event=>{
      if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if(location.hash!==link.hash) history.pushState(null,'',link.hash);
      jump(key);
    });
  }
  measureEnding();
  const endingResize=new ResizeObserver(measureEnding);
  for(const el of [journey,stage,backdrop,...industry.textAreas])endingResize.observe(el);
  window.addEventListener('resize',measureEnding);
  document.fonts.ready.then(measureEnding);
  update();
  if(location.hash) requestAnimationFrame(()=>jumpToHash(true));

  const shots=[
    ['新品亮相','产品近景','从石台上的瓶身开始，用窄侧光带出磨砂玻璃的轮廓。','侧光下的磨砂玻璃面霜瓶','00:00 — 00:03'],
    ['膏体质地','微距特写','镜头移到瓶口上方，柔光扫过膏体的弧面，让细小的纹理显现。','打开的面霜瓶与膏体纹理','00:03 — 00:07'],
    ['上脸演示','人物近景','跟着指尖看面霜推开。保持上一镜的用光方向，保留自然肤色与肌理。','人物将面霜抹在脸颊','00:07 — 00:12'],
    ['上新片尾','产品定镜','回到同一只面霜瓶，用静止的画面给片尾信息留出时间。','合盖的面霜瓶与石台','00:12 — 00:15']
  ];
  const holder=document.querySelector('.shot-buttons');
  function selectShot(i){
    const [name,type,note,alt,time]=shots[i];
    document.getElementById('frame-image').src='assets/shot-'+(i+1)+'.jpg';
    document.getElementById('frame-image').alt=alt;
    for(const [id,value] of Object.entries({'frame-type':type,'frame-index':'镜头 0'+(i+1),'frame-time':time,'frame-name':name,'frame-note':note}))document.getElementById(id).textContent=value;
    [...holder.children].forEach((btn,j)=>btn.setAttribute('aria-pressed',String(j===i)));
  }
  for(const [i,shot] of shots.entries()){
    const button=document.createElement('button');button.setAttribute('aria-label','镜头 '+(i+1)+' · '+shot[0]);
    const img=new Image();img.alt='';img.src='assets/shot-'+(i+1)+'.jpg';button.append(img);
    button.onclick=()=>selectShot(i);holder.append(button);
  }
  selectShot(0);

  const dialog=document.getElementById('brief-dialog');
  const form=document.getElementById('brief-form');
  const input=document.getElementById('brief-text'),kind=document.getElementById('brief-kind'),length=document.getElementById('brief-length');
  const briefStep=document.getElementById('brief-step'),planStep=document.getElementById('plan-step');
  const templates={
    '产品上新':[['先看产品','用完整产品和包装让观众认出推广对象。'],['看清卖点','选一个细节，用特写展示材质、结构或用法。'],['回到使用','用真实使用动作说明这个细节带来的价值。'],['留下行动','用产品全貌收尾，留出新品信息的位置。']],
    '企业宣传':[['企业做什么','从客户使用产品或服务的场景开场。'],['怎样完成','用工序、现场或团队协作交代业务过程。'],['如何核验','用获准公开的质检或交付资料支撑关键描述。'],['联系入口','用经确认的合作入口与企业名称收尾。']],
    '活动推广':[['先看结果','让观众先看到参加活动可以体验什么。'],['走进现场','呈现场地、材料或活动的主要环节。'],['参与方式','用实际动作演示参与过程与所需准备。'],['报名信息','给已确认的时间、地点和报名入口留足阅读时间。']]
  };
  let draftOutput='';
  function save(){try{localStorage.setItem('cnoneon.particle.brief.v1',JSON.stringify({text:input.value,kind:kind.value,length:length.value}));}catch{}}
  try{const v=JSON.parse(localStorage.getItem('cnoneon.particle.brief.v1')||'null');if(v){input.value=String(v.text||'').slice(0,600);if(Object.hasOwn(templates,v.kind))kind.value=v.kind;if(['15','60'].includes(v.length))length.value=v.length;}}catch{}
  [input,kind,length].forEach(el=>el.addEventListener('input',save));
  function edit(){briefStep.hidden=false;planStep.hidden=true;input.focus();}
  document.querySelectorAll('[data-open-brief]').forEach(btn=>btn.onclick=()=>{dialog.showModal();document.body.style.overflow='hidden';edit();});
  document.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();});
  dialog.addEventListener('close',()=>{document.body.style.overflow='';});
  document.getElementById('back-edit').onclick=edit;
  form.addEventListener('submit',e=>{
    e.preventDefault();const brief=input.value.trim();
    if(brief.length<2){input.setCustomValidity('请写下至少两个字的推广需求。');input.reportValidity();return;}
    save();const total=Number(length.value);const cuts=total===15?[0,3,7,12,15]:[0,10,28,48,60];
    const lines=[kind.value+' · '+total+' 秒','推广需求：'+brief,''];
    const plan=document.getElementById('plan-list');plan.replaceChildren();
    for(const [i,[name,notes]] of templates[kind.value].entries()){
      const range=cuts[i]+'–'+cuts[i+1]+' 秒';
      const article=document.createElement('article'),time=document.createElement('small'),head=document.createElement('b'),p=document.createElement('p');
      time.textContent=range;head.textContent=name;p.textContent=notes;article.append(time,head,p);plan.append(article);
      lines.push(range+'｜'+name,notes,'');
    }
    document.getElementById('plan-brief').textContent=lines[0]+' · '+brief;
    draftOutput=lines.join('\n');briefStep.hidden=true;planStep.hidden=false;document.getElementById('download').focus();
  });
  input.addEventListener('input',()=>input.setCustomValidity(''));
  document.getElementById('download').onclick=()=>{
    const url=URL.createObjectURL(new Blob(['\uFEFF'+draftOutput],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='一画-拍摄提纲.txt';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  };
  // Preserve earlier shared links that opened the brief at the final example.
  const entry = new URL(location.href);
  if (entry.searchParams.get('brief') === '1') {
    entry.searchParams.delete('brief');
    history.replaceState(history.state, '', entry);
    requestAnimationFrame(() => document.querySelector('.brief-invite [data-open-brief]').click());
  }
})();
