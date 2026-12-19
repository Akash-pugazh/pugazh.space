// Circuit Bay. Coordinates are in world units, with +Z toward the player.
function makeBay(canvas, sites, cells, progress, quiet) {
  const T = THREE, pi = Math.PI, tau = 2*pi;
  const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,160);
  const sun=new T.DirectionalLight(0xfff3db,2.04);
  sun.position.set(-13,24,10);
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-27,right:27,top:20,bottom:-20,near:.1,far:64});
  sun.shadow.normalBias=.028;sun.shadow.bias=-.00028;sun.castShadow=true;
  const sky=new T.HemisphereLight(0xfffaff,0xffc5aa,1.87);
  scene.add(sky,sun);
  const white=0xfff4d7, cream=0xffeabc, dark=0x253243, navy=0x233543, steel=0x536880;
  const brass=0xffac29, orange=0xff6723, mint=0x21e8be, teal=0x138079, grass=0x87d655, path=0xffd587;
  let seed=219;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  const pick=a=>a[Math.floor(rand()*a.length)];
  function add(parent,obj,x=0,y=0,z=0){parent.add(obj);obj.position.set(x,y,z);return obj}
  function group(parent,x,y,z,angle=0){const g=add(parent,new T.Group(),x,y,z);g.rotation.y=angle;return g}
  const fixed=group(scene), materials=new Map(), geometry=new Map();
  function mesh(parent,geo,color,x,y,z){
    if(typeof color==='number'){
      if(!materials.has(color))materials.set(color,new T.MeshLambertMaterial({color}));
      color=materials.get(color);
    }
    const obj=add(parent,new T.Mesh(geo,color),x,y,z);
    obj.castShadow=obj.receiveShadow=true;
    return obj;
  }
  // Remap the vertices of a subdivided box onto a round edge profile. Shared
  // geometries keep even the little keycaps and connectors inexpensive.
  function box(parent,x,y,z,w,h,d,color,r=0){
    r=Math.min(r,w*.49,h*.49,d*.49);
    const key=r?[w,h,d,r].join(':'):'unit';
    if(!geometry.has(key)){
      const geo=new T.BoxGeometry(1,1,1,r?3:1,r?3:1,r?3:1);
      if(r){
        const p=geo.attributes.position,n=geo.attributes.normal;
        for(let i=0;i<p.count;i++){
          const a=new T.Vector3().fromBufferAttribute(p,i);
          const b=new T.Vector3(Math.sign(a.x)*(w/2-r),Math.sign(a.y)*(h/2-r),Math.sign(a.z)*(d/2-r));
          for(const axis of ['x','y','z'])a[axis]=Math.abs(a[axis])>.4?Math.sign(a[axis]):0;
          a.normalize();n.setXYZ(i,a.x,a.y,a.z);b.addScaledVector(a,r);p.setXYZ(i,b.x,b.y,b.z);
        }
      }
      geometry.set(key,geo);
    }
    const obj=mesh(parent,geometry.get(key),color,x,y,z);
    if(!r)obj.scale.set(w,h,d);
    return obj;
  }
  function cyl(parent,x,y,z,r,h,color,sides=16,top=1){
    const key='c'+sides+'/'+top;
    if(!geometry.has(key))geometry.set(key,new T.CylinderGeometry(top,1,1,sides));
    const obj=mesh(parent,geometry.get(key),color,x,y,z);obj.scale.set(r,h,r);return obj;
  }
  const ballGeo=new T.DodecahedronGeometry(1,0);
  function ball(parent,x,y,z,r,color,h=1){const obj=mesh(parent,ballGeo,color,x,y,z);obj.scale.set(r,r*h,r);return obj}
  function line(parent,x1,y1,z1,x2,y2,z2,r,color){
    const dir=new T.Vector3(x2-x1,y2-y1,z2-z1);
    const rod=cyl(parent,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,r,dir.length(),color,8);
    rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());return rod;
  }
  function face(g,x,y,z,r,d,c,n=24){const disk=cyl(g,x,y,z,r,d,c,n);disk.rotation.x=pi/2;return disk}
  function light(c){return new T.MeshBasicMaterial({color:c})}
  function drawMap(width,height,paint){
    const pad=document.createElement('canvas');pad.width=width;pad.height=height;
    const context=pad.getContext('2d');paint(context);
    const tex=new T.CanvasTexture(pad);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  const soft=drawMap(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,5,64,64,64);gradient.addColorStop(0,'#231d30d9');gradient.addColorStop(.65,'#2d224170');gradient.addColorStop(1,'#38234c00');c.fillStyle=gradient;c.fillRect(0,0,128,128);
  });
  const shadowMat=new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,opacity:.4});
  const plane=new T.PlaneGeometry(1,1);
  function shadow(g,x,z,w,d,y=.035){const s=mesh(g,plane,shadowMat,x,y,z);s.scale.set(w,d,1);s.rotation.x=-pi/2;s.castShadow=s.receiveShadow=false;return s}
  const labels=[], rotors=[], leds=[];
  function flag(key,x,y,z){labels.push({key,point:new T.Vector3(x,y,z)})}
  const waves=new T.Group();scene.add(waves);
  const water=box(fixed,0,-1.15,0,200,.2,160,0x22bfc9);water.castShadow=false;
  for(let i=0;i<680;i++){
    const x=(rand()-.5)*81,z=(rand()-.5)*45;
    if(Math.abs(x)<12&&Math.abs(z)<9)continue;
    box(waves,x,-1.02,z,.12+rand()*.85,.018,.05+rand()*.075,pick([0xb4ffff,0x58e6dc,0x48d9dc,0x229ec1]));
  }
  // A couple of cargo boats and channel buoys mark the offshore boundary.
  for(const side of [-1,1]){
    const raft=group(fixed,-side*2.9,-.89,side*13.13,side*.44);
    for(let i=0;i<5;i++)box(raft,0,.05,(i-2)*.291,2.73,.21,.269,i%2?0xc07643:0xea9c56,.063);
    for(const s of [-1,1]){
      box(raft,s*1.02,.08,0,.084,.25,1.51,cream,.022);
      cyl(raft,s*1.21,.251,.487,.086,.42,0x865236);
    }
    for(const x of [-.62,.56]){
      box(raft,x,.621,0,.953,.912,.91,0xbb6731,.069);
      for(const y of [.26,.998])box(raft,x,y,0,1,.156,1.03,0xffb456,.041);
      box(raft,x,.62,.489,.986,.126,.069,0xffb456).rotation.z=.651;
    }
    for(let i=0;i<5;i++)box(fixed,side*rand()*4,-.989,side*(13.4+rand()*.7),.61,.018,.087,0xb4fbea);
    for(const x of [-7.2,5.4,12.4]){
      const z=side*(11.87+rand()*2.5);
      cyl(fixed,x,-1.018,z,.825,.091,0x74f4db);
      cyl(fixed,x,-.875,z,.411,.285,orange,12,.7);
      cyl(fixed,x,-.57,z,.23,.41,white,12,.7);
      cyl(fixed,x,-.34,z,.16,.18,orange);ball(fixed,x,-.155,z,.128,brass);
    }
  }
  // Rounded island tiers, shoreline and the two outlying workshop islands.
  function slab(g,x,y,z,w,d,h,r,color){
    const s=new T.Shape();const a=w/2,b=d/2;
    s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);
    s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
    const geo=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:6});geo.rotateX(-pi/2);
    return mesh(g,geo,color,x,y-h,z);
  }
  for(const x of [-21,0,21]){
    const w=x?10:25,d=x?12:18;
    for(const [margin,y,h,c] of [[1.9,-1.035,.1,0x54e6d1],[.78,-1.001,.05,0xc8ffed],[.52,-.95,.12,0xffe4a6],[.22,-.62,.36,0xd58550],[0,-.16,.48,0x995032],[.26,-.06,.25,0x539f4b],[.16,0,.09,grass]]){
      slab(fixed,x,y,0,w+margin,d+margin,h,Math.min(3.6,w/3)+margin/2,c);
    }
    for(const side of [-1,1])for(let j=0;j<(x?8:18);j++){
      const size=.25+rand()*.45,px=x+(rand()-.5)*(w-4),pz=side*(d/2+.04+rand()*1.2);
      ball(fixed,px,-.88,pz,size,pick([0x84949e,0xa2a2a0,0x687687]),1.1);
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<10;j++)box(fixed,s*(12.51+.39*j),-.035,1,.36,.19,2.85,j%3?0xe89349:0xffb764,.04);
    for(const z of [-.36,2.36]){
      box(fixed,s*14.25,.45,z,4.25,.13,.14,0x904d36,.04);
      for(let j=0;j<4;j++){
        const x=s*(12.44+j*1.21);
        cyl(fixed,x,-.1,z,.147,1.75,0x925337,9);cyl(fixed,x,.78,z,.17,.13,0xffc173,9);
      }
    }
  }
  function tree(x,z,h){
    const g=group(fixed,x,0,z,rand()*2);g.scale.setScalar(h);shadow(g,0,0,1.98,1.52);
    cyl(g,0,.39,0,.156,.81,0x955339,7,.79);
    if(rand()<.58){
      const green=pick([[0x136b55,0x259c62,0x53bf59],[0x156a6d,0x148d72,0x2db483],[0x388747,0x70ad39,0x9bdc43]]);
      for(let i=0;i<3;i++)cyl(g,0,.87+i*.49,0,.85-.125*i,1.04,green[i],8,.09);
    }else{
      ball(g,0,1.15,0,.91,pick([0x2d9850,0x51b638,0x47ad60]),1.03);
      ball(g,-.34,1.48,.07,.56,0x8cd53f);ball(g,.23,1.7,-.2,.55,0x75c933);
    }
  }
  function shrub(x,z,r){shadow(fixed,x,z,r*3.5,r*2.45);ball(fixed,x,r*.45,z,r,pick([0x4caa36,0x2a9d59,0x87c832,0x359855]),.96)}
  for(let j=0;j<23;j++)tree(-10.3+j*.94,-7.58+rand()*.85,.75+rand()*.82);
  for(const s of [-1,1]){
    for(let j=0;j<6;j++)tree(s*(11.48-rand()*.58),-6+j*1.06,.67+rand()*.78);
    for(let j=0;j<4;j++)tree(s*(11.2-rand()*.66),3.6+j*1.03,.74+rand()*.6);
    for(let j=0;j<9;j++)tree(s*(17.2+rand()*7.4),-4.6+rand(),.8+rand()*.8);
    for(const [x,z,h] of [[4.45,-5.7,1.27],[5.01,-4.61,.76],[4.7,6,.77],[4.15,7.53,1.22],[9.8,7.53,.81],[10.25,7.01,1.13],[17.48,3.71,.87],[24.7,2.24,1.37]])tree(s*x,z,h);
    for(let j=0;j<20;j++)shrub(s*(1+rand()*9),-6.1+rand(),.34+rand()*.48);
    for(let j=0;j<11;j++)shrub(s*(3.2+rand()*6.2),8.12-rand()*.54,.34+rand()*.45);
    for(let j=0;j<12;j++)shrub(s*(10.8+rand()),rand()*6-6,.3+rand()*.55);
    for(const z of [-1.1,3.04,6.88])for(let j=0;j<4;j++)shrub(s*(3.29+rand()*2),z+rand()*.51,.22+rand()*.34);
  }
  // Footpaths and gold PCB routes. Each solved station changes its whole net.
  slab(fixed,0,.012,1,25,2.32,.015,.4,path);
  slab(fixed,0,.014,1.3,2.86,11.56,.014,1,path);
  for(const s of [-1,1]){
    slab(fixed,s*7.56,.02,1.6,2.15,9.35,.02,.7,path);
    slab(fixed,s*19.4,.025,1,6.82,2.21,.019,.6,path);
  }
  for(let i=0;i<260;i++){
    let x=(rand()-.5)*24,z=.12+rand()*1.8;
    if(i>160){x=(rand()-.5)*2.32;z=rand()*10-4}
    box(fixed,x,.026,z,.08+rand()*.3,.012,.034+rand()*.115,pick([0xf3bc70,0xffe59b,0xfbc883])).rotation.y=rand()*.33;
  }
  for(const [key,points] of [['lab',[[-1.8,.19],[-3.5,.19],[-4.3,-.61],[-6.1,-.61]]],['swarm',[[1.8,.19],[3.5,.19],[4.3,-.61],[6.1,-.61]]],['sound',[[-1.67,2.04],[-2.42,2.79],[-2.42,4.66],[-3.31,5.55],[-6.1,5.55]]],['mail',[[1.67,2.04],[2.42,2.79],[2.42,4.66],[3.31,5.55],[6.1,5.55]]]]){
    const material=light(0xffbf38);leds.push([key,material]);
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[a,b]=points[i];
      for(const [c,w,y] of [[0xbd792d,.19,.04],[material,.102,.057]])box(fixed,(x+a)/2,y,(z+b)/2,Math.hypot(x-a,z-b)+.05,.025,w,c).rotation.y=Math.atan2(z-b,a-x);
    }
    const [x,z]=points.at(-1);
    cyl(fixed,x,.063,z,.28,.06,0xa56226);cyl(fixed,x,.105,z,.211,.036,material);cyl(fixed,x,.13,z,.086,.035,0x7a4b23);
  }
  // Robot spawn pad.
  for(const [r,y,c] of [[2.24,.044,0xdb9a50],[2.12,.07,0xffeca9],[1.86,.098,0x7e735b],[1.74,.12,0xe1c282],[1.62,.141,0xffe6ac]])cyl(fixed,0,y,1,r,.04,c,48);
  for(let a=0;a<8;a++)box(fixed,Math.sin(a*pi/4)*1.8,.133,1+Math.cos(a*pi/4)*1.8,.31,.04,.14,orange).rotation.y=pi*a/4;
  // Stands of grass, fallen pebbles and daisies, with clear walking lanes.
  for(let j=0;j<520;j++){
    const x=(rand()-.5)*24,z=rand()*15.9-7.65;
    if(Math.abs(x)<1.53||Math.abs(z-1)<1.3||Math.abs(Math.abs(x)-7.5)<1.26||Math.hypot(x,z-1)<2.5)continue;
    if(j%8===0){
      line(fixed,x,0,z,x,.24,z,.03,0x489347);const col=pick([0xfffbce,0xfffef4,0xff7761,0xffdf21]);
      for(const [a,b] of [[-.086,0],[.086,0],[0,.086],[0,-.086]])ball(fixed,x+a,.27,z+b,.069,col);
      ball(fixed,x,.316,z,.072,0xffa319);
    }else if(j%3){
      for(let k=-1;k<=1;k++)cyl(fixed,x+k*.074,.085,z,.043,.16+rand()*.16,pick([0x55ad3b,0x6cb332,0xc0e746]),4,.01).rotation.z=-k*.47;
    }else box(fixed,x,.013,z,.09+rand()*.32,.022,.165,pick([0xa5dd55,0x7ac645,0x96d544])).rotation.y=rand();
  }
  function fence(x,z,angle,n){
    const f=group(fixed,x,0,z,angle);
    for(const y of [.24,.55])box(f,0,y,0,n,.145,.135,0xe39049,.03);
    for(let j=0;j<=n;j++){box(f,j-n/2,.384,0,.23,.79,.24,0xffbc69,.04);box(f,j-n/2,.79,0,.24,.06,.248,cream,.02)}
  }
  fence(-4.09,-2.12,-.14,2);fence(4.09,-2.12,.14,2);fence(0,8.21,0,4);
  for(const s of [-1,1]){fence(s*10.46,5.15,s*.14+pi/2,3);fence(s*20,3.98,0,4)}

  function station(x,z,angle,color,w=4.2,d=3.5){
    const g=group(fixed,x,.035,z,angle);shadow(g,0,.24,w*1.58,d*1.65,.04);
    slab(g,0,.22,0,w+.68,d+.72,.21,.56,0x86634f);
    slab(g,0,.35,0,w+.63,d+.65,.155,.51,cream);
    box(g,0,.4,0,w,.36,d,color,.14);
    for(let i=0;i<2;i++)box(g,0,.11+i*.113,d/2+.64-.33*i,1.92,.23,.67,white,.06);
    return g;
  }
  function beacon(g,x,y,z,key){
    cyl(g,x,y,z,.19,.14,dark);
    const bulb=light(0xff9938);leds.push([key,bulb]);cyl(g,x,y+.18,z,.136,.27,bulb);ball(g,x,y+.305,z,.14,bulb,.67);
  }
  function vent(g,x,y,z,w){for(let i=0;i<4;i++)box(g,x,y+i*.147,z,w,.077,.06,navy,.035)}
  // A physical, bolted-on dot board, not a screen-space title.
  const sign=group(fixed,0,0,-4.33);
  for(const s of [-1,1]){
    shadow(sign,s*2.38,0,2.4,1.8);box(sign,s*2.38,.8,0,.33,1.74,.36,navy,.046);
    box(sign,s*2.38,.28,0,.85,.55,.78,orange,.1);box(sign,s*2.38,.06,0,1,.18,.91,dark,.065);
    for(let i=0;i<3;i++)shrub(s*(1.77+i*.535),-3.83,.39+rand()*.24);
  }
  const title=group(sign,0,2.25,0);title.rotation.x=-.33;
  box(title,0,0,-.08,7.66,2.72,.6,0x343740,.22);
  box(title,0,.04,.2,7.52,2.62,.27,0xffac32,.16);
  box(title,0,.04,.345,7.26,2.4,.19,0x203442,.105);
  function lettering(c){
    c.fillStyle='#203442';c.fillRect(0,0,1536,458);
    c.fillStyle='#38515b';for(let i=0;i<1536;i+=18)for(let j=1;j<458;j+=18)c.fillRect(i,j,3,3);
    c.textAlign='center';c.textBaseline='middle';c.font='1000 175px Nunito, sans-serif';c.fillStyle='#112330';c.fillText('Aakash Pugazh',768,172,1430);
    c.fillStyle='#fffae5';c.fillText('Aakash Pugazh',768,158,1430);
    c.fillStyle='#ffce56';c.font='900 80px Nunito, sans-serif';c.fillText('Embedded Systems Developer',768,335,1350);
  }
  const signTex=drawMap(1536,458,lettering);
  document.fonts.load('1000 175px Nunito').then(()=>{lettering(signTex.image.getContext('2d'));signTex.needsUpdate=true});
  const billboard=mesh(title,new T.PlaneGeometry(7.03,2.19),new T.MeshBasicMaterial({map:signTex}),0,.04,.444);
  billboard.castShadow=false;
  for(const x of [-3.51,3.51])for(const y of [-1.04,1.12])face(title,x,y,.452,.059,.04,0xcdd6ca,8);
  for(let i=0;i<3;i++){
    const lamp=light(0xffab23);leds.push([['lab','swarm','sound'][i],lamp]);
    box(title,i*.46-.46,-1.27,.27,.34,.114,.15,lamp,.053);
  }
  // Hardware station: industrial enamel case with a socketed ESP module.
  const lab=station(-7.84,-3.08,.25,orange,4.06,3.55);
  box(lab,0,1.31,0,3.97,1.74,3.39,white,.19);
  for(const s of [-1,1]){
    box(lab,s*1.8,1.29,1.6,.35,1.73,.43,orange,.092);
    box(lab,s*1.99,1.44,.12,.19,.91,1.57,steel,.06);
    for(let j=0;j<5;j++)box(lab,s*2.1,1.44,-.48+j*.27,.094,.69,.11,dark);
    vent(lab,s*1.36,.98,1.704,.39);
  }
  box(lab,0,1.24,1.7,2,1.75,.29,navy,.115);
  for(const s of [-1,1]){box(lab,s*.442,1.2,1.87,.828,1.47,.14,0x32717e,.057);box(lab,s*.441,1.47,1.956,.65,.51,.046,0x6fdde0,.021)}
  box(lab,0,2.145,0,4.34,.49,3.88,orange,.19);
  const pcb=group(lab,0,2.71,-.02);pcb.rotation.x=.18;
  box(pcb,0,0,0,2.95,.22,2.98,0x125f57,.096);
  for(const s of [-1,1])for(let i=0;i<9;i++){
    box(pcb,s*1.33,.032,-1.23+.307*i,.16,.29,.15,brass,.027);
    box(pcb,s*.98,.174,-.74+.232*i,.33,.135,.11,0xffd26a);
  }
  box(pcb,0,.16,0,1.97,.24,2.68,navy,.066);
  box(pcb,0,.42,.26,1.75,.38,1.82,0xb7c6cb,.079);
  for(let i=0;i<7;i++)box(pcb,-.69+i*.22,.31,-.98,.081,.07,.48,0xffbd40);
  for(let i=0;i<6;i++)box(pcb,-.58+i*.22,.31,-.98+(i%2?.2:-.2),.27,.064,.069,brass);
  const chipTex=drawMap(512,512,c=>{c.fillStyle='#b7c8cc';c.fillRect(0,0,512,512);c.fillStyle='#21354a';c.textAlign='center';c.font='bold 145px monospace';c.fillText('ESP',256,230);c.font='bold 156px monospace';c.fillText('32',256,396)});
  const chipFace=mesh(pcb,new T.PlaneGeometry(1.59,1.64),new T.MeshBasicMaterial({map:chipTex}),0,.616,.26);chipFace.rotation.x=-pi/2;
  cyl(lab,-1.76,3.13,-1.38,.065,2.32,dark);ball(lab,-1.76,4.34,-1.38,.167,orange);
  for(let i=0;i<3;i++)cyl(lab,-1.76,2.74+.37*i,-1.38,.092,.192,white);
  beacon(lab,1.79,2.47,1.38,'lab');flag('lab',-7.98,4.37,-3.07);
  // A retro terminal and three worker nodes for the swarm workshop.
  const terminal=station(7.85,-3.09,-.29,0x7061bd,4.31,3.48);
  const crt=group(terminal,-.41,2,-.36);crt.rotation.x=-.21;
  box(crt,0,0,-.24,3.24,2.77,1.85,0x7668c9,.24);
  box(crt,0,0,.38,3.32,2.82,1.07,white,.25);
  box(crt,0,.12,.89,2.82,2.15,.26,0x595577,.18);
  box(crt,0,.12,1.04,2.56,1.9,.21,0x192f43,.15);
  const screen=light(0x60ffd3);
  for(const s of [-1,1])box(crt,-.5,.12+s*.194,1.16,.63,.152,.091,screen,.036).rotation.z=-s*.65;
  box(crt,.42,-.26,1.16,.68,.15,.06,screen,.025);
  for(let i=0;i<3;i++)face(crt,.84+.18*i,-1.1,.931,.065,.077,[orange,brass,teal][i]);
  for(let i=0;i<3;i++){
    box(terminal,1.66,.92+i*.71,-.19,.92,.64,2.18,0x4f438c,.118);
    box(terminal,1.66,.92+i*.71,.886,.78,.41,.13,navy,.052);
    box(terminal,1.57,.92+i*.71,.961,.36,.091,.056,light([0xffb22d,0xd095ff,0x61fff3][i]));
  }
  beacon(terminal,1.7,2.76,-.15,'swarm');
  for(let j=0;j<3;j++)for(let i=0;i<10;i++)box(terminal,-1.76+.278*i,.61+(2-j)*.083,1.15+j*.26,.234,.183,.21,i===9?orange:(j%2?0xa7a1e9:white),.036);
  flag('swarm',7.73,4.19,-3.13);
  const stereo=station(-7.68,5.64,.41,0x2798aa,4.21,2.55);
  const radio=group(stereo,0,1.58,-.11);radio.rotation.x=-.25;
  box(radio,0,0,0,4.31,2.15,1.69,0x107a83,.23);
  box(radio,0,.04,.59,4.14,2.01,.64,0x47bfbc,.17);
  for(const s of [-1,1]){
    box(radio,s*1.22,1.28,0,.18,.73,.23,navy,.053);
    for(const [r,z,c] of [[.833,.925,cream],[.744,1.003,dark],[.565,1.07,steel],[.467,1.09,dark],[.245,1.148,0xfed560]])face(radio,1.19*s,0,z,r,.11,c);
  }
  box(radio,0,1.6,0,2.6,.21,.31,navy,.077);
  box(radio,0,.08,.92,.72,1.38,.15,navy,.058);
  for(let i=0;i<4;i++)box(radio,-.232+.154*i,.12,1.005,.114,.16+.49*rand(),.064,light([0xe8ff60,0xfc9c43,0x51fdaa,0xfbfb4e][i]));
  for(let i=0;i<5;i++)box(radio,-.68+i*.34,1.107,.46,.26,.141,.35,i===0?orange:cream,.04);
  line(stereo,-1.8,2.49,-.51,-2.31,3.71,-.51,.045,steel);ball(stereo,-2.31,3.71,-.51,.103,orange);
  flag('sound',-7.68,3.84,5.66);
  // Mail pickup with a physical envelope and hinged flag.
  const mail=station(7.66,5.69,-.38,0xc4773a,3.52,2.3);
  box(mail,0,1.14,0,.48,1.67,.5,0x92482d,.055);
  box(mail,0,1.48,0,3.31,.25,1.97,0xffb568,.08);
  box(mail,0,2.27,0,2.83,1.46,1.78,0xe34e38,.25);
  box(mail,0,2.31,.81,2.62,1.31,.36,0xff6341,.13);
  box(mail,0,2.66,1,1.72,.19,.084,dark,.027);
  box(mail,0,2.07,1,.98,.583,.09,white,.04);
  for(const s of [-1,1])line(mail,0,2.009,1.05,s*.47,2.314,1.05,.023,0xb77949);
  box(mail,1.41,2.85,.04,.143,1.93,.16,brass,.04);box(mail,1.73,3.7,.04,.72,.37,.16,orange,.044);
  flag('mail',7.64,4.14,5.71);
  // Outlying islands: radio mast, wind turbine and solar collector.
  for(const s of [-1,1]){
    const x=s*21;
    const g=station(x,-1.42,-s*.25,s===1?0x3879cb:teal,3.5,2.56);
    box(g,0,1.16,0,3.34,1.48,2.4,white,.12);box(g,0,1.9,0,3.75,.35,2.8,s===1?0x4377da:teal,.09);
    for(let i=0;i<3;i++)box(g,-.94+i*.94,1.26,1.24,.76,.67,.12,0x27506c,.052);
    if(s<0){
      for(let i=0;i<4;i++){const y=2.1+.83*i;cyl(g,0,y,0,.71-i*.128,.85,i%2?white:orange,6,.76)}
      beacon(g,0,5.21,0,'work');
      for(const d of [-1,1]){line(g,0,4,0,d*1.22,4,0,.084,dark);box(g,d*1.22,4.08,0,.36,1.37,.55,cream,.088)}
    }else{
      cyl(g,0,3.12,0,.25,3,white,16,.7);const blades=group(scene,x,4.6,-.91);rotors.push(blades);face(blades,0,0,0,.33,.6,orange);
      for(let i=0;i<3;i++){const b=group(blades);b.rotation.z=i*tau/3;box(b,0,1,0,.33,2,.14,white,.067);box(b,0,1.97,0,.35,.34,.15,orange,.052)}
    }
    flag(s<0?'work':'tools',x,7.25,-1.42);
    for(let k=0;k<2;k++){
      const panel=group(fixed,x+s*(2.86+k*1.08),.74,1.91);panel.rotation.x=.41;
      box(panel,0,0,0,1,.19,2.28,white);
      for(let i=0;i<5;i++)box(panel,0,.12,-.87+.44*i,.91,.051,.366,0x40539f);
    }
  }
  flag('about',0,2.35,-4.33);
  // Merge the static colored structures by material type. There are thousands
  // of parts but the terrain, water and architecture take only a few draws.
  function bake(root){
    root.updateWorldMatrix(true,true);
    const chunks=new Map(),inverse=root.matrixWorld.clone().invert();
    root.traverse(obj=>{
      if(!obj.isMesh||(!obj.material.isMeshLambertMaterial&&obj.material!==shadowMat))return;
      const k=obj.material===shadowMat?'shadow':obj.castShadow?'solid':'floor';
      if(!chunks.has(k))chunks.set(k,[]);chunks.get(k).push(obj);
    });
    for(const [kind,items] of chunks){
      const total=items.reduce((sum,item)=>sum+item.geometry.attributes.position.count,0);
      const pos=new Float32Array(3*total),nrm=new Float32Array(3*total),col=new Float32Array(3*total),uv=new Float32Array(2*total),indices=[];
      const v=new T.Vector3(),mat=new T.Matrix4(),normal=new T.Matrix3();let off=0;
      for(const obj of items){
        const {attributes:a,index}=obj.geometry;
        mat.multiplyMatrices(inverse,obj.matrixWorld);normal.getNormalMatrix(mat);
        for(let i=0;i<a.position.count;i++){
          const p=i+off;
          v.fromBufferAttribute(a.position,i).applyMatrix4(mat).toArray(pos,p*3);
          v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).toArray(nrm,p*3);
          obj.material.color.toArray(col,p*3);
          if(kind==='shadow'){uv[p*2]=a.uv.getX(i);uv[p*2+1]=a.uv.getY(i)}
        }
        if(index){for(let i=0;i<index.count;i++)indices.push(off+index.getX(i))}
        else for(let i=0;i<a.position.count;i++)indices.push(off+i);
        off+=a.position.count;obj.removeFromParent();
      }
      const geo=new T.BufferGeometry();
      for(const [key,data,dim] of [['position',pos,3],['normal',nrm,3],['color',col,3],['uv',uv,2]])geo.setAttribute(key,new T.BufferAttribute(data,dim));
      geo.setIndex(indices);
      const merged=mesh(root,geo,kind==='shadow'?shadowMat:new T.MeshLambertMaterial({vertexColors:true}));
      merged.castShadow=kind==='solid';merged.receiveShadow=kind==='solid';
    }
  }
  bake(fixed);bake(waves);renderer.shadowMap.needsUpdate=true;
  function makeBot(g,color){
    // Chunky little test probe with a sprung antenna, articulated arms and feet.
    box(g,0,.77,0,.96,.82,.75,color,.16);
    box(g,0,.76,.356,.72,.56,.15,white,.071);
    box(g,0,.81,.449,.42,.187,.05,navy,.023);
    for(let j=-1;j<=1;j++)box(g,j*.116,.81,.487,.079,.106,.026,light(mint));
    const head=group(g,0,1.49,0);head.rotation.x=-.16;
    box(head,0,0,0,1.58,1.08,1.06,color,.222);
    box(head,0,0,.437,1.45,.956,.366,cream,.166);
    box(head,0,.019,.564,1.319,.816,.288,0x112334,.143);
    cyl(head,.46,.69,-.14,.043,.49,navy);ball(head,.46,.95,-.14,.128,orange);
    const eyes=[],arms=[],feet=[];
    for(const s of [-1,1]){
      eyes.push(box(head,s*.26,.043,.719,.119,.28,.059,light(0x68fff4),.029));
      box(head,s*.79,.018,0,.21,.59,.56,navy,.098);
      box(head,s*.89,.016,0,.121,.43,.4,color,.055);
      const arm=group(g,s*.575,.91,0);arm.rotation.z=s*.24;
      box(arm,0,-.1,0,.29,.41,.51,color,.084);box(arm,0,-.35,0,.31,.29,.415,navy,.075);arms.push(arm);
      const foot=group(g,s*.264,.208,0);
      box(foot,0,.057,0,.411,.39,.457,dark,.078);box(foot,0,-.035,.098,.46,.318,.712,navy,.088);
      box(foot,0,.047,.249,.427,.19,.377,color,.073);feet.push(foot);
    }
    return {head,arms,feet,eyes};
  }
  const bot=group(scene),body=group(bot),parts=makeBot(body,0xff9318);
  const blob=shadow(scene,0,0,2.36,1.57,.2);
  const pointer=group(scene);
  const tri=new T.Shape();tri.moveTo(-.25,.11);tri.lineTo(.25,.11);tri.lineTo(0,-.21);tri.closePath();
  const arrow=mesh(pointer,new T.ExtrudeGeometry(tri,{depth:.08,bevelSegments:1,bevelThickness:.038,bevelSize:.038}),light(white),0,0,0);
  arrow.rotation.x=-.48;
  const fleet=[];
  for(let i=0;i<3;i++){
    const d=group(scene);
    box(d,0,0,0,.59,.46,.44,[0xd494ff,0x2ae4c7,0xff9d11][i],.106);
    box(d,0,0,.2,.47,.301,.115,navy,.055);
    for(const s of [-1,1]){ball(d,s*.111,.025,.252,.052,light(mint));box(d,s*.404,.1,0,.36,.066,.24,cream,.023)}
    fleet.push(d);
  }
  const boltShape=new T.Shape();
  for(const [i,[x,y]] of [[.045,.61],[-.417,-.05],[-.063,-.05],[-.18,-.58],[.426,.132],[.102,.132],[.27,.61]].entries()){
    if(i===0)boltShape.moveTo(x,y);else boltShape.lineTo(x,y);
  }
  boltShape.closePath();
  const energy=cells.map(([x,z])=>{
    const g=group(scene,x,1,z);
    const gold=new T.ExtrudeGeometry(boltShape,{depth:.13,bevelSize:.054,bevelThickness:.04,bevelSegments:1});
    const token=mesh(g,gold,[light(0xffec45),new T.MeshLambertMaterial({color:0xef8005})],0,0,0);
    token.rotation.x=-.4;
    const base=shadow(scene,x,z,1.3,.88,.081);
    return {g,base};
  });
  const goal=mesh(scene,new T.RingGeometry(.32,.383,30),light(white),0,.19,0);
  goal.rotation.x=-pi/2;
  const dust=[];
  for(let i=0;i<34;i++)dust.push({obj:box(scene,0,0,0,.119,.139,.12,pick([brass,white,mint,orange])),life:0});
  function burst(x,z){
    dust.forEach(d=>{d.life=.45+rand()*.55;d.vx=rand()*6-3;d.vy=rand()*6+1;d.vz=rand()*6-3;d.obj.position.set(x,.92,z)});
  }
  const bars=[];
  for(let i=0;i<7;i++){
    const bar=box(scene,0,0,0,.2,1,.15,light(i%2?0x9affec:0xffeb6a),.048);
    bars.push(bar);
  }
  const display=group(scene,-7.32,1.29,-1.05,.25);
  box(display,0,0,0,1.52,.68,.128,navy,.039);
  const glyph=['011101110','010101010','011101110','010101000','010101000'];
  for(let r=0;r<5;r++)for(let i=0;i<9;i++)if(glyph[r][i]==='1'){
    box(display,(i-4)*.13,(2-r)*.108,.08,.083,.075,.055,screen);
  }
  const crown=group(parts.head,0,.571,.04);
  box(crown,0,.095,0,.86,.22,.67,0xffcc20,.036);
  for(let i=-1;i<2;i++){
    const peak=box(crown,.278*i,.269,.21,.209,.269,.207,brass,.043);
    peak.rotation.z=pi/4;
    ball(crown,.278*i,.436,.21,.07,light(0xfffa83));
  }
  // The directional light map is static. Only fixed props can cast into it;
  // the moving player's contact shadow follows its position every frame.
  for(const g of [bot,pointer,goal,display,...rotors,...bars,...fleet,...energy.map(e=>e.g),...dust.map(d=>d.obj)]){
    g.traverse(o=>{o.castShadow=false});
  }
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0);
  const project=p=>p.clone().project(camera);
  function pickPoint(clientX,clientY){
    const ndc={x:clientX/innerWidth*2-1,y:1-clientY/innerHeight*2};
    ray.setFromCamera(ndc,camera);
    const groundPoint=ray.ray.intersectPlane(ground,new T.Vector3());
    return {x:groundPoint.x,z:groundPoint.z};
  }
  let width,depth,camX=0,camZ=0,ratio,slowFrames=0,travelResolution=false,still=0;
  // Only drop pixel density when frame times are high during movement.
  // Stop at full resolution even on software-rendered WebGL.
  function adaptResolution(moving,dt){
    if(dt>.047)slowFrames=Math.min(9,slowFrames+1);
    else if(dt>0&&dt<.027)slowFrames=Math.max(0,slowFrames-1);
    still=moving?0:still+dt;
    const reduce=travelResolution?still<.25:moving&&slowFrames>=3&&ratio*innerWidth>900;
    if(reduce===travelResolution)return;
    travelResolution=reduce;
    renderer.setPixelRatio(reduce?Math.max(.56,780/innerWidth):ratio);
  }
  function resize(){
    const aspect=innerWidth/innerHeight;
    width=Math.min(38,Math.max(14.75,aspect*15.9,Math.min(27,aspect*22)));
    depth=width/aspect;
    document.documentElement.style.setProperty('--sign',(innerWidth*7.6/width)+'px');
    ratio=Math.min(devicePixelRatio,1.65,2000/innerWidth);travelResolution=false;
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth,innerHeight,false);
    Object.assign(camera,{left:-width/2,right:width/2,top:depth/2,bottom:-depth/2});camera.updateProjectionMatrix();
  }
  resize();
  let walk=0,rotation=0;
  function draw(player,t,dt,target,snap){
    const {x,z,h,moving}=player,low=quiet.matches;
    const time=low?0:t;
    adaptResolution(moving||h>0,dt);
    const online=progress.on.includes('sound');
    for(const [i,bar] of bars.entries()){
      bar.visible=online;
      if(online){
        bar.scale.y=.53+Math.sin(time*6+1.4*i)*.39;
        bar.position.set(-8.55+i*.272,3.47+bar.scale.y/2,6.07-i*.114);
      }
    }
    display.visible=progress.on.includes('lab');
    crown.visible=progress.on.length===3;
    const follow=snap||low?1:1-Math.exp(-5.6*dt);
    camX+=(x*Math.min(1,Math.max(0,Math.abs(x)-.75)*.16)-camX)*follow;
    const desiredZ=player.z-.89;
    camZ+=(desiredZ*.9-camZ)*follow;
    camera.position.set(camX,innerHeight>innerWidth?36:29,camZ+33.6);camera.lookAt(camX,0,camZ);camera.updateMatrixWorld();
    if(moving)walk+=dt*13;
    const facing=moving?player.angle:0;
    rotation+=Math.atan2(Math.sin(facing-rotation),Math.cos(facing-rotation))*Math.min(1,dt*(moving?16:6));
    const bob=low?0:moving?Math.abs(Math.sin(walk))*.087:Math.sin(time*2.85)*.037;
    const floor=Math.hypot(x,z-1)<2.26?.165:.065;
    bot.position.set(x,floor+h,z);bot.rotation.y=rotation;body.position.y=bob;
    blob.position.set(x,floor+.036,z);blob.scale.set(2.46-h*.45,1.56-h*.31,1);
    pointer.position.set(x,floor+2.97+h+Math.sin(time*3)*.073,z);
    pointer.visible=!moving&&!h&&!player.started;
    parts.feet.forEach((foot,i)=>{
      const step=moving&&!low?Math.sin(walk+i*pi):0;foot.position.y=.21+Math.max(0,step)*.221;foot.position.z=step*.21;
      parts.arms[i].rotation.x=step*.84+h*.33;
      parts.eyes[i].scale.y=time%4.13>4.016?.09:1;
    });
    parts.head.rotation.y=low||moving?0:.13*Math.sin(time*1.47);
    goal.visible=!!target&&!target.site;
    if(goal.visible)goal.position.set(target.x,.208,target.z);
    energy.forEach(({g,base},i)=>{
      g.visible=base.visible=!progress.cells.includes(i);
      g.position.y=1.06+Math.sin(time*2.85+i)*.139;g.rotation.y=Math.sin(time*2.16+i)*.51;
    });
    for(const [key,mat] of leds)mat.color.setHex(progress.on.includes(key)?0x3afff6:0xffb533);
    rotors.forEach(r=>r.rotation.z=-time*.92);
    waves.position.x=Math.sin(time*.73)*.31;
    for(const d of dust){
      d.life-=dt;d.obj.visible=!low&&d.life>0;
      if(d.obj.visible){d.obj.position.x+=dt*d.vx;d.obj.position.z+=dt*d.vz;d.obj.position.y+=dt*d.vy;d.vy-=dt*12;d.obj.rotation.z+=dt*7;d.obj.scale.setScalar(Math.min(1,d.life*3))}
    }
    for(const [i,d] of fleet.entries()){
      d.visible=(i===0&&progress.on.includes('swarm'))||progress.cells.length===cells.length;
      const a=time*1.76+i*tau/3;
      d.position.set(x+Math.sin(a)*1.6,1.35+.19*Math.cos(a*1.8)+h,z+Math.cos(a)*1.07);d.rotation.y=rotation*.36;
    }
    for(const {key,point} of labels){
      const q=project(point),el=sites[key].button;
      const narrow=innerWidth<620&&innerHeight>innerWidth;
      const edge=key==='about'?0:Math.min(86,innerWidth*.192);
      const left=Math.min(innerWidth-edge,Math.max(edge,(q.x+1)*innerWidth*.5));
      const lower=narrow&&(key==='mail'||key==='sound');
      const upper=narrow&&(key==='lab'||key==='swarm');
      el.classList.toggle('below',lower);
      let top=(1-q.y)*innerHeight*.5+(lower?innerWidth*.428+49:upper?-22:0);
      if(key!=='about' && (left<228||left>innerWidth-132) && top>0 && top<116)top=innerHeight<545?86:116;
      el.style.transform='translate(-50%,-100%) translate('+Math.round(left)+'px,'+Math.round(top)+'px)';
      el.hidden=Math.abs(q.x)>(narrow&&key!=='about'?1.22:1.025)||Math.abs(q.y)>1||top<33||top>innerHeight-12;
    }
    renderer.render(scene,camera);
  }
  return {draw,resize,pickPoint,burst};
}
