(() => {
  const stage=document.querySelector('.stage');
  const journey=document.querySelector('.journey');
  const backdrop=document.querySelector('.scene-backdrop');
  const closingScreen=document.getElementById('closing');
  const workspace=document.querySelector('.workspace-panel');
  const themeColor=document.querySelector('meta[name="theme-color"]');
  const aquaTheme=themeColor.content;
  const aquaChannels=aquaTheme.match(/[0-9a-f]{2}/gi).map(channel=>parseInt(channel,16));
  const chapters = Array.from(document.querySelectorAll('[data-scene]'), el => ({
    el, key: el.dataset.scene, flow: el.dataset.flow,
    sky:Number(el.hasAttribute('data-sky')),
    textAreas:el.querySelectorAll('.industry-spread .chapter-copy,.industry-gallery,.camera h2,.camera .chapter-note,.camera .folio-foot p'),
    cloud: Number(el.dataset.cloud)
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
  const maskedChapters=chapters.filter(chapter=>chapter.textAreas.length);
  for(const chapter of maskedChapters)chapter.rects=new Float32Array(16);
  const returnHome=document.getElementById('return-home');
  const closingActions=closingScreen.querySelector('.closing-actions');
  const main=document.querySelector('main');
  const touchPaging=matchMedia('(pointer:coarse)');
  const snapTrack=document.createElement('div');
  snapTrack.className='chapter-snap-track';
  snapTrack.setAttribute('aria-hidden','true');
  for(let index=0;index<=chapters.length;index++){
    const marker=document.createElement('span');
    marker.style.top='calc(var(--chapter-step) * '+index+')';
    snapTrack.append(marker);
  }
  let active=-1,updateFrame=0,range=1,journeyTop=0,closingSpan=1,viewHeight=1;
  let measuredWidth=0, settledStop=0;
  let stops=[],turnFrame=0,settleTimer;
  let wheelGesture=null,touchGesture=null;
  let shownPage=0,shownParticles=0,landing=null,middleDown=false;
  let lastWordmarkAlpha=-1,lastBackgroundMix=0;
  const previewTravel=.32, wheelQuietMs=720;
  let pendingEntry = window.entryChapter;
  function measureEnding(){
    const view=backdrop.getBoundingClientRect();
    // Safari and Chrome can dispatch resize before viewport units have been laid out.
    if(touchPaging.matches && Math.abs(view.width-innerWidth)>1)return;
    const travel=journey.getBoundingClientRect().height-stage.getBoundingClientRect().height;
    // WebKit can run deferred scripts before applying the linked styles on a cold load.
    if (travel <= 0 || getComputedStyle(backdrop).position !== 'fixed') return;
    const step=travel/last;
    const reanchor=touchPaging.matches && stops.length &&
      (measuredWidth!==innerWidth || Math.abs(range/last-step)>1);
    measuredWidth=innerWidth;
    range=travel;
    journeyTop=journey.getBoundingClientRect().top+scrollY;
    viewHeight=view.height;
    for(const chapter of maskedChapters){
      const frame=chapter.el.getBoundingClientRect();
      chapter.rects.fill(-4);
      chapter.textAreas.forEach((area,i)=>{
        const r=area.getBoundingClientRect();
        chapter.rects.set([(r.left-frame.left)/view.width,(r.top-frame.top)/view.height,
                          (r.right-frame.left)/view.width,(r.bottom-frame.top)/view.height],4*i);
      });
    }
    stops=chapters.map((_,i)=>journeyTop+i*step);
    const scroller=document.scrollingElement;
    const end=Math.min(stops[last]+step,scroller.scrollHeight-scroller.clientHeight);
    closingSpan=Math.max(1,end-stops[last]);
    stops.push(end);
    // Install only positioned targets. WebKit otherwise remembers an arbitrary
    // marker while all of them are still at zero and jumps when they separate.
    if(!snapTrack.isConnected)main.append(snapTrack);
    if (pendingEntry) {
      const chapter = pendingEntry;
      pendingEntry = null;
      showEntry(chapter);
      if (chapter !== 'opening' && (keys.includes(chapter) || chapter === 'closing')) {
        history.replaceState(history.state,'','#' + chapter);
      }
    } else if(reanchor && !wheelGesture && !touchGesture) {
      // Scroll offsets from the old orientation belong to a different chapter scale.
      goToStop(settledStop,true);
      cancelAnimationFrame(updateFrame);
      update();
    } else {
      schedule();
    }
  }

  function chapterAt(y){
    const position=y>stops[last]
      ?last+clamp((y-stops[last])/closingSpan)
      :last*clamp((y-journeyTop)/range);
    const nearest=Math.round(position);
    return Math.abs(stops[nearest]-y)<=1?nearest:position;
  }
  function frameOpacity(distance){
    return 1-smooth(Math.abs(distance)/.66);
  }
  function update(now=performance.now()) {
    updateFrame = 0;
    if (!stops.length || (touchPaging.matches && measuredWidth!==innerWidth)) return;
    const y=window.scrollY;
    const physical=chapterAt(y);
    const gesture=wheelGesture||touchGesture;
    let particles=physical;
    if(wheelGesture){
      const remaining=gesture.target-shownParticles;
      const elapsed=Math.max(0,now-gesture.frameTime);
      gesture.frameTime=now;
      particles=gesture.target;
      if(!reduced.matches && Math.abs(remaining)>.001){
        particles-=remaining*Math.exp(-elapsed/38);
        schedule();
      }
    }else if(touchGesture){
      trackTouch(gesture,y);
      particles=Math.max(gesture.minStop,Math.min(gesture.maxStop,gesture.startParticles+physical-gesture.startScroll));
    }
    if(gesture){
      // The particles can reach the next shape while the current page stays readable.
      const preview=gesture.startPage+(particles-gesture.startParticles)*previewTravel;
      shownPage=Math.max(gesture.minPage,Math.min(gesture.maxPage,preview));
      shownParticles=particles;
    }else{
      shownPage=landing?landing.page:physical;
      shownParticles=landing?landing.particles:physical;
    }
    const currentStop=gesture?gesture.anchor:Math.round(shownPage);
    const index=Math.min(last,currentStop);
    const shape=Math.min(last,shownParticles);
    const first = Math.min(Math.floor(shape),last-1);
    const a = chapters[first], b = chapters[first+1];
    const mix = shape-first;
    const flowWeight = Math.round(lerp(Number(!!a.flow),Number(!!b.flow),mix)*10000)/10000;
    const sky = lerp(a.sky,b.sky,mix);

    stage.classList.toggle('reel-ready',Math.abs(shownPage-screening)<.12 && !turnFrame && !gesture);
    const wordmarkAlpha=frameOpacity(shownPage);
    if(wordmarkAlpha!==lastWordmarkAlpha){
      backdrop.style.setProperty('--wordmark-opacity',String(wordmarkAlpha));
      stage.style.setProperty('--poster-opacity',String(wordmarkAlpha));
      lastWordmarkAlpha=wordmarkAlpha;
    }
    // A native re-snap can precede ResizeObserver by a frame. Do not save a
    // new chapter using scroll coordinates from the other screen size.
    if(!gesture && !landing && Number.isInteger(physical) &&
       (!touchPaging.matches || Math.abs(viewHeight-innerHeight)<=1)){
      settledStop=physical;
    }
    const atClosing=currentStop===last+1;
    if(document.documentElement.classList.contains('at-closing')!==atClosing){
      document.documentElement.classList.toggle('at-closing',atClosing);
      if(atClosing)closingActions.append(returnHome);
      else main.after(returnHome);
    }
    const backgroundMix=smooth((shownPage-last-previewTravel)/(1-2*previewTravel));
    if(backgroundMix!==lastBackgroundMix){
      const surface='#'+aquaChannels.map(channel=>Math.round(lerp(channel,255,backgroundMix)).toString(16).padStart(2,'0')).join('');
      document.documentElement.style.setProperty('--page-background',surface);
      themeColor.content=surface;
      lastBackgroundMix=backgroundMix;
    }
    const travel=reduced.matches?0:Math.min(90,viewHeight*.12);
    const closingDistance=shownPage-(last+1);
    const inviteEnter=frameOpacity(closingDistance);
    workspace.style.scale=reduced.matches?'1':String(1-.028*smooth(shownPage-last));
    closingScreen.style.visibility=inviteEnter>0?'visible':'hidden';
    closingScreen.style.opacity=inviteEnter;
    closingScreen.style.translate='0 '+(travel*clamp(-closingDistance)).toFixed(2)+'px';
    if(closingScreen.inert===atClosing){
      closingScreen.inert=!atClosing;
      closingScreen.setAttribute('aria-hidden',String(closingScreen.inert));
    }
    chapters.forEach(({el}, i) => {
      const distance=shownPage-i;
      const alpha=frameOpacity(distance);
      if(alpha===0 && el.style.visibility==='hidden')return;
      el.style.visibility=alpha>0?'visible':'hidden';
      el.style.opacity=alpha;
      el.style.translate='0 '+(-Math.max(-1,Math.min(1,distance))*travel).toFixed(2)+'px';
    });
    const chapter=chapters[index];
    let protection=0;
    if(chapter.rects){
      const shift=-(shownPage-index)*travel/viewHeight;
      maskRects.set(chapter.rects);
      for(let i=0;i<chapter.textAreas.length;i++){
        maskRects[4*i+1]+=shift;maskRects[4*i+3]+=shift;
      }
      protection=Number(chapter.el.style.opacity);
    }
    window.particleScene?.set(lerp(a.cloud,b.cloud,mix),a.flow,b.flow,mix,flowWeight,sky,clamp(shownParticles-last),maskRects,protection,a.key,b.key);
    if(active!==index) {
      active=index;
      stage.dataset.chapter=keys[index];
      returnHome.hidden=index===0;
      chapters.forEach(({el},i)=>{
        el.inert=i!==index;
        el.setAttribute('aria-hidden',String(el.inert));
      });
      stage.dispatchEvent(new CustomEvent('chapterchange',{detail:keys[index]}));
    }
    const caseInert=currentStop!==last;
    if(workspace.inert!==caseInert){
      workspace.inert=caseInert;workspace.setAttribute('aria-hidden',String(caseInert));
    }
  }
  function schedule() { if(!updateFrame) updateFrame=requestAnimationFrame(update); }
  function cancelTurn(){
    cancelAnimationFrame(turnFrame);turnFrame=0;
    clearTimeout(settleTimer);
    document.documentElement.classList.remove('settling-touch');
    landing=null;
    wheelGesture=null;
    touchGesture=null;
  }
  function goToStop(index,instant=false){
    if(index<0 || index>=stops.length)return;
    const touchPan=!!touchGesture?.direction && !instant;
    const wheelPan=!!wheelGesture && !instant;
    const fromPreview=!!(wheelGesture||touchGesture||landing) && !instant;
    const pageFrom=shownPage,particlesFrom=shownParticles;
    cancelTurn();
    const from=scrollY,start=performance.now();
    const target=()=>stops[index];
    const previewDistance=fromPreview?Math.max(Math.abs(index-pageFrom),Math.abs(index-particlesFrom)):0;
    const immediate=instant || reduced.matches || (Math.abs(target()-from)<2 && previewDistance<.001);
    const root=document.documentElement;
    // Stop compositor momentum before driving the release to a single chapter.
    if(touchPan)root.classList.add('settling-touch');
    function finish(){
      turnFrame=0;
      landing=null;
      root.classList.remove('scrubbing-chapters','settling-touch');
      schedule();
    }
    if(!touchPan && (immediate || (touchPaging.matches && !root.classList.contains('scrubbing-chapters')))){
      window.scrollTo({top:target(),behavior:immediate?'instant':'smooth'});
      finish();
      return;
    }
    // With reduced motion, show the destination immediately while the fling expires.
    if(immediate){window.scrollTo({top:target(),behavior:'instant'});schedule();}
    if(fromPreview && !immediate)landing={page:pageFrom,particles:particlesFrom};
    const travel=Math.sqrt(Math.max(previewDistance,Math.abs(target()-from)/Math.max(viewHeight,1)));
    const duration=wheelPan?Math.min(650,310+390*travel):Math.min(530,260+175*travel);
    function advance(now){
      const t=clamp((now-start)/duration);
      const ease=wheelPan?smooth(t):1-(1-t)**3;
      const y=immediate?target():lerp(from,target(),ease);
      if(landing){
        landing.page=lerp(pageFrom,index,ease);
        landing.particles=lerp(particlesFrom,index,ease);
      }
      window.scrollTo({top:y,behavior:'instant'});
      if(t<1)turnFrame=requestAnimationFrame(advance);
      else finish();
      if(!immediate || t===1){cancelAnimationFrame(updateFrame);update();}
    }
    turnFrame=requestAnimationFrame(advance);
  }
  function nearestStop(y=scrollY){
    return stops.reduce((best,top,i)=>Math.abs(top-y)<Math.abs(stops[best]-y)?i:best,0);
  }
  function stepPage(direction){
    if(!turnFrame)goToStop(nearestStop()+direction);
  }
  function jump(key,instant=false){goToStop(keys.indexOf(key),instant);}
  function jumpToHash(instant=false) {
    const hash=location.hash.slice(1)||'opening';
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
  function beginGesture(){
    const y=scrollY,startScroll=chapterAt(y);
    const resuming=landing||wheelGesture||touchGesture;
    const startPage=resuming?shownPage:startScroll;
    const startParticles=resuming?shownParticles:startScroll;
    const anchor=Math.round(startPage);
    cancelTurn();
    // Keep the native pan, but suspend CSS snapping until the release has settled.
    document.documentElement.classList.add('scrubbing-chapters');
    window.scrollTo({top:y,behavior:'instant'});
    return {y,anchor,startScroll,startPage,startParticles,
      minStop:Math.max(0,anchor-1),maxStop:Math.min(last+1,anchor+1),
      minPage:Math.max(0,Math.min(startPage,anchor-previewTravel)),
      maxPage:Math.min(last+1,Math.max(startPage,anchor+previewTravel))};
  }
  function trackTouch(gesture,y){
    const direction=Math.sign(y-gesture.y);
    if(!direction)return;
    if(direction!==gesture.direction)gesture.turnAt=gesture.y;
    gesture.direction=direction;
    gesture.y=y;
    // A small wobble at lift-off should not undo the last deliberate direction.
    if(Math.abs(y-gesture.turnAt)>=36)gesture.releaseDirection=direction;
  }
  function releaseTouch(gesture){
    const {minStop,maxStop,y,releaseDirection}=gesture;
    let index=nearestStop(y);
    if((y-stops[index])*releaseDirection>1)index+=releaseDirection;
    goToStop(Math.max(minStop,Math.min(maxStop,index)));
  }
  function releaseWheel(){
    if(!wheelGesture)return;
    const {anchor,target}=wheelGesture;
    const distance=target-anchor;
    goToStop(anchor+Math.sign(distance)*Math.round(Math.abs(distance)));
  }
  window.addEventListener('wheel',event=>{
    const {deltaMode,deltaX,deltaY}=event;
    if(!stops.length || touchGesture || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
       !deltaY || Math.abs(deltaX)>Math.abs(deltaY) || localControl(event.target))return;
    if(event.cancelable)event.preventDefault();
    const now=performance.now();
    if(!wheelGesture){
      const start=beginGesture();
      wheelGesture={...start,target:start.startParticles,direction:0,frameTime:now,lastInput:0,quietMs:wheelQuietMs};
    }
    const gesture=wheelGesture;
    const direction=Math.sign(deltaY);
    if(gesture.direction && direction!==gesture.direction)gesture.target=shownParticles;
    const unit=deltaMode===1?16:deltaMode===2?viewHeight:1;
    const pixels=Math.abs(deltaY)*unit;
    // Spaced detents get a visible first response. Closely spaced trackpad packets
    // accumulate by distance, and even a page-mode event only previews part of a page.
    const gap=gesture.lastInput?now-gesture.lastInput:0;
    const isolated=!gesture.lastInput || gap>=95;
    const preview=isolated?Math.min(.05,pixels/80):0;
    const fraction=Math.min(.15,Math.max(preview,pixels/640));
    const target=gesture.target+direction*fraction;
    gesture.target=Math.max(gesture.minStop,Math.min(gesture.maxStop,target));
    gesture.direction=direction;
    gesture.lastInput=now;
    // Slow, spaced wheel detents belong to the same turn as long as they keep arriving.
    gesture.quietMs=Math.max(wheelQuietMs,Math.min(1450,gap*2.2),gesture.quietMs*.88);
    schedule();
    clearTimeout(settleTimer);
    if(!middleDown)settleTimer=setTimeout(releaseWheel,gesture.quietMs);
  },{passive:false});
  window.addEventListener('mousedown',event=>{
    if(event.button!==1 || localControl(event.target))return;
    middleDown=true;
    if(wheelGesture)clearTimeout(settleTimer);
    if(!event.target.closest?.('a,button,input,textarea,select'))event.preventDefault();
  });
  function releaseMiddle(){
    if(!middleDown)return;
    middleDown=false;
    releaseWheel();
  }
  window.addEventListener('mouseup',event=>{if(event.button===1)releaseMiddle();});
  window.addEventListener('blur',releaseMiddle);
  window.addEventListener('touchstart',event=>{
    if(event.touches.length>1){cancelTurn();return;}
    if(!stops.length || localControl(event.target))return;
    const gesture=beginGesture();
    touchGesture={...gesture,turnAt:gesture.y,direction:0,releaseDirection:0};
  },{passive:true});
  window.addEventListener('touchend',event=>{
    if(event.touches.length)return;
    if(touchGesture){
      trackTouch(touchGesture,scrollY);
      releaseTouch(touchGesture);
    }else if(!wheelGesture && !turnFrame){
      document.documentElement.classList.remove('scrubbing-chapters');
    }
  },{passive:true});
  window.addEventListener('touchcancel',event=>{
    touchGesture=null;
    if(!event.touches.length && !wheelGesture && !turnFrame)document.documentElement.classList.remove('scrubbing-chapters');
    schedule();
  },{passive:true});
  window.addEventListener('keydown',event=>{
    if(event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
       event.target.closest?.('dialog,input,textarea,select,[contenteditable="true"]'))return;
    if(event.key===' ' && event.target.closest?.('a,button'))return;
    const down=event.key==='PageDown' || event.key==='ArrowDown' || (event.key===' '&&!event.shiftKey);
    const up=event.key==='PageUp' || event.key==='ArrowUp' || (event.key===' '&&event.shiftKey);
    if(down||up){event.preventDefault();if(!event.repeat)stepPage(down?1:-1);}
  });
  window.addEventListener('scroll',()=>{
    if(turnFrame)return;
    schedule();
    if(touchPaging.matches || touchGesture || wheelGesture)return;
    clearTimeout(settleTimer);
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
  if (pendingEntry === 'opening') window.scrollTo({top:0,behavior:'instant'});
  measureEnding();
  const endingResize=new ResizeObserver(measureEnding);
  for(const el of [journey,stage,backdrop,...maskedChapters.flatMap(chapter=>Array.from(chapter.textAreas))])endingResize.observe(el);
  window.addEventListener('resize',measureEnding);
  document.fonts.ready.then(measureEnding);
  function showEntry(chapter) {
    const index = chapter === 'closing' ? stops.length - 1 : keys.indexOf(chapter);
    if(stops.length)goToStop(Math.max(0,index),true);
    else window.scrollTo({top:0,behavior:'instant'});
    cancelAnimationFrame(updateFrame);
    update();
  }
  // The browser can display its cached frame before dispatching pageshow.
  function resetCachedPage(event) {
    if (!event.persisted) return;
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    showEntry('opening');
  }
  window.addEventListener('pagehide', resetCachedPage);
  window.addEventListener('pageshow', event => {
    if (event.persisted) window.clearEntryLocation();
    resetCachedPage(event);
  });

  const shots=[
    [siteCopy('新品亮相', "Product reveal"),siteCopy('产品近景', "Product close-up"),siteCopy('从石台上的瓶身开始，用窄侧光带出磨砂玻璃的轮廓。', "Open on the jar on a stone plinth. A narrow beam of side light traces the outline of the frosted glass."),siteCopy('侧光下的磨砂玻璃面霜瓶', "A frosted glass cream jar lit from the side"),'00:00 — 00:03'],
    [siteCopy('膏体质地', "Cream texture"),siteCopy('微距特写', "Macro close-up"),siteCopy('镜头移到瓶口上方，柔光扫过膏体的弧面，让细小的纹理显现。', "Move above the open jar. Soft light reveals the fine ridges in the cream."),siteCopy('打开的面霜瓶与膏体纹理', "The open jar and the texture of the cream"),'00:03 — 00:07'],
    [siteCopy('上脸演示', "Application"),siteCopy('人物近景', "Close-up on the face"),siteCopy('跟着指尖看面霜推开。保持上一镜的用光方向，保留自然肤色与肌理。', "Follow the fingertips as they smooth the cream over the cheek. Keep the light consistent and the skin tone and texture natural."),siteCopy('人物将面霜抹在脸颊', "A person applies cream to their cheek"),'00:07 — 00:12'],
    [siteCopy('上新片尾', "Closing frame"),siteCopy('产品定镜', "Static product shot"),siteCopy('回到同一只面霜瓶，用静止的画面给片尾信息留出时间。', "Return to the same jar and hold the shot long enough for viewers to read the launch details."),siteCopy('合盖的面霜瓶与石台', "The closed cream jar on a stone plinth"),'00:12 — 00:15']
  ];
  const holder=document.querySelector('.shot-buttons');
  function selectShot(i){
    const [name,type,note,alt,time]=shots[i];
    document.getElementById('frame-image').src='assets/shot-'+(i+1)+'.jpg';
    document.getElementById('frame-image').alt=alt;
    for(const [id,value] of Object.entries({'frame-type':type,'frame-index':siteCopy('镜头 0', "Shot 0")+(i+1),'frame-time':time,'frame-name':name,'frame-note':note}))document.getElementById(id).textContent=value;
    [...holder.children].forEach((btn,j)=>btn.setAttribute('aria-pressed',String(j===i)));
  }
  for(const [i,shot] of shots.entries()){
    const button=document.createElement('button');button.setAttribute('aria-label',siteCopy('镜头 ', "Shot ")+(i+1)+' · '+shot[0]);
    const img=new Image();img.alt='';img.src='assets/shot-'+(i+1)+'.jpg';button.append(img);
    button.onclick=()=>selectShot(i);holder.append(button);
  }
  selectShot(0);

  const dialog=document.getElementById('brief-dialog');
  const form=document.getElementById('brief-form');
  const input=document.getElementById('brief-text'),kind=document.getElementById('brief-kind'),length=document.getElementById('brief-length');
  const briefStep=document.getElementById('brief-step'),planStep=document.getElementById('plan-step');
  const templates={
    '产品上新':[[siteCopy('先看产品', "Introduce the product"),siteCopy('用完整产品和包装让观众认出推广对象。', "Show the whole product and its packaging so viewers recognize it.")],[siteCopy('看清卖点', "Show the detail"),siteCopy('选一个细节，用特写展示材质、结构或用法。', "Use a close-up to show a material, a feature or how the product works.")],[siteCopy('回到使用', "Put it to use"),siteCopy('用真实使用动作说明这个细节带来的价值。', "Show someone using the product so the benefit is visible in action.")],[siteCopy('留下行动', "Close on the product"),siteCopy('用产品全貌收尾，留出新品信息的位置。', "End on the full product with space for the launch details.")]],
    '企业宣传':[[siteCopy('企业做什么', "Introduce the business"),siteCopy('从客户使用产品或服务的场景开场。', "Open with a customer using the product or service.")],[siteCopy('怎样完成', "Show the process"),siteCopy('用工序、现场或团队协作交代业务过程。', "Show the work on site, the production steps or the team in action.")],[siteCopy('如何核验', "Support the claim"),siteCopy('用获准公开的质检或交付资料支撑关键描述。', "Use quality checks or delivery records cleared for public release.")],[siteCopy('联系入口', "Make contact easy"),siteCopy('用经确认的合作入口与企业名称收尾。', "Close with the company name and its confirmed contact details.")]],
    '活动推广':[[siteCopy('先看结果', "Lead with the experience"),siteCopy('让观众先看到参加活动可以体验什么。', "Show what attendees can experience at the event.")],[siteCopy('走进现场', "Take viewers inside"),siteCopy('呈现场地、材料或活动的主要环节。', "Introduce the venue, materials or main activities.")],[siteCopy('参与方式', "Show how to join"),siteCopy('用实际动作演示参与过程与所需准备。', "Demonstrate how to take part and what to bring.")],[siteCopy('报名信息', "Show registration details"),siteCopy('给已确认的时间、地点和报名入口留足阅读时间。', "Give viewers time to read the confirmed time, location and registration details.")]]
  };
  for (let seconds = 10; seconds <= 600; seconds += 10) {
    let label = seconds + siteCopy(' 秒', ' seconds');
    if (seconds % 60 === 0) {
      const minutes = seconds / 60;
      label += siteCopy('（' + minutes + ' 分钟）', ' (' + minutes + (minutes === 1 ? ' minute)' : ' minutes)'));
    }
    length.add(new Option(label, String(seconds)));
  }
  let draftOutput='';
  function save(){try{localStorage.setItem('cnoneon.particle.brief.v1',JSON.stringify({text:input.value,kind:kind.value,length:length.value}));}catch{}}
  try{const v=JSON.parse(localStorage.getItem('cnoneon.particle.brief.v1')||'null');if(v){input.value=String(v.text||'').slice(0,600);if(Object.hasOwn(templates,v.kind))kind.value=v.kind;if(Array.from(length.options).some(option=>option.value===String(v.length)))length.value=v.length;}}catch{}
  [input,kind,length].forEach(el=>el.addEventListener('input',save));
  function edit(){briefStep.hidden=false;planStep.hidden=true;input.focus();}
  document.querySelectorAll('[data-open-brief]').forEach(btn=>btn.onclick=()=>{dialog.showModal();document.body.style.overflow='hidden';edit();});
  document.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();});
  dialog.addEventListener('close',()=>{document.body.style.overflow='';});
  document.getElementById('back-edit').onclick=edit;
  function validateBrief(){
    input.setCustomValidity(input.value.trim().length < 2
      ? siteCopy('请写下至少两个字的推广需求。', 'Please enter at least two characters for your brief.')
      : '');
    return form.reportValidity();
  }

  const emailLink=document.getElementById('brief-email');
  const recipient=emailLink.getAttribute('href');
  function updateEmailDraft(){
    const campaign=kind.selectedOptions[0].textContent;
    const duration=length.selectedOptions[0].textContent;
    const subject=siteCopy('一画制片需求', 'CNoneon production brief')+' · '+campaign+' · '+duration;
    const body=[
      siteCopy('推广类型：', 'Campaign type: ')+campaign,
      siteCopy('成片时长：', 'Film length: ')+duration,
      '',
      siteCopy('推广需求：', 'Your brief:'),
      input.value.trim().replace(/\r?\n/g, '\r\n')
    ].join('\r\n');
    emailLink.href=recipient+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  }
  form.addEventListener('input',updateEmailDraft);
  emailLink.addEventListener('click',event=>{
    if(!validateBrief()){event.preventDefault();return;}
    updateEmailDraft();
  });
  updateEmailDraft();

  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(!validateBrief())return;
    const brief=input.value.trim();
    save();
    const total = Number(length.value);
    const cuts = [0, 10, 28, 48, 60].map(second => Math.round(second * total / 60));
    const lines=[kind.selectedOptions[0].textContent+' · '+length.selectedOptions[0].textContent,siteCopy('推广需求：', "Brief: ")+brief,''];
    const plan=document.getElementById('plan-list');plan.replaceChildren();
    for(const [i,[name,notes]] of templates[kind.value].entries()){
      const range=cuts[i]+'–'+cuts[i+1]+siteCopy(' 秒', " sec");
      const article=document.createElement('article'),time=document.createElement('small'),head=document.createElement('b'),p=document.createElement('p');
      time.textContent=range;head.textContent=name;p.textContent=notes;article.append(time,head,p);plan.append(article);
      lines.push(range+siteCopy('｜', " | ")+name,notes,'');
    }
    document.getElementById('plan-brief').textContent=lines[0]+' · '+brief;
    draftOutput=lines.join('\n');briefStep.hidden=true;planStep.hidden=false;document.getElementById('download').focus();
  });
  input.addEventListener('input',()=>input.setCustomValidity(''));
  document.getElementById('download').onclick=()=>{
    const url=URL.createObjectURL(new Blob(['\uFEFF'+draftOutput],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=siteCopy('一画-拍摄提纲.txt', "CNoneon-shot-outline.txt");document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  };
})();
