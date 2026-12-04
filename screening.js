(() => {
  const films=[
    ['mpJKm',siteCopy('实验室', "Laboratory")],['PNMBC',siteCopy('赛道', "Racetrack")],['gQvc5',siteCopy('时装', "Fashion")],
    ['3143',siteCopy('太空', "Space")],['3099',siteCopy('城堡', "Castle")],['3022',siteCopy('骑士', "Knight")],
    ['western-riders-dec04',siteCopy('西部骑行', "Western Riders")],
    ['dec04-02',siteCopy('敞篷跑车', "Convertible")],
    ['UUdUo',siteCopy('冰球', "Ice Hockey")],
    ['fLM0Y',siteCopy('驭龙', "Dragon Flight")],
    ['b6vEM',siteCopy('街头回眸', "Street Portrait")]
  ];
  const stage=document.querySelector('.stage');
  const section=document.querySelector('.screening');
  const wall=section.querySelector('.reel-wall');
  const scroll=wall.querySelector('.reel-scroll'), deck=wall.querySelector('.reel-deck');
  const playFeatured=scroll.querySelector('.play-featured');
  const player=document.getElementById('reel-dialog'), full=player.querySelector('video');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const rotation=document.getElementById('reel-pause');
  let selected=0,active=stage.dataset.chapter==='screening',stopped=reduced.matches,timer,returnFocus;
  const asset=(i,suffix)=>'assets/reels/'+films[i][0]+suffix;
  const wrap=n=>((n%films.length)+films.length)%films.length;
  const title=section.querySelector('.screen-title');
  for(const line of title.children){
    const letters=[...line.textContent];line.replaceChildren();
    for(const char of letters){const glyph=document.createElement('i');glyph.textContent=char;line.append(glyph);}
  }
  const glyphs=[...title.querySelectorAll('i')];
  const revealSpanMs=425;
  glyphs.forEach((glyph,i)=>glyph.style.setProperty('--letter-delay',revealSpanMs*i/Math.max(1,glyphs.length-1)+'ms'));

  // Keep each film on the same video element as it travels through the three slots.
  const cards=films.map(([,name],index)=>{
    const button=wall.querySelector('template').content.firstElementChild.cloneNode(true);
    const video=button.querySelector('video');
    const poster=button.querySelector('img');
    poster.decoding='async';
    video.muted=true;
    video.addEventListener('playing',()=>button.classList.add('preview-playing'));
    video.addEventListener('error',()=>button.classList.remove('preview-playing'));
    button.onclick=()=>{
      if(index===selected)openFilm();
      else goTo(Math.round(scroll.scrollTop/pitch)+relativeSlot(index,selected));
    };
    deck.append(button);
    return {button,video,poster,index,name};
  });

  // Native scrolling supplies touch momentum and high-resolution wheel input. A
  // repeated range lets both directions wrap without cloning any video elements.
  const home=films.length*16, range=home*2;
  let pitch=0,feature=0,peek=0,gap=0,rest=home,destination=null;
  let snapTimer,animation=0,holding=false,drag=null,ignoreClick=false;
  let settleDelay=160;
  function canPlay(){
    return active&&!stopped&&!document.hidden&&!document.querySelector('dialog[open]');
  }
  function updateVideo(card){
    if(card.index===selected && !card.button.hidden && canPlay()){
      if(!card.video.hasAttribute('src'))card.video.src=asset(card.index,'-preview.mp4');
      if(card.video.paused)card.video.play().catch(()=>{});
    }else if(!card.video.paused)card.video.pause();
  }
  function scheduleRotation(){
    clearTimeout(timer);
    if(canPlay()&&!holding&&destination===null)timer=setTimeout(()=>move(1),8200);
  }
  function run(){
    for(const card of cards)updateVideo(card);
    rotation.setAttribute('aria-pressed',String(stopped));
    rotation.setAttribute('aria-label',stopped?siteCopy('播放样片轮播', "Resume film rotation"):siteCopy('暂停样片轮播', "Pause film rotation"));
    scheduleRotation();
  }

  function relativeSlot(index,center){
    return wrap(index-center+films.length/2)-films.length/2;
  }
  function paint(){
    const position=scroll.scrollTop/pitch, nearest=Math.round(position);
    const current=wrap(nearest);
    if(selected!==current){
      const previous=cards[selected];
      selected=current;updateVideo(previous);
    }
    for(const card of cards){
      const {button,index}=card;
      const offset=relativeSlot(index,nearest);
      const distance=offset+nearest-position, magnitude=Math.abs(distance);
      const hidden=magnitude>=1.999;
      if(button.hidden!==hidden){
        button.hidden=hidden;updateVideo(card);
        if(hidden){
          button.classList.remove('featured','above','below','edge');
          delete button.dataset.slot;
        }
      }
      if(hidden)continue;
      if(!card.poster.hasAttribute('src'))card.poster.src=asset(index,'.webp');
      const side=Math.min(1,magnitude), sign=Math.sign(distance);
      const center=side*((feature+peek)/2+gap)+Math.max(0,magnitude-1)*(peek+gap);
      const crop=side*(feature-peek)/2;
      button.style.transform='translate3d(0,'+(sign*center)+'px,0) rotateX('+(24*sign*side)+'deg) scaleX('+(1-.04*side)+')';
      button.style.setProperty('--crop',crop+'px');
      button.style.setProperty('--shade',.19*side);
      button.style.setProperty('--disc',Math.max(0,1-side*2));
      // The knight is framed high in the original upper thumbnail.
      if(films[index][0]==='3022'){
        const shift=distance<0?crop*.84:0;
        button.querySelector('img').style.transform=card.video.style.transform='translateY('+shift+'px)';
      }
      const role=offset===0?'featured':offset===-1?'above':offset===1?'below':'edge';
      if(button.dataset.slot!==role){
        button.classList.remove('featured','above','below','edge');
        button.classList.add(role);button.dataset.slot=role;
        const covered=role==='featured'||role==='edge';
        button.tabIndex=covered?-1:0;
        button.setAttribute('aria-hidden',String(covered));
        if(role==='featured')updateVideo(card);
        if(role==='featured')playFeatured.setAttribute('aria-label',siteCopy('播放样片：', "Play film: ")+card.name);
        button.setAttribute('aria-label',(role==='featured'?siteCopy('播放样片：', "Play film: "):siteCopy('切换到样片：', "Switch to film: "))+card.name);
      }
    }
  }

  function measure(){
    const position=pitch?scroll.scrollTop/pitch:home;
    // The first card may be hidden during a resize. The viewport always has the feature height.
    const height=scroll.clientHeight;
    const rowGap=parseFloat(getComputedStyle(wall).rowGap);
    if(!height || !deck.clientHeight || !Number.isFinite(rowGap))return;
    feature=height;
    gap=rowGap;
    peek=(deck.clientHeight-feature)/2-gap;
    const step=Math.round((feature+peek)/2+gap);
    if(step<=0)return;
    if(step!==pitch){
      pitch=step;
      wall.querySelector('.reel-spacer').style.height=range*pitch+'px';
      cancelAnimationFrame(animation);
      scroll.scrollTop=(destination??position)*pitch;
      if(destination!==null)settled(destination);
    }
    paint();
  }
  function settled(slot){
    clearTimeout(snapTimer);
    destination=null;
    rest=slot;
    if(slot<films.length||slot>range-films.length){
      rest=home+wrap(slot);
      scroll.scrollTop=rest*pitch;
    }
    scheduleRotation();
  }
  function goTo(slot){
    if(!pitch)return;
    slot=Math.max(0,Math.min(range,slot));
    clearTimeout(snapTimer);clearTimeout(timer);
    cancelAnimationFrame(animation);
    const from=scroll.scrollTop,to=slot*pitch;
    if(reduced.matches||Math.abs(from-to)<1){
      scroll.scrollTop=to;paint();settled(slot);return;
    }
    destination=slot;
    const start=performance.now(),duration=Math.min(330,180+.40*Math.abs(to-from));
    function align(now){
      const t=Math.max(0,Math.min(1,(now-start)/duration));
      scroll.scrollTop=to+(from-to)*Math.pow(1-t,3);
      if(t<1)animation=requestAnimationFrame(align);
      else {paint();settled(slot);}
    }
    animation=requestAnimationFrame(align);
  }
  function move(delta){
    goTo((destination??Math.round(scroll.scrollTop/pitch))+delta);
  }
  function scheduleSnap(){
    clearTimeout(snapTimer);
    if(holding||destination!==null)return;
    snapTimer=setTimeout(()=>{
      const position=scroll.scrollTop/pitch, travel=position-rest;
      let slot=Math.round(position);
      // A light wheel notch or a short intentional swipe can still reach its neighbour.
      if(slot===rest && Math.abs(travel)*pitch>=Math.min(24,pitch*.18))slot+=Math.sign(travel);
      goTo(slot);
    },settleDelay);
  }
  scroll.addEventListener('scroll',()=>{
    if(!pitch)return;
    paint();clearTimeout(timer);
    if(destination===null){
      if(Math.abs(scroll.scrollTop-rest*pitch)<1)scheduleRotation();
      else scheduleSnap();
    }
  },{passive:true});
  function takeControl(delay){
    clearTimeout(timer);clearTimeout(snapTimer);cancelAnimationFrame(animation);
    destination=null;settleDelay=delay;
  }
  scroll.addEventListener('wheel',event=>{
    if(!stage.classList.contains('reel-ready')||event.ctrlKey||event.metaKey||event.shiftKey||!event.deltaY||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
    takeControl(165);scheduleSnap();
  },{passive:true});
  scroll.addEventListener('touchstart',()=>{holding=true;takeControl(125);},{passive:true});
  function endTouch(event){
    holding=event.touches.length>0;
    if(!holding)scheduleSnap();
  }
  scroll.addEventListener('touchend',endTouch,{passive:true});
  scroll.addEventListener('touchcancel',endTouch,{passive:true});

  // On touchscreens the browser handles the drag. Add click-and-drag for a mouse.
  scroll.addEventListener('pointerdown',event=>{
    if(event.pointerType!=='mouse'||event.button!==0)return;
    ignoreClick=false;holding=true;takeControl(125);
    drag={id:event.pointerId,y:event.clientY,top:scroll.scrollTop};
  });
  window.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const delta=drag.y-event.clientY;
    if(!ignoreClick && Math.abs(delta)<4)return;
    if(!ignoreClick){ignoreClick=true;scroll.setPointerCapture(drag.id);}
    scroll.scrollTop=drag.top+delta;
  });
  function endDrag(event){
    if(!drag||event.pointerId!==drag.id)return;
    drag=null;holding=false;scheduleSnap();
    if(ignoreClick)setTimeout(()=>{ignoreClick=false;},0);
  }
  window.addEventListener('pointerup',endDrag);
  window.addEventListener('pointercancel',endDrag);
  scroll.addEventListener('click',event=>{
    if(ignoreClick){event.preventDefault();event.stopImmediatePropagation();}
  },true);

  document.getElementById('previous-film').onclick=()=>move(-1);
  document.getElementById('next-film').onclick=()=>move(1);
  rotation.onclick=()=>{stopped=!stopped;run();};
  section.addEventListener('keydown',e=>{
    if(!active||!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();move(e.key==='ArrowDown'?1:-1);
  });
  function openFilm(){
    returnFocus=document.activeElement;
    full.src=asset(selected,'.mp4');full.poster=asset(selected,'.webp');
    player.setAttribute('aria-label',films[selected][1]+siteCopy(' 样片播放器', " film player"));
    player.showModal();document.body.style.overflow='hidden';run();full.play().catch(()=>{});
  }
  playFeatured.onclick=openFilm;
  player.querySelector('.player-close').onclick=()=>player.close();
  player.addEventListener('close',()=>{
    full.pause();full.removeAttribute('src');full.load();document.body.style.overflow='';
    if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
    run();
  });
  player.addEventListener('click',e=>{if(e.target===player&&e.clientY<player.getBoundingClientRect().top)player.close();});
  stage.addEventListener('chapterchange',e=>{
    active=e.detail==='screening';section.classList.toggle('is-screening',active);
    if(active && !stopped)title.classList.add('typed');
    run();
  });
  section.classList.toggle('is-screening',active);if(active)title.classList.add('typed');
  document.addEventListener('visibilitychange',run);
  reduced.addEventListener('change',()=>{stopped=reduced.matches;run();});
  document.querySelector('#brief-dialog').addEventListener('close',run);
  measure();new ResizeObserver(measure).observe(wall);run();
})();
