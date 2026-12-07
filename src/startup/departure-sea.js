// Shared with the full simulation so the first light on the sails agrees with
// the sea it hands over to. Seeded voyages remain reproducible.
const departurePassages = [
  {hour:6.35,weather:'晨间薄雾'}, {hour:13.4,weather:'微风'},
  {hour:17.65,weather:'晴朗'}, {hour:21.2,weather:'小雨'}
];
const departurePassage = (() => {
  const seed=bootQuery.get('seed');
  const index=seed!==null && /^\d{1,10}$/.test(seed) && Number(seed)<=0xffffffff ?
    Number(seed)%departurePassages.length : Math.floor(Math.random()*departurePassages.length);
  return departurePassages[index];
})();

(() => {
  const canvas=document.getElementById('departure-sea');
  if (!canvas || bootRoot.hasAttribute('data-direct-voyage')) return;
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:true,stencil:false,powerPreference:'low-power'});
  if (!gl) return; // The main renderer reports its device-specific recovery options.
  const contextLoss=gl.getExtension('WEBGL_lose_context');
  const programs=[], buffers=[];
  let observer, frameId=0, disposed=false, previous=-Infinity, elapsed=0;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function dispose(fade=false) {
    if (disposed) return;
    disposed=true;
    cancelAnimationFrame(frameId);
    observer?.disconnect();
    document.removeEventListener('visibilitychange',restart);
    window.removeEventListener('resize',restart);
    motion.removeEventListener('change',restart);
    function release() {
      for (const p of programs) gl.deleteProgram(p);
      for (const b of buffers) gl.deleteBuffer(b);
      contextLoss?.loseContext();
      canvas.width=canvas.height=1;
      canvas.hidden=true;
    }
    if (fade && !motion.matches) setTimeout(release,480);
    else release();
  }
  function program(vertex,fragment) {
    const p=gl.createProgram();
    programs.push(p);
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader); gl.attachShader(p,shader); gl.deleteShader(shader);
    }
    gl.bindAttribLocation(p,0,'point');
    gl.bindAttribLocation(p,1,'normal');
    gl.bindAttribLocation(p,2,'pigment');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return {p,...Object.fromEntries(['eye','right','up','forward','lens','shift','t','mode'].map(k=>[k,gl.getUniformLocation(p,k)]))};
  }
  function buffer(type,bytes) {
    const b=gl.createBuffer(); buffers.push(b); gl.bindBuffer(type,b);
    gl.bufferData(type,bytes,gl.STATIC_DRAW);
    return b;
  }
  const uniforms=`uniform vec3 eye,right,up,forward; uniform vec2 lens,shift; uniform float t,mode;
    float night(){return step(2.5,mode);}
    vec3 sun(){return normalize(vec3(-.77,mode<.5?.10:mode<1.5?.68:mode<2.5?.075:.37,.61));}
    vec3 haze(){return mode<.5?vec3(.89,.76,.64):mode<1.5?vec3(.76,.85,.88):mode<2.5?vec3(.95,.68,.49):vec3(.29,.35,.40);}
    vec3 zenith(){return mode<.5?vec3(.32,.51,.63):mode<1.5?vec3(.18,.44,.64):mode<2.5?vec3(.33,.43,.56):vec3(.075,.115,.18);}
  `;
  const vertexSea='attribute vec2 point; varying vec2 screen; void main(){screen=point;gl_Position=vec4(point,0.,1.);}';
  const fragmentSea=`precision highp float; varying vec2 screen;
    `+uniforms+`
    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
    float cloud(vec2 p){return .57*noise(p)+.27*noise(2.13*p+4.)+.12*noise(4.2*p+11.)+.04*noise(8.7*p);}
    vec3 sky(vec3 ray,bool clouds){
      float y=max(.0,ray.y),s=clamp(dot(ray,sun()),0.,1.);
      vec3 color=mix(haze(),zenith(),smoothstep(0.,.85,sqrt(y)));
      if(clouds){
        vec2 p=ray.xz/(y+.18)*1.65+vec2(t*.012,1.);
        float d=cloud(p)+.024*(noise(20.*p)-.5)+.011*(noise(39.*p)-.5), cover=mode>2.5?.35:mode<.5?.54:.49;
        vec3 lit=mix(vec3(.9,.87,.80),vec3(.36,.44,.49),night());
        vec3 shade=mix(vec3(.53,.60,.64),vec3(.19,.245,.30),night());
        color=mix(color,mix(lit,shade,smoothstep(cover,.80,d)), smoothstep(cover-.055,cover+.105,d)*smoothstep(0.,.075,y)*.76);
      }
      vec3 glow=mix(vec3(1.,.79,.53),vec3(.69,.76,.81),night());
      color+=glow*(.13*pow(s,19.)+.17*pow(s,140.))*(1.-night()*.9);
      return mix(color,glow,smoothstep(.99966,.99993,s)*(1.-night())*.84);
    }
    float ridge(float a,float seed){
      return -.006+.031*noise(vec2(a*6.,seed))+.037*noise(vec2(a*17.,seed+1.))+.008*noise(vec2(a*55.,seed+2.));
    }
    // Gravity-wave dispersion follows Waves.init's omega = sqrt(g*k).
    void band(vec2 p,float k,vec2 d,float a,float phase,inout float height,inout vec2 slope){
      float h=dot(p,d)*k-t*sqrt(9.81*k)+phase;
      height+=sin(h)*a; slope+=d*(cos(h)*k*a);
    }
    void waves(vec2 p,float footprint,out float h,out vec2 slope){
      h=0.;slope=vec2(0);
      float amp=mode<.5?.76:mode<1.5?.53:mode<2.5?.93:1.16;
      band(p,.12,vec2(.48,.877),.29*amp,.4,h,slope);
      band(p,.255,vec2(-.22,.976),.19*amp,1.34,h,slope);
      band(p,.51,vec2(.72,.69),.11*amp,2.4,h,slope);
      band(p,1.26,vec2(-.20,.98),.067*amp*(1.-smoothstep(.35,1.8,footprint)),.5,h,slope);
      band(p,2.87,vec2(.44,.90),.036*amp*(1.-smoothstep(.15,.8,footprint)),1.2,h,slope);
      band(p,6.52,vec2(-.56,.83),.017*amp*(1.-smoothstep(.06,.4,footprint)),3.3,h,slope);
    }
    void main(){
      vec3 ray=normalize(forward+(screen.x-shift.x)*lens.x*right+(screen.y-shift.y)*lens.y*up);
      float angle=atan(ray.x,ray.z);
      vec3 col=sky(ray,true);
      for(int i=0;i<2;i++){
        float f=float(i);float coast=ridge(angle+f*.2,9.+f*5.)*(1.-f*.34);
        vec3 coastColor=mix(haze(),zenith()*.66,.22+f*.18);
        col=mix(col,coastColor,(1.-smoothstep(coast-.001,coast+.001,ray.y))*smoothstep(-.015,0.,ray.y));
      }
      if(ray.y<0.) {
        float dist=min(1400.,-eye.y/min(-.002,ray.y)), h=0.;
        vec2 slope,travel=vec2(0.,t*1.8);
        waves(eye.xz+ray.xz*dist+travel,dist*.0016,h,slope);
        dist=min(1500.,(h-eye.y)/min(-.002,ray.y));
        vec2 boat=eye.xz+ray.xz*dist, world=boat+travel;
        waves(world,dist*.0016,h,slope);
        float detail=(1.-smoothstep(18.,140.,dist))*.045;
        vec2 ripple=world*2.4+vec2(t*.09,-t*.23);
        slope+=detail*vec2(noise(ripple+vec2(.35,0))-noise(ripple-vec2(.35,0)),noise(ripple+vec2(0,.35))-noise(ripple-vec2(0,.35)));
        float aft=max(0.,-boat.y), edge=abs(abs(boat.x)-(.85+aft*.19));
        float wake=exp(-edge*edge*1.35)*smoothstep(0.,2.,aft)*(1.-smoothstep(2.,29.,aft));
        slope.x+=.095*sign(boat.x)*wake*sin(edge*4.0+aft*1.2);
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y)), ref=reflect(ray,n);
        vec3 deep=mix(vec3(.085,.245,.28),vec3(.065,.13,.185),night());
        float fres=.14+.80*pow(1.-clamp(dot(n,-ray),0.,1.),4.4);
        vec3 water=mix(deep,haze()*.86,fres*.30);
        water=mix(water,sky(ref,false),fres);
        float gleam=pow(max(0.,dot(ref,sun())),100.);
        water+=vec3(.40,.34,.27)*gleam*(1.-night()*.85);
        float trailing=smoothstep(1.9,3.8,aft)*(1.-smoothstep(6.,28.,aft));
        float churn=trailing*exp(-boat.x*boat.x/(.68+.052*aft));
        float contact=exp(-pow((abs(boat.x)-.96)*3.4,2.))*(1.-smoothstep(1.4,3.3,abs(boat.y)));
        float spray=.62*noise(world*2.1)+.38*noise(world*8.6);
        float foam=smoothstep(.21,.70,spray)*min(1.,.72*wake+.83*churn+.65*contact);
        water=mix(water,mix(haze(),vec3(.79,.89,.87),.72)*(1.-night()*.45),foam);
        // Darken the open-water reflection directly below the gaff and hull.
        float shade=exp(-boat.x*boat.x*.65)*exp(-abs(boat.y+1.2)*.35);
        water*=1.-shade*.40;
        col=mix(haze()*.81,water,smoothstep(.001,.035,-ray.y));
      }
      if(mode>2.5){
        vec2 rain=vec2(screen.x*170.+screen.y*25.,screen.y*13.+t*7.);
        float stroke=pow(max(0.,1.-abs(fract(rain.x)-.5)*2.),12.)*step(.979,hash(floor(rain)))*sin(fract(rain.y)*3.14159);
        col+=.08*stroke;
      }
      gl_FragColor=vec4(col,1.);
    }`;
  const vertexBoat=`attribute vec3 point,normal,pigment; varying vec3 color,local; varying float cloth;
    `+uniforms+`
    void main() {
      vec3 p=point/1024.; local=p;
      float heave=.28*sin((t*1.8*.877)*.12-t*sqrt(9.81*.12)+.4)
        +.18*sin(t*1.8*.976*.255-t*sqrt(9.81*.255)+1.34);
      float roll=.06*sin(t*.89)+.023*sin(t*1.63)-.07, pitch=.041*cos(t*.94);
      p.x-=p.y*roll; p.z+=p.y*pitch; p.y+=local.x*roll-local.z*pitch+heave;
      vec3 v=p-eye;float z=dot(v,forward);
      gl_Position=vec4(dot(v,right)/lens.x+shift.x*z,dot(v,up)/lens.y+shift.y*z,z-.25,z);
      cloth=step(.34,pigment.r)*step(1.9,local.y);
      vec3 n=normalize(normal+cloth*vec3(.12*sin(local.z*1.3),.18*cos(local.y*.86),.52*sin(local.z*1.47)));
      float light=.54+.25*max(n.y,0.)+.45*(cloth>.5?abs(dot(n,sun())):max(0.,dot(n,sun())));
      vec3 tone=mix(vec3(1.03,1.,.94),vec3(.54,.68,.81),night());
      color=pow(max(vec3(.01),pigment)*light,vec3(.48))*tone;
    }`;
  const fragmentBoat=`precision mediump float; varying vec3 color,local; varying float cloth;
    void main(){
      if(local.y<-.025) discard;
      float seam=1.;
      if(cloth>.5){
        float bolts=local.z*1.75+.03*sin(local.y*1.8), strip=floor(bolts);
        float width=abs(fract(bolts)-.5), weft=fract(local.y*9.);
        seam=.99+.065*sin(strip*17.)+.042*cos(local.z*3.+local.y*.65);
        seam-=.13*(1.-smoothstep(.005,.035,width));
        vec2 patch=abs(vec2(local.z+.52+(local.y-3.21)*.1,local.y-3.21));
        seam-=.15*(1.-smoothstep(.0,.018,max(patch.x-.24,patch.y-.16)));
        seam-=.016*(1.-smoothstep(.0,.15,weft));
      }
      gl_FragColor=vec4(color*seam,1.);
    }`;
  let sea,boat,quad,hull,triangles,count;
  try {
    sea=program(vertexSea,fragmentSea); boat=program(vertexBoat,fragmentBoat);
    quad=buffer(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]));
    const packed=/* STARTER_BOAT */ null;
    const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    hull=buffer(gl.ARRAY_BUFFER,unpack(packed[0]));
    const elements=unpack(packed[1]);
    triangles=buffer(gl.ELEMENT_ARRAY_BUFFER,elements); count=elements.byteLength/2;
  } catch { dispose(); return; }
  function draw(now) {
    frameId=0;
    if (disposed || document.hidden) return;
    if(now-previous>=1000/24-1){
      if(Number.isFinite(previous)) elapsed+=Math.min((now-previous)*.001,.12);
      previous=now;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const scale=Math.min(window.devicePixelRatio||1,1100/Math.max(w,h));
      const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
      if(canvas.width!==width || canvas.height!==height){ canvas.width=width;canvas.height=height; }
      gl.viewport(0,0,width,height);
      const aspect=w/Math.max(h,1), angle=.66+.025*Math.sin(elapsed*.11);
      const distance=aspect<1?17.4:14;
      const eye=[distance*Math.sin(angle),3.62+.08*Math.sin(elapsed*.63),-distance*Math.cos(angle)];
      const pitch=-.105, sp=Math.sin(pitch),cp=Math.cos(pitch);
      const forward=[-Math.sin(angle)*cp,sp,Math.cos(angle)*cp];
      const right=[-Math.cos(angle),0,-Math.sin(angle)],up=[Math.sin(angle)*sp,cp,-Math.cos(angle)*sp];
      const mode=departurePassages.indexOf(departurePassage);
      for(const u of [sea,boat]){
        gl.useProgram(u.p);
        gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.forward,forward);gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,up);
        gl.uniform2f(u.lens,.49*aspect,.49); gl.uniform2f(u.shift,aspect<1?.05:.31,aspect<1?.22:.04);
        gl.uniform1f(u.t,elapsed);gl.uniform1f(u.mode,mode);
        gl.enableVertexAttribArray(0);
        if(u===sea){
          gl.disable(gl.DEPTH_TEST);gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);
          gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
          gl.drawArrays(gl.TRIANGLES,0,3);
        } else {
          gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
          gl.bindBuffer(gl.ARRAY_BUFFER,hull);gl.enableVertexAttribArray(1);gl.enableVertexAttribArray(2);
          gl.vertexAttribPointer(0,3,gl.SHORT,false,12,0);gl.vertexAttribPointer(1,3,gl.BYTE,true,12,6);
          gl.vertexAttribPointer(2,3,gl.UNSIGNED_BYTE,true,12,9);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
        }
      }
      if(canvas.dataset.frame!=='2') canvas.dataset.frame=canvas.dataset.frame?'2':'1';
    }
    if(!motion.matches) frameId=requestAnimationFrame(draw);
  }
  function restart() {
    cancelAnimationFrame(frameId); previous=-Infinity;
    if(!disposed && !document.hidden) draw(performance.now());
  }
  observer=new MutationObserver(()=>{
    if(bootRoot.hasAttribute('data-direct-voyage') || bootRoot.dataset.boot==='error') dispose();
    else if(bootRoot.hasAttribute('data-scene-presented')) dispose(true);
  });
  observer.observe(bootRoot,{attributes:true,attributeFilter:['data-scene-presented','data-direct-voyage','data-boot']});
  document.addEventListener('visibilitychange',restart);
  window.addEventListener('resize',restart); motion.addEventListener('change',restart);
  restart();
})();
