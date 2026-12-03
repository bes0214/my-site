(() => {
  const stage=document.querySelector('.stage');
  const journey=document.querySelector('.journey');
  const backdrop=document.querySelector('.scene-backdrop');
  const closingScreen=document.getElementById('closing');
  const endingTrack=document.querySelector('.workspace-track');
  const endingStage=document.querySelector('.ending-stage');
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
  let active = -1, updateFrame = 0, caseOverflow=0;
  function measureEnding(){
    caseOverflow=Math.max(0,workspace.offsetHeight-endingStage.offsetHeight);
    endingTrack.style.setProperty('--case-overflow',caseOverflow+'px');
    schedule();
  }

  function update() {
    updateFrame = 0;
    const range = Math.max(1, journey.offsetHeight - stage.offsetHeight);
    const position = clamp(-journey.getBoundingClientRect().top / range) * last;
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
    document.body.style.setProperty('--lower-page',paper.toFixed(4));
    stage.style.setProperty('--process-visibility',(1-leave).toFixed(4));
    stage.classList.toggle('reel-ready',Math.abs(position-screening)<.12);
    stage.classList.toggle('night',darkness>.53);
    const wash=lerp(Number(a.dark),Number(b.dark),mix);
    const darkInkSurface=wash>.49;
    mast.classList.toggle('night',darkness>.53||darkInkSurface);
    stage.classList.toggle('dark-chapter',darkInkSurface);
    mast.classList.toggle('paper',lowerPage>0&&!darkInkSurface);

    const step=range/last;
    const endingOffset=-endingTrack.getBoundingClientRect().top-step;
    const readOffset=Math.min(caseOverflow,Math.max(0,endingOffset));
    const closing=clamp((endingOffset-caseOverflow)/step);
    const caseExit=smooth(closing/.57);
    const inviteEnter=smooth((closing-.35)/.6);
    workspace.style.translate='0 '+(-readOffset-(reduced.matches?0:42*caseExit)).toFixed(2)+'px';
    workspace.style.scale=reduced.matches?'1':String(1-.028*caseExit);
    closingScreen.style.visibility=closing>0?'visible':'hidden';
    closingScreen.style.opacity=inviteEnter;
    closingScreen.style.translate='0 '+(reduced.matches?0:38*(1-inviteEnter)).toFixed(2)+'px';
    closingScreen.inert=closing<.55;
    closingScreen.setAttribute('aria-hidden',String(closingScreen.inert));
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
      el.style.visibility=alpha>0?'visible':'hidden';
      el.style.opacity=alpha;
      if(i!==last) el.style.translate='0 '+(reduced.matches?0:shift.toFixed(2))+'px';
    });
    // Only the industry index softens its particles beneath the content.
    const view=backdrop.getBoundingClientRect();
    const areas=chapters[index].textAreas;
    maskRects.fill(-4);
    for(let i=0;i<areas.length;i++){
      const r=areas[i].getBoundingClientRect();
      maskRects.set([(r.left-view.left)/view.width,(r.top-view.top)/view.height,
                     (r.right-view.left)/view.width,(r.bottom-view.top)/view.height],4*i);
    }
    const protection=areas.length?Number(chapters[index].el.style.opacity):0;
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
  function jump(key,instant=false) {
    const i=keys.indexOf(key);
    if(i<0) return;
    const top=journey.offsetTop+(journey.offsetHeight-stage.offsetHeight)*i/last;
    window.scrollTo({top,behavior:instant||reduced.matches?'instant':'smooth'});
  }
  function jumpToHash(instant=false) {
    const hash=location.hash.slice(1);
    if(hash==='intro') {
      history.replaceState(history.state,'','#industries');
      jump('industries',instant);
    } else if(hash==='closing') {
      const top=endingTrack.getBoundingClientRect().top+window.scrollY+endingTrack.offsetHeight-endingStage.offsetHeight;
      window.scrollTo({top,behavior:instant||reduced.matches?'instant':'smooth'});
    } else {
      jump(hash==='script'?'storyboard':hash,instant);
    }
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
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
  endingResize.observe(workspace);endingResize.observe(endingStage);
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
