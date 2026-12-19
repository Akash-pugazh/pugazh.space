// Small, dependency-free WebGL renderer. Model coordinates are in mm, +Z above the PCB.
function hardware(canvas) {
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:true, preserveDrawingBuffer:true });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(kind, source) {
    const s = gl.createShader(kind);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
    gl.deleteShader(s);
  }
  shader(gl.VERTEX_SHADER, `
    in vec4 point, tint;
    in vec3 normal;
    in vec2 uv;
    uniform mat3 view;
    uniform int pixels[8];
    uniform vec4 frame;
    out vec3 n, pos;
    out vec4 paint;
    out vec2 tex;
    void main(){
      vec3 p = point.xyz;
      p.z += point.w * frame.z;
      pos = view * p;
      gl_Position = vec4(pos.xy * frame.xy, -pos.z / 90., 1. - pos.z / 200.);
      gl_Position.y += frame.w * gl_Position.w;
      n = view * normal;
      paint = tint;
      // Reserve -2 and -3 for the outer and inner surfaces of each LED.
      if(tint.w < -1.5){
        ivec2 cell = ivec2(point.xy / 2.82 + vec2(8.,4.));
        if((pixels[cell.y] & (1 << (15-cell.x))) != 0){
          paint = vec4(tint.rgb,-1.);
        } else {
          paint = vec4(.25,.255,.27,.09);
        }
      }
      tex = uv;
    }`);
  shader(gl.FRAGMENT_SHADER, `
    uniform sampler2D details;
    in vec3 n, pos;
    in vec4 paint;
    in vec2 tex;
    out vec4 outColor;
    void main(){
      vec3 N = normalize(n);
      vec3 eye = normalize(vec3(0,0,200)-pos);
      vec3 R = reflect(-eye, N);
      vec3 light = normalize(vec3(-.45,-.76,.57));
      float m = paint.w;
      vec3 base = paint.rgb;
      if(tex.x >= 0.) base *= texture(details,tex).rgb;
      float diff = max(0.,dot(N,light));
      float gloss = pow(max(0.,dot(R,light)),14.);
      float rim = pow(1.-abs(dot(eye,N)),3.);
      vec3 matte = base*(.56 + .51*diff + .09*N.z) + vec3(.85,.92,1.)*(.09*gloss+.055*rim);
      // Broad studio cards reflected in the shield, contacts and chamfered edges.
      float band = R.x*.74 + R.y*.28 + pos.x*.016 + pos.y*.007;
      float env = .54 - R.y*.36 + .27*smoothstep(-.25,.18,band);
      env += .34*exp(-pow(abs(band+.31)*9.,2.)) + .32*exp(-pow(abs(band-.56)*11.,2.));
      env += .58*pow(abs(R.x),9.) + .2*rim;
      float grain = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.005838))))-.5;
      vec3 metal = base*(env + grain*.084) + .13*gloss;
      outColor = vec4(m < 0. ? base : mix(matte,metal,m),1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const frame = gl.getUniformLocation(program,'frame');
  const pixels = gl.getUniformLocation(program,'pixels[0]');
  const view = gl.getUniformLocation(program,'view');
  for (const [name,size,offset] of [['point',4,0],['normal',3,4],['tint',4,7],['uv',2,11]]) {
    const a = gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a,size,gl.FLOAT,false,52,offset*4);
  }

  // Pack the silkscreen, solder mask, and laser markings into a single texture.
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 2048;
  const ctx = atlas.getContext('2d');
  function texture(x,y,w,h,width,height,draw) {
    ctx.save();
    ctx.translate(x+w/2,y+h/2);
    ctx.scale(w/width,h/height);
    ctx.beginPath();ctx.rect(-width/2,-height/2,width,height);ctx.clip();
    draw(ctx);
    ctx.restore();
    return (u,v)=>[(x+1+u*(w-2))/2048,(y+1+v*(h-2))/2048];
  }
  const ink='#e6e7dd';
  function rect(x,y,w,h,color) {
    ctx.fillStyle=color;ctx.fillRect(x-w/2,y-h/2,w,h);
  }
  function print(str,x,y,size,color=ink,bold=true) {
    ctx.font=`${bold?'bold ':''}${size}px Consolas, monospace`;
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(str,x,y);
  }
  function trace(coords,width,color) {
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;
    for(let i=0;i<coords.length;i+=2) ctx.lineTo(coords[i],coords[i+1]);
    ctx.stroke();
  }
  function ring(x,y,r,width,color) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  const steel=0xbcc1c5, solder=0xb0b1ae, brass=0xefba60, plastic=0x25262a, black=0x121316;
  let vertices=[], count=0;
  const rgb = c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
  // Rounded extrusions, with separate top and bottom UVs. The layer coefficient
  // moves each physical subassembly along its own local Z in exploded view.
  function part(x,y,z,w,h,d,color,r=0,m=0,layer=0,top=null,bottom=null,bevel=.045) {
    const b=Math.min(w/5,h/5,d/3,bevel), rad=Math.min(w/2,h/2,Math.max(b,r));
    const tint=[...rgb(color),m], points=[];
    const steps=r>.55?7:r>.15?3:1;
    for(let i=0;i<4;i++) for(let j=0;j<=steps;j++) {
      const q=(i+j/steps)*Math.PI/2;
      points.push([(i===0||i===3?1:-1)*(w/2-rad),(i<2?1:-1)*(h/2-rad),Math.cos(q),Math.sin(q)]);
    }
    function vertex(dx,dy,dz,n,uv,face) {
      vertices.push(x+dx,y+dy,z+dz,layer,...n,...(face?[1,1,1,m]:tint),...(uv||[-1,-1]));
    }
    function corner(p,dz,inset,n,face) {
      const a=p[0]+(rad-inset)*p[2], c=p[1]+(rad-inset)*p[3];
      vertex(a,c,dz,n,face&&face(a/w+.5,c/h+.5),face);
    }
    for(let i=0;i<points.length;i++) {
      const a=points[i],c=points[(i+1)%points.length];
      const dx=c[0]-a[0]+rad*(c[2]-a[2]),dy=c[1]-a[1]+rad*(c[3]-a[3]);
      const len=Math.hypot(dx,dy);
      if(len<.00001) continue;
      const nx=dy/len,ny=-dx/len;
      for(const [height,face,sign] of [[d,top,1],[0,bottom,-1]]) {
        const normal=[0,0,sign];
        vertex(0,0,height,normal,face&&face(.5,.5),face);
        corner(a,height,b,normal,face);corner(c,height,b,normal,face);
      }
      function side(lo,hi,bi,bj,nz) {
        const n=[nx,ny,nz];
        corner(a,lo,bi,n);corner(c,lo,bi,n);corner(c,hi,bj,n);
        corner(a,lo,bi,n);corner(c,hi,bj,n);corner(a,hi,bj,n);
      }
      side(b,d-b,0,0,0);
      if(b){side(0,b,b,0,-1);side(d-b,d,0,b,1)}
    }
  }

  function board() {
    const labels=[
      '3V3 EN VP VN D34 D35 D32 D33 D25 D26 D27 D14 D12 GND D13'.split(' '),
      'GND D23 D22 TX0 RX0 D21 D19 D18 D5 TX2 RX2 D4 D2 D15 VIN'.split(' ')
    ];
    const caps=[];
    for(const [x,y,num,vertical] of [[-7,3,3,0],[-8,10,3,0],[6.8,6,4,0],[5,14,4,1],[-6.7,17,3,1],[-3,16,2,0],[2,16,2,0],[8.7,13.8,2,0],[4.6,2.5,3,1],[-3,2.1,3,1]]) {
      for(let i=0;i<num;i++) caps.push([x+(vertical?i*1.1:0),y+(vertical?0:i*1.1),vertical]);
    }
    function mask(back) {
      rect(0,0,28,52,back?'#222629':'#202428');
      // Parallel copper routes, plated vias and connector designators.
      for(const s of [-1,1]) {
        for(let i=0;i<15;i++) {
          const y=(i-7)*2.54, x=s*12.3, t=s*(8-i%5*.64),v=y*.56+(back?1:-2);
          trace([x,y,t+s*1.8,y,t,y-1.8,t,v,s*3,v-Math.abs(t-s*3)],.32,'#101417');
          trace([x,y,t+s*1.8,y,t,y-1.8,t,v,s*3,v-Math.abs(t-s*3)],.19,'#343a3c');
          ring(x,y,.93,.32,'#858477');
          ring(t,v,.2,.12,'#9c967f');
          ctx.save();ctx.translate(s*10.2,y);ctx.rotate(-s*Math.PI/2);
          print(labels[s===1?1:0][i],0,0,1.02);ctx.restore();
        }
        for(const y of [-22.5,22.5]){
          ring(s*11.4,y,1.76,.44,'#e2b56b');ring(s*11.4,y,1.1,1,'#0c0e10');
          ring(s*11.4,y,.45,1,'#0c0e10');
        }
        for(let i=0;i<7;i++){
          const x=s*(1+i*.47);
          trace([x,23,x,15-i*.27,x+s*2,13-i*.27,x+s*2,8],.16,'#424749');
        }
      }
      if(back){
        ctx.scale(-1,1);rect(0,0,15,13,'#202326');
        print('ESP32',0,-2,3.8);print('DEV BOARD',0,1.1,1.9);
        print('A A K A S H   P U G A Z H',0,4.3,.93);return;
      }
      for(const [x,y,v] of caps) rect(x,y,v?1.1:2.3,v?2.3:1.1,'#0f1011');
      for(const [x,y,w,h] of [[0,-11.9,18.4,26.5],[0,8.2,6.4,6.4],[-7.2,21.9,4.9,5],[7.2,21.9,4.9,5],[0,23,9.5,8]]){
        ctx.shadowBlur=19;ctx.shadowColor='black';ctx.shadowOffsetY=10;rect(x,y,w,h,'#101114');ctx.shadowBlur=ctx.shadowOffsetY=0;
        ctx.strokeStyle='#c8c9c0';ctx.lineWidth=.11;ctx.strokeRect(x-w/2,y-h/2,w,h);
      }
      print('EN',-7.1,18.55,1.23);print('BOOT',7.1,18.55,1.23);
      print('U1',-4.55,6.5,.88);print('R3',-7,8.5,.8);print('C5',8.7,11,.8);
      print('ESP32',0,12.85,1.55);print('PWR',-5.4,11,.81);
    }
    const front=texture(0,0,900,1728,28,52,()=>mask(false));
    const back=texture(904,0,700,1320,28,52,()=>mask(true));
    part(0,0,-1.5,28,52,1.5,0x343436,1.85,.08,0,front,back,.12);
    // Two rows of header pins and solder fillets.
    for(const s of [-1,1]) for(let i=0;i<15;i++) {
      const x=s*12.3,y=(i-7)*2.54;
      part(x,y,-4.1,2.48,2.52,2.6,plastic,.39,.04,-1,null,null,.14);
      part(x,y,-10,.66,.66,11.55,brass,.04,.94,-1);
      part(x,y,-10.3,.5,.5,.32,brass,.03,.96,-1);
      part(x,y,-1.8,1.65,1.65,2.02,brass,.83,.82);
      part(x,y,.14,1.42,1.42,.59,solder,.71,.84,0,null,null,.19);
      part(x,y,.64,1,1,.33,steel,.5,.8);
    }
    // Module, antenna, edge castellations and RF can.
    const module=texture(904,1324,490,716,18,26,()=>{
      rect(0,0,18,26,'#17191d');
      trace([-7.4,-5,-7.4,-11.8,-4.9,-11.8,-4.9,-8.1,-2.3,-8.1,-2.3,-11.8,.25,-11.8,.25,-8.1,2.8,-8.1,2.8,-11.8,7.35,-11.8,7.35,-5.5],.68,'#b09861');
      trace([5.6,-11.8,5.6,-5.5],.65,'#b09861');
      for(let i=-3;i<=3;i++)for(let j=0;j<3;j++)ring(i*2,6+j*2,.5,.18,'#958565');
    });
    part(0,-12.4,.16,18,26,.9,0x333336,.25,.05,1,module);
    for(let i=-6;i<=6;i++)for(const s of [-1,1]) {
      part(s*9,-8.75+i*1.34,.06,.93,.79,.57,solder,.12,.91,1);
      part(s*8.88,-8.75+i*1.34,.59,.44,.7,.52,brass,.08,.88,1);
    }
    for(let i=-6;i<=6;i++)part(i*1.31,.55,.07,.82,.82,.81,solder,.12,.85,1);
    part(-1,-10,1.06,7,7,.92,plastic,.19,.08,1);
    part(5,-9,1.06,3,4,.89,black,.2,.1,1);
    const can=texture(0,1732,306,312,16.5,17.2,()=>{
      rect(0,0,17,18,'#c1c3c3');
      const grey='#36393a';
      // Etched RF mark and module identifiers.
      ring(-5.28,-5.38,1.68,.18,grey);
      for(let i=0;i<3;i++){
        ctx.beginPath();ctx.arc(-6.38,-4.33,.8+i*.65,-1.48,-.08);ctx.lineWidth=.32;ctx.strokeStyle=grey;ctx.stroke();
      }
      print('ESPRESSIF',1.6,-5.45,1.54,grey);
      print('ESP32-WROOM-32',0,-1.6,1.72,grey);
      print('Wi-Fi + BT + BLE',0,.24,.99,grey,false);
      print('FCC ID: 2AC7Z-ESPWROOM32',0,1.58,.75,grey,false);
      print('CE',-5.38,5.35,2.35,grey);print('FCC',-1.6,5.44,1.52,grey);
      for(let i=0;i<16;i++)for(let j=0;j<16;j++)if((i*73+j*51+i*j*17)%19<10)rect(3+i*.246,3.1+j*.246,.25,.25,grey);
      for(let i=0;i<4;i++)ring(-6+i*3.9,-7.8,.14,.08,'#848586');
    });
    part(0,-8.95,1.02,16.8,17.65,.31,0x9d9c96,.67,.84,2);
    part(0,-8.95,1.28,16.55,17.36,1.78,steel,.62,.91,2,can,null,.24);
    // USB-UART bridge and passives.
    const uart=texture(315,1732,180,180,5.4,5.4,()=>{
      rect(0,0,6,6,'#303135');print('SILABS',0,-1,.82,'#a6a7a6');print('CP2102',0,.12,.8,'#a6a7a6');print('USB-UART',0,1.22,.57,'#929395');ring(-2.1,-2.1,.19,.12,ink);
    });
    for(let i=-3;i<=3;i++)for(const s of [-1,1]){
      part(i*.66,8+2.8*s,.03,.37,.84,.31,solder,.04,.85,.65);
      part(s*2.8,8+i*.66,.03,.84,.37,.31,solder,.04,.85,.65);
    }
    part(0,8,.15,5.33,5.33,.94,plastic,.21,.04,.65,uart);
    for(const [i,[x,y,v]] of caps.entries()) {
      part(x,y,.03,v?.82:2,v?2:.82,.5,steel,.07,.93,.6);
      part(x,y,.05,v?.84:1.22,v?1.22:.84,.61,i%3?plastic:0x896749,.06,.1,.6);
    }
    for(const s of [-1,1]) {
      const x=s*7.1,y=21.95;
      part(x,y,0,4.3,4.4,1.54,plastic,.3,.08,.75);
      part(x,y,1.55,4.1,4.15,.29,steel,.34,.91,.75);
      for(const a of [-1,1])for(const b of [-1,1]){
        part(x+a*1.52,y+b*1.52,1.8,.54,.54,.2,black,.27,.25,.75);
        part(x+a*2.1,y+b*1.42,0,1.07,.81,.41,steel,.07,.91,.75);
      }
      part(x,y,1.8,2.69,2.69,1.17,0x212226,1.35,.13,.75,null,null,.18);
      part(x,y,2.97,2.12,2.12,.04,0x323337,1.06,.05,.75);
    }
    // Type-C shell, opening, tongue and contacts.
    part(0,23.4,.04,9,7.7,3.37,steel,.6,.96,.7,null,null,.28);
    part(0,27.24,.4,8.19,.27,2.61,black,.12,0,.7);
    part(0,27.4,1.53,6.37,.09,.51,0x505050,.03,.21,.7);
    for(let i=-5;i<=5;i++)part(.49*i,27.46,1.92,.22,.08,.18,brass,.02,.85,.7);
    for(const s of [-1,1]){
      part(2.52*s,24.1,3.4,.79,2.14,.032,0x505254,.35,.53,.7);
      part(2.52*s,23.74,3.43,.61,1.25,.032,steel,.21,.79,.7);
      part(4.54*s,21.05,.01,.89,1.51,.64,solder,.22,.96,.7);
    }
    for(let i=-5;i<=5;i++)part(i*.58,19.47,.03,.33,1,.24,brass,.05,.78,.7);
    for(const [x,y,c] of [[-5.35,8.95,0xff3d0a],[6.83,11.7,0xf5d988]]){
      part(x,y,.01,.99,2,.49,steel,.09,.84,.5);
      part(x,y,.45,1,1.38,.33,c,.16,-1,.5);
      if(x<0)part(x,y,.78,.57,.88,.04,0xffc191,.18,-1,.5);
    }
  }

  function matrix(mail) {
    part(0,0,-2,47,26,2,0x233338,1.2);
    part(0,0,-3,12,10,1,black,.25,.1,-1);
    for(let i=-7;i<=7;i++)for(const s of [-1,1]) part(i*.75,s*5,-2.85,.42,2,.65,solder,.07,.9,-1);
    for(const s of [-1,1]) {
      part(s*11.4,0,.1,22.64,22.64,6,plastic,.34,.08,1);
      for(let j=-3;j<=3;j++)part(s*22.3,j*2.6,-7,.75,.75,6,brass,.04,.92,-1);
    }
    for(let j=0;j<8;j++)for(let i=0;i<16;i++){
      part((i-7.5)*2.82,(j-3.5)*2.82,6,2.29,2.29,.53,0xff5216,1.15,-2,1.45,null,null,.17);
      part((i-7.5)*2.82,(j-3.5)*2.82,6.51,1.59,1.59,.09,0xff975e,.8,-3,1.45);
    }
    display(mail?'mail':'initials');
  }
  // One 16-bit word per row. The clock is a browser illustration, not a
  // connection to hardware. Only the data changes, never the LED geometry.
  function display(value){
    const rows = new Int32Array(8);
    if(value==='mail')rows.set([0,0x1ff8,0x1818,0x1668,0x1188,0x1008,0x1ff8,0]);
    else if(value==='initials')rows.set([0,0x1cf0,0x2288,0x2288,0x3ef0,0x2280,0x2280,0]);
    else {
      const digits=['755557','262227','711747','711717','555711','744717','744757','711111','755757','755717'];
      for(let row=0;row<6;row++){
        for(const [i,shift] of [13,9,4,0].entries()){
          rows[row+1] |= Number(digits[value[i]][row]) << shift;
        }
      }
      rows[2] |= 0x180;rows[5] |= 0x180;
    }
    gl.uniform1iv(pixels,rows);
  }
  function flash(){
    const label=texture(0,0,660,640,29,28,()=>{
      rect(0,0,30,29,'#292a2c');print('W25Q128',0,-2,4.2,'#babbb8');print('SPI FLASH',0,3,2.1,'#999b9d');ring(-10,10,1.25,1,'#18191b');
    });
    part(0,0,-3,29,28,8,0x252628,1,.07,1,label,null,1.3);
    part(0,0,-6,28,27,3,black,.81,.08,0);
    for(const s of [-1,1])for(let i=-1.5;i<=1.5;i++){
      part(15*s,6.7*i,-3.25,7,2.89,1.35,steel,.48,.92,-.5);
      part(18*s,6.7*i,-9,1.36,2.89,6.9,steel,.51,.92,-.5);
      part(19.8*s,6.7*i,-9,4.75,2.89,1.35,steel,.44,.92,-.5);
    }
  }
  let model;
  function load(type){
    if(type===model)return;
    model=type;
    if(type==='board')board();else if(type==='flash')flash();else matrix(type==='mail');
    count=vertices.length/13;
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    vertices=[];
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function draw(rotation,scale,spread,offset){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(view,false,rotation);
    gl.uniform4f(frame,scale*2/canvas.width,-scale*2/canvas.height,spread,offset);
    gl.drawArrays(gl.TRIANGLES,0,count);
  }
  return {load,draw,display};
}
