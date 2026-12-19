(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const icon=(id,cls='')=>`<svg aria-hidden="true" class="${cls}"><use href="#${id}"/></svg>`;
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=$('#bay'), dialog=$('dialog'), inside=$('#inside');
  const github='https://github.com/Akash-pugazh';
  const archive=location.protocol==='file:'?'2026/index.html':'2026/';
  const sites={
    lab:{name:'Hardware Lab',icon:'chip',color:'#088170',x:-7.75,z:-3.05,stop:-.25,task:'Wire the display'},
    swarm:{name:'Swarm HQ',icon:'swarm',color:'#7543c8',x:7.8,z:-3.1,stop:-.28,task:'Dispatch three agents'},
    sound:{name:'Sound Studio',icon:'note',color:'#0779a9',x:-7.7,z:5.6,stop:3.32,task:'Repeat the melody'},
    mail:{name:'Contact',icon:'mail',color:'#dd5034',x:7.7,z:5.7,stop:3.41},
    about:{name:'About Aakash',icon:'person',color:'#207964',x:0,z:-4.35,stop:-2.6},
    work:{name:'Field Station',icon:'radio',color:'#087869',x:-21,z:-1.42,stop:1.09},
    tools:{name:'Browser Mill',icon:'globe',color:'#286cc6',x:21,z:-1.42,stop:1.09}
  };
  const cells=[[-3.81,1],[3.81,1],[0,6.14],[3.98,-3.39],[-18.1,1],[18.1,1]];
  const fresh=()=>({on:[],cells:[]});
  let progress=fresh();
  try{
    const save=JSON.parse(localStorage.getItem('circuit-bay-v1'));
    if(Array.isArray(save?.on)&&Array.isArray(save?.cells)){
      progress.on=Object.keys(sites).filter(k=>sites[k].task&&save.on.includes(k));
      progress.cells=cells.map((_,i)=>i).filter(i=>save.cells.includes(i));
    }
  }catch{}
  function score(){
    $('#collected').textContent=`${progress.cells.length} / ${cells.length}`;
    $('#built').textContent=`${progress.on.length} / 3`;
    for(const [key,site] of Object.entries(sites)){
      if(key==='about')continue;
      const active=progress.on.includes(key);
      site.button.classList.toggle('online',active);
      site.button.innerHTML=icon(active?'done':site.icon)+site.name;
    }
    try{localStorage.setItem('circuit-bay-v1',JSON.stringify(progress))}catch{}
  }
  for(const [key,site] of Object.entries(sites)){
    const b=site.button=document.createElement('button');
    b.className=key==='about'?'sign-link':'tag';b.style.setProperty('--color',site.color);
    b.setAttribute('aria-label',site.name);b.onclick=()=>travel(key);$('#markers').append(b);
  }
  score();
  let audio,enabled=false;
  function tone(f=490,d=.095,delay=0){
    if(!enabled||!window.AudioContext)return;
    audio??=new AudioContext();if(audio.state==='suspended')audio.resume();
    const t=audio.currentTime+delay,osc=audio.createOscillator(),gain=audio.createGain();
    osc.type='triangle';osc.frequency.value=f;gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.11,t+.009);gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+d+.02);
  }
  $('#sound').onclick=()=>{
    enabled=!enabled;$('#sound').ariaPressed=String(enabled);$('#sound').innerHTML=icon(enabled?'audio':'mute');tone();tone(739,.17,.08);
  };
  let toastTimer;
  function toast(text,ms=2400){
    clearTimeout(toastTimer);$('#toast').textContent=text;$('#toast').classList.add('pop');
    toastTimer=setTimeout(()=>$('#toast').classList.remove('pop'),ms);
  }
  let bay;
  try{bay=makeBay(canvas,sites,cells,progress,quiet)}catch(err){console.warn('3D unavailable:',err)}
  $('#loading').hidden=true;
  const player={x:0,z:1,h:0,v:0,angle:0,moving:false,started:false};
  const keys=new Set();let pointer=null,route=[],destination=null,nearby=null,last=performance.now(),elapsed=0;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  function jump(){
    if(player.h>.001||dialog.open)return;
    player.v=6.8;player.started=true;tone(345);tone(565,.12,.06);
  }
  $('#jump-key').onclick=jump;
  // Walking and auto-navigation share the same collision map. The bridge
  // entrances are intentionally narrow; tapping across water routes via land.
  function walkable(x,z){
    if(Math.abs(x)>25.12||Math.abs(z)>7.6)return false;
    const ax=Math.abs(x),az=Math.abs(z);
    if(ax>11.98&&ax<16.44&&Math.abs(z-1)>1.09)return false;
    if(ax>=16.44&&(az>4.93||Math.hypot(Math.max(0,ax-22.6),Math.max(0,az-2.6))>2.68))return false;
    if(ax<=11.98&&Math.hypot(Math.max(0,ax-9),Math.max(0,az-5.42))>3.04)return false;
    if(az>6.3&&z<0)return false;
    if(ax>10.63&&ax<12.12&&Math.abs(z-1)>1.59)return false;
    if(ax<3.55&&Math.abs(z+4.35)<.92)return false;
    if(Math.abs(ax-7.82)<2.53&&Math.abs(z+3.07)<2.36)return false;
    if(Math.abs(ax-7.72)<2.41&&Math.abs(z-5.65)<1.96)return false;
    if(Math.abs(ax-21)<2.39&&Math.abs(z+1.42)<2.04)return false;
    return true;
  }
  function stop(){route=[];destination=null}
  function navigate(x,z,site){
    const dest={x,z,site};
    if(!walkable(x,z)){if(!site)toast('Stay on land or use a bridge.',1350);return}
    const start={x:Math.round(player.x*2)*.5,z:Math.round(player.z*2)*.5};
    const queue=[start],seen=new Set();let end;
    for(let n=0;n<queue.length;n++){
      const p=queue[n];if(distance(p,dest)<.53){end=p;break}
      for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
        const u=p.x+a*.5,v=p.z+b*.5,k=u*200+v;
        if(seen.has(k)||!walkable(u,v))continue;
        seen.add(k);queue.push({x:u,z:v,prev:p});
      }
    }
    if(!end)return;
    const points=[dest];for(let p=end;p.prev;p=p.prev)points.unshift(p);
    route=[];let at=player;
    for(let i=0;i<points.length;){
      let j=points.length-1;
      for(;j>i;j--){
        const p=points[j],steps=Math.ceil(distance(p,at)*6);let clear=true;
        for(let s=1;s<steps;s++)if(!walkable(at.x+(p.x-at.x)*s/steps,at.z+(p.z-at.z)*s/steps)){clear=false;break}
        if(clear)break;
      }
      at=points[j];route.push(at);i=j+1;
    }
    destination=dest;player.started=true;
  }
  function travel(key){
    const site=sites[key];if(!bay){show(key);return}
    if(dialog.open)dialog.close();
    tone(510);navigate(site.x,site.stop,key);
  }
  function release(){keys.clear();pointer=null;$('#stick').hidden=true}
  window.addEventListener('blur',release);
  canvas.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||!bay)return;
    canvas.setPointerCapture(e.pointerId);pointer={x:e.clientX,y:e.clientY,dx:0,dy:0,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
    if(!pointer||e.pointerId!==pointer.id)return;
    const p=pointer,x=e.clientX-p.x,y=e.clientY-p.y,len=Math.hypot(x,y);
    if(len<6&&!p.drag)return;
    p.drag=true;stop();p.dx=x/Math.max(36,len);p.dy=y/Math.max(36,len);
    const stick=$('#stick');stick.hidden=false;stick.style.left=p.x+'px';stick.style.top=p.y+'px';
    stick.firstElementChild.style.translate=`${p.dx*35}px ${p.dy*35}px`;
  };
  canvas.onpointercancel=release;
  canvas.onpointerup=e=>{
    if(!pointer||e.pointerId!==pointer.id)return;
    if(!pointer.drag){
      const p=bay.pickPoint(e.clientX,e.clientY);
      const building=Object.entries(sites).find(([,s])=>Math.abs(p.x-s.x)<2.5&&p.z>s.z-4.4&&p.z<s.z+1.52);
      const cell=cells.find(([x,z],i)=>!progress.cells.includes(i)&&Math.hypot(p.x-x,p.z+1.18-z)<.82);
      if(cell)navigate(...cell);
      else if(building)travel(building[0]);
      else if(Math.hypot(p.x-player.x,p.z+1.43-player.z)<.91)jump();
      else navigate(p.x,p.z);
    }
    pointer=null;$('#stick').hidden=true;
  };
  const controls=['arrowup','arrowdown','arrowleft','arrowright','a','d','w','s','shift'];
  window.addEventListener('keydown',e=>{
    if(dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
    const key=e.key.toLowerCase();
    if(controls.includes(key)){keys.add(key);stop();canvas.focus({preventScroll:true});e.preventDefault()}
    if(e.repeat)return;
    if(key===' '&&!e.target.closest('button,a')){e.preventDefault();jump()}
    if(key==='e'&&nearby)show(nearby);
    if(key==='m'||key==='p'||key==='escape'){
      e.preventDefault();
      show({m:'map',p:'projects',escape:'menu'}[key]);
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  function collect(){
    cells.forEach(([x,z],i)=>{
      if(progress.cells.includes(i)||Math.hypot(x-player.x,z-player.z)>.84)return;
      progress.cells.push(i);score();bay.burst(x,z);tone(775,.14);tone(1150,.21,.09);
      toast(progress.cells.length===cells.length?'All bolts found! The drone crew is yours.':`Power bolt  ${progress.cells.length} / ${cells.length}`,1550);
    });
  }
  const near=$('#near');near.onclick=()=>{if(nearby)show(nearby)};
  function step(dt){
    const held=(a,b)=>Number(keys.has(a)||keys.has(b));
    let dx=held('d','arrowright')-held('a','arrowleft')+(pointer?.dx||0);
    let dz=held('s','arrowdown')-held('w','arrowup')+(pointer?.dy||0);
    let stride=(keys.has('shift')?10:6.9)*dt;
    if(route.length){
      const point=route[0];dx=point.x-player.x;dz=point.z-player.z;
      const len=Math.hypot(dx,dz);stride=Math.min(9.1*dt,len);
      if(len<.06){
        route.shift();
        if(!route.length){const key=destination.site;stop();if(key)show(key)}
      }
    }
    const len=Math.hypot(dx,dz);player.moving=len>.001;
    if(player.moving){
      player.angle=Math.atan2(dx,dz);player.started=true;
      const x=player.x+dx*stride/len,z=player.z+dz*stride/len;
      if(walkable(x,player.z))player.x=x;
      if(walkable(player.x,z))player.z=z;
      collect();
    }
    player.v-=dt*18;player.h=Math.max(0,player.h+dt*player.v);if(player.h===0)player.v=0;
    const active=Object.keys(sites).find(k=>Math.hypot(player.x-sites[k].x,player.z-sites[k].stop)<1.49);
    if(active!==nearby){nearby=active;near.hidden=!active;if(active)near.innerHTML=`<kbd>E</kbd> ${sites[active].name}`}
  }
  function frame(now){
    requestAnimationFrame(frame);
    if(dialog.open||document.hidden)return;
    const dt=Math.min(.24,(now-last)/1000);last=now;elapsed+=dt;
    // Keep collision tests reliable even on machines using software WebGL.
    const steps=Math.ceil(dt/.032);
    for(let i=0;i<steps&&!dialog.open;i++)step(dt/steps);
    bay.draw(player,elapsed,dt,destination,false);
  }
  function resize(){if(bay){bay.resize();bay.draw(player,elapsed,0,destination,true)}}
  window.addEventListener('resize',resize);
  if(bay){resize();requestAnimationFrame(frame)}
  else {$('#markers').hidden=true;canvas.style.background='center / min(85vw,720px) auto no-repeat url(board.webp),#eef5ed'}

  // The directory and world share a single set of public project descriptions.
  const projects={
    'claude-swarm':['Claude Swarm','Claude Code · tmux · Shell','I built a plugin for running teams of Claude Code agents in parallel. It creates specialized roles and opens their sessions side by side in tmux so I can watch the work and step in.','swarm'],
    'sfy-cli':['sfy-cli','Python · Textual · Spotify','A keyboard-driven Spotify client for the terminal. I built search, queue management, playback controls and device switching, with album covers rendered as ASCII art.','sound'],
    'esp-ht16k33':['HT16K33 driver','C · ESP-IDF · I²C','My driver for LED matrices and seven-segment displays shares the I²C bus with other peripherals. It buffers a full frame, writes it in 17 bytes and reads the key matrix.','lab','matrix'],
    'mt-mp3':['mt-mp3','React · Capacitor · Express','I built a mobile music player with a queue, Android media controls and progressive playback. The React client talks to an Express API, with Capacitor packaging the Android app.','sound'],
    'gg_flash_mgr':['GG Flash Manager','C · ESP32 · LittleFS','I built a storage component for external SPI flash. It appends timestamped records, reads them in chunks and clears older entries as storage fills.','lab','flash'],
    'open-with-custom-url-firefox':['Open With Custom URL','Firefox · WebExtensions','A context-menu extension that opens a link with a URL prefix you choose. The popup validates the base URL and remembers the setting locally.','tools']
  };
  const historyStack=[];
  let cleanup=null,current=null,viewer;
  const row=(name,desc,ico,cmd,value,color='#167c75')=>`<button class="row" style="--color:${color}" data-${cmd}="${value}">${icon(ico)}<span>${name}${desc?`<small>${desc}</small>`:''}</span>${icon('next','right')}</button>`;
  const link=(text,url,ico='out')=>`<a class="row" href="${url}" target="_blank" rel="noopener noreferrer">${icon(ico)}<span>${text}</span>${icon('out','right')}</a>`;
  const action=(text,cmd,value,ico='next')=>`<button class="key primary" data-${cmd}="${value}">${text}${icon(ico)}</button>`;
  function list(site){return Object.entries(projects).filter(([,v])=>!site||v[3]===site).map(([id,[name,desc,,key]])=>row(name,desc,sites[key].icon,'show',id,sites[key].color)).join('')}
  function directory(){
    return list('swarm')+list('sound')+list('tools')+'<h3>ESP-IDF components</h3>'+list('lab')+link('All repositories on GitHub',github+'?tab=repositories','git');
  }
  const nav=(key,desc='')=>row(sites[key].name,desc,sites[key].icon,'show',key,sites[key].color);
  function panel(key){
    if(projects[key]){
      const [name,tech,text,site,type]=projects[key];
      return [name,`<p><strong>${tech}</strong></p>${type?'<div class="preview"></div>':''}<p>${text}</p>${link('View source on GitHub',github+'/'+key,'git')}${nav(site)}`];
    }
    const s=sites[key];
    if(s?.task){
      const desc={lab:'Wire an LED panel, or inspect the C components I built for ESP32 devices.',swarm:'Try a tiny dispatch game inspired by my multi-agent plugin. These workers are simulated locally.',sound:'Play back a pattern on the sampler, then explore my terminal and Android music players.'};
      return [s.name,`<p>${desc[key]}</p><div class="buttons">${action((progress.on.includes(key)?'Replay: ':'')+s.task,'show','game-'+key,'bolt')}</div><h3>${key==='lab'?'ESP-IDF components':'Projects'}</h3>${list(key)}${key==='lab'?row('Inspect an ESP32 board','Interactive hardware model','chip','show','board')+nav('work'):''}`];
    }
    switch(key){
      case 'board':return ['ESP32 bench','<div class="preview"></div><p>An interactive illustration of an ESP32 development board. The metal shield covers the radio module, and the gold pins connect the board to external devices.</p>'+list('lab')];
      case 'tools':return ['Browser Mill','<p>A small tool for a shortcut I wanted in Firefox.</p>'+list('tools')+link('More tools on GitHub',github+'?tab=repositories','git')];
      case 'projects':return ['Recent projects',directory()];
      case 'about':return ['Aakash Pugazh',`<p><strong>Embedded systems developer · Chennai, India</strong></p><p>I write C firmware for ESP32 devices. My favorite way to work is to prototype quickly, put the code on a real board and see what happens.</p><p>I also enjoy live coding, exploring random JavaScript tools and tinkering with keyboards and desk setups. Away from the desk, I work out and edit videos in DaVinci Resolve and Premiere Pro.</p>${nav('work','Firmware, hardware testing and connectivity')}${nav('mail')}${link('GitHub profile',github,'git')}`];
      case 'work':return ['Field Station',`<p><strong>What I work on</strong></p><h3>Firmware &amp; hardware</h3><p>I write C with ESP-IDF, build LED display drivers and test them on physical boards. I use GPIO and UART to check how the firmware and hardware interact.</p><h3>Wireless &amp; updates</h3><p>I’ve worked on Bluetooth Low Energy pairing and data transfer to Android, tested reconnections and fixed issues with over-the-air updates. I’ve also worked with Wi-Fi provisioning and MQTT.</p><h3>Storage &amp; sync</h3><p>I built a circular buffer for readings on external SPI flash. To investigate missing or duplicate readings, I compared timestamps on the device with the history in the app.</p><h3>Beyond the board</h3><p>I’ve built Android apps with Kotlin and Jetpack Compose and backend APIs with JavaScript and Express.</p>${nav('lab')}${nav('about')}`];
      case 'mail':return ['Contact Aakash',`<p>Working on a device, a firmware problem or a tool you’d like to build together? Send me a note.</p>${link('aakashit13@gmail.com','mailto:aakashit13@gmail.com','mail')}${link('Akash-pugazh on GitHub',github,'git')}${link('@akash_pugazh on X','https://x.com/akash_pugazh','social-x')}${link('LinkedIn','https://www.linkedin.com/in/aakash2003','linkedin')}${link('@akash.arc__ on Instagram','https://www.instagram.com/akash.arc__/','instagram')}${link('u/Akash_me on Reddit','https://www.reddit.com/user/Akash_me/','reddit')}${nav('about')}`];
      case 'map':return ['Circuit Bay',`<p>Pick a place and your robot will walk there.</p><div class="map-view">${[['work'],['lab','about','swarm','sound','mail'],['tools']].map(group=>`<div>${group.map(k=>`<button title="${sites[k].name}" aria-label="Visit ${sites[k].name}" data-travel="${k}" style="--color:${sites[k].color}">${icon(sites[k].icon)}</button>`).join('')}</div>`).join('')}</div><h3>Stops</h3>`+Object.entries(sites).map(([k,v])=>row(v.name,v.task||(k==='work'?'Experience · West island':k==='tools'?'Firefox extension · East island':''),v.icon,'travel',k,v.color)).join('')];
      case 'quest':return ['Power up the bay',`<p>Restore all three circuits to light up the island. Each challenge powers a different part of the world.</p>${['lab','swarm','sound'].map(k=>row(sites[k].name,sites[k].task,progress.on.includes(k)?'done':'chip','travel',k)).join('')}<h3>Power bolts · ${progress.cells.length} / 6</h3><p>${progress.cells.length===6?'All six collected. The drone crew is online.':'Find the six floating bolts to recruit a drone crew. Look along both bridges and beside the sign.'}</p><div class="buttons">${action('Island map','show','map','map')}</div>`];
      case 'menu':return ['Circuit Bay',nav('about','Aakash Pugazh · Embedded systems developer')+nav('work','Explore my experience')+row('Projects','Browse the latest repositories','folder','show','projects')+nav('mail','Email and social profiles')+link('2026 portfolio',archive,'archive')+row('Power quest','Three challenges and six bolts','bolt','show','quest')+row('Controls & settings','','menu','show','settings')];
      case 'settings':return ['Controls & settings',`<p>Click a location to walk there, or hold and drag to steer. Tap the robot to jump. Select its name board to meet Aakash.</p><p><strong>WASD / arrows</strong> · Walk<br><strong>Shift</strong> · Boost &nbsp; <strong>Space</strong> · Jump<br><strong>E</strong> · Interact &nbsp; <strong>M</strong> · Map &nbsp; <strong>P</strong> · Projects<br><strong>Esc</strong> · Menu / close</p><p>Progress stays in this browser. Motion follows your system settings.</p><div class="buttons">${action('Return to spawn','reset','home','again')}<button class="key" data-show="reset">Clear progress</button></div>`];
      case 'reset':return ['Clear progress?',`<p>This removes collected bolts and completed challenges from this browser.</p>${action('Clear and restart','reset','all','again')}`];
    }
    return [sites[key.slice(5)].task,'<div class="puzzle"></div>'];
  }
  function show(key,back=false){
    if(!back&&dialog.open&&current!==key)historyStack.push(current);
    cleanup?.();cleanup=null;current=key;release();stop();
    const [title,html]=panel(key);
    $('#heading').textContent=title;inside.innerHTML=html;$('#back').hidden=!historyStack.length;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;$('#close-dialog').focus({preventScroll:true});
    if(key.startsWith('game-'))challenge(key.slice(5));
    if($('.preview'))inspect(projects[key]?.[4]||'board');
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    const {show:key,travel:site,reset}=b.dataset;
    if(key)show(key);
    if(site)travel(site);
    if(reset){
      if(reset==='all'){Object.assign(progress,fresh());score()}
      stop();Object.assign(player,{x:0,z:1,h:0,v:0,started:false});dialog.close();resize();
    }
  });
  $('#close-dialog').onclick=()=>dialog.close();
  $('#back').onclick=()=>show(historyStack.pop(),true);
  dialog.addEventListener('close',()=>{cleanup?.();cleanup=null;historyStack.length=0;current=null;release();last=performance.now()});
  dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
  // Keep the inspection bench independent of the game's camera and controls.
  function inspect(type){
    const slot=$('.preview');
    if(!bay){slot.innerHTML='<img src="board.webp" alt="ESP32 development board" width="100%">';return}
    const c=viewer?.canvas||document.createElement('canvas');
    if(!viewer){
      const engine=hardware(c);
      if(!engine)return;
      viewer={canvas:c,engine};
    }
    slot.append(c);c.tabIndex=0;c.id='inspect';c.setAttribute('aria-label','Hardware illustration. Rotate with arrow keys or drag.');
    const layer=document.createElement('button');layer.className='key square';layer.innerHTML=icon('layers');
    layer.setAttribute('aria-label','Separate layers');layer.ariaPressed='false';slot.append(layer);
    const {engine}=viewer;engine.load(type);
    let pitch=.75,yaw=0,roll=type==='matrix'?-.33:.64,spread=0,drag=null;
    function render(){
      const a=Math.cos(roll),b=Math.sin(roll),u=Math.cos(pitch),v=Math.sin(pitch),e=Math.cos(yaw),f=Math.sin(yaw);
      const rotation=[a*e+b*v*f,b*u,b*v*e-a*f,-b*e+a*v*f,a*u,a*v*e+b*f,u*f,-v,u*e];
      engine.draw(rotation,Math.min(c.width,c.height)/(type==='board'?63+spread*1.9:54+spread*2),spread,0);
    }
    const ob=new ResizeObserver(()=>{c.width=c.clientWidth*2;c.height=c.clientHeight*2;render()});ob.observe(c);
    c.onpointerdown=e=>{drag=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId)};
    c.onlostpointercapture=()=>{drag=null};
    c.onpointermove=e=>{
      if(!drag)return;
      yaw+=(e.clientX-drag[0])*.016;pitch-=(e.clientY-drag[1])*.016;drag=[e.clientX,e.clientY];render();
    };
    c.onkeydown=e=>{
      if(!e.key.startsWith('Arrow'))return;
      e.preventDefault();yaw+=e.key==='ArrowLeft'?-.21:e.key==='ArrowRight'?.21:0;
      pitch+=e.key==='ArrowUp'?.21:e.key==='ArrowDown'?-.21:0;render();
    };
    layer.onclick=()=>{spread=spread?0:8;layer.ariaPressed=String(!!spread);render()};
    let clockTimer;
    if(type==='matrix'){
      const clock=document.createElement('button');
      clock.className='key clock';clock.title='Chennai clock demo';clock.ariaPressed='false';clock.textContent='IST';
      clock.setAttribute('aria-label','Chennai clock demo');slot.append(clock);
      const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
      const tick=()=>{engine.display(fmt.format(new Date()).replace(':',''));render()};
      clock.onclick=()=>{
        clock.ariaPressed=String(clock.ariaPressed!=='true');
        if(clock.ariaPressed==='true'){tick();clockTimer=setInterval(tick,1000)}
        else{clearInterval(clockTimer);engine.display('initials');render()}
      };
    }
    cleanup=()=>{ob.disconnect();clearInterval(clockTimer)};
  }
  function challenge(key){
    const board=$('.puzzle'),timers=[];
    let won=false;
    const later=(fn,t)=>timers.push(setTimeout(fn,t));
    cleanup=()=>timers.forEach(clearTimeout);
    const result=message=>$('#result').textContent=message;
    const start=(caption,html)=>{
      board.innerHTML='<p>'+caption+'</p>'+html+'<div id="result" role="status"></div>';
    };
    function win(){
      if(won)return;won=true;
      if(!progress.on.includes(key))progress.on.push(key);
      score();[440,554,659,880].forEach((n,i)=>tone(n,.28,i*.1));
      const effect={lab:'Power is flowing. The display is on!',swarm:'Build complete. A helper drone is online!',sound:'In tune! The speakers are playing.'};
      result(effect[key]);
      board.querySelectorAll('button').forEach(b=>b.disabled=true);
      if(progress.on.length===3)board.insertAdjacentHTML('beforeend','<p class="reward">All stations online! You unlocked the gold crown.</p>');
      board.insertAdjacentHTML('beforeend','<div class="buttons"><button class="key primary" id="return">Back to the island</button><button class="key" id="replay">Replay</button></div>');
      $('#return').onclick=()=>dialog.close();
      $('#replay').onclick=()=>show('game-'+key,true);
      $('#return').focus({preventScroll:true});
      if(bay)bay.burst(player.x,player.z);
    }
    if(key==='lab'){
      start('Rotate the tiles to carry power from the top left to the bottom right.', '<div class="wires"></div>');
      const bends=[2,3,5,6],rotation=[1,0,1,0,1,2,3,0,1];
      if(progress.on.includes('lab'))for(let i=1;i<9;i++)rotation[i]=Math.floor(Math.random()*4);
      const tiles=rotation.map((_,i)=>{
        const b=document.createElement('button');
        b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+(bends.includes(i)?'M12 0v12h12':'M0 12h24')+'"/></svg>';
        b.onclick=()=>{rotation[i]++;tone(315+i*32);update()};
        $('.wires').append(b);return b;
      });
      function update(){
        const ports=tiles.map((b,i)=>{
          const dirs=(bends.includes(i)?[0,1]:[1,3]).map(n=>(n+rotation[i])%4);
          b.classList.remove('lit');b.firstChild.style.transform='rotate('+rotation[i]*90+'deg)';
          b.setAttribute('aria-label','Tile '+(i+1)+': '+dirs.map(n=>['up','right','down','left'][n]).join(' and '));
          return dirs;
        });
        let cell=0,from=3,lit=0;
        while(ports[cell]?.includes(from)&&lit<9){
          tiles[cell].classList.add('lit');lit++;
          const to=ports[cell].find(n=>n!==from);
          if(cell===8&&to===1){win();return}
          if((to===1&&cell%3===2)||(to===3&&cell%3===0))break;
          from=(to+2)%4;cell+=[-3,1,3,-1][to];
        }
        result(lit?lit+' tiles powered':'Turn the first tile to connect power.');
      }
      update();
    }else if(key==='swarm'){
      start('Finish all eight jobs in four turns. Two agents can run per turn. Pick a pair, then dispatch them.', '<div class="agents"></div><div class="buttons"><button class="key primary" id="dispatch">Run turn</button><button class="key" id="restart">Restart</button></div>');
      const jobs=[3,3,2],pair=new Set();let turn=0;
      const agents=['Firmware','API','Testing'].map((name,i)=>{
        const b=document.createElement('button');b.ariaPressed='false';
        b.innerHTML=icon(['chip','swarm','done'][i])+name+'<small></small>';
        b.onclick=()=>{
          if(pair.has(i))pair.delete(i);
          else if(pair.size<2)pair.add(i);
          b.ariaPressed=String(pair.has(i));tone(370+90*i);draw();
        };
        $('.agents').append(b);return b;
      });
      function draw(){
        agents.forEach((b,i)=>{b.lastChild.textContent=jobs[i]?jobs[i]+' left':'Done';b.disabled=!jobs[i]});
        $('#dispatch').disabled=pair.size!==2;
        if(jobs.every(n=>n===0))return win();
        if(Math.max(...jobs)>4-turn){
          result('One queue is too long. Restart and spread its jobs across more turns.');
          $('#dispatch').disabled=true;agents.forEach(b=>b.disabled=true);return;
        }
        result('Turn '+(turn+1)+' of 4 · '+pair.size+' of 2 agents selected');
      }
      $('#dispatch').onclick=()=>{for(const i of pair){jobs[i]--;agents[i].ariaPressed='false'}turn++;pair.clear();tone(690);draw()};
      $('#restart').onclick=()=>show('game-swarm',true);draw();
    }else{
      start('Watch the four pads light up, then play the same sequence. Sound is optional.', '<div class="pads"></div><div class="buttons"><button id="listen" class="key primary">Play pattern</button></div>');
      const notes=[262,330,392,523],pattern=notes.map(()=>Math.floor(Math.random()*4));
      let index=0,waiting=true;
      const pads=notes.map((n,i)=>{
        const b=document.createElement('button');b.textContent=i+1;b.style.setProperty('--pad',['#fa9f81','#ffe271','#72e4c7','#b4b5ff'][i]);$('.pads').append(b);
        b.onclick=()=>{
          if(waiting)return;
          flash(i);
          if(i!==pattern[index]){index=0;result('Try again from the first note.');return}
          index++;if(index===4)win();else result(index+' of 4 correct');
        };return b;
      });
      function flash(i){pads[i].classList.add('flash');tone(notes[i],.33);later(()=>pads[i].classList.remove('flash'),310)}
      $('#listen').onclick=()=>{
        waiting=true;index=0;$('#listen').disabled=true;
        pattern.forEach((n,i)=>later(()=>{flash(n);result('Note '+(i+1)+': pad '+(n+1))},i*620));
        later(()=>{waiting=false;result('Your turn');$('#listen').disabled=false;$('#listen').textContent='Hear again'},2400);
      };
      result('Ready when you are.');
    }
  }
  if(!bay)show('menu');
  else if(location.hash){
    const initial=location.hash.slice(1);
    const alias={home:'',experience:'work',contact:'mail',stack:'work',flash:'gg_flash_mgr'};
    const key=Object.hasOwn(alias,initial)?alias[initial]:initial;
    if(key==='projects'||Object.hasOwn(sites,key)||Object.hasOwn(projects,key))show(key);
  }
})();
