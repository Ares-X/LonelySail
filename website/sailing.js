(() => {
  'use strict';
  const hull = /* BAKE_HULL */ null;
  const horizons = /* BAKE_HORIZONS */ null;
  const names = ['polar', 'dusk', 'lagoon'];
  const vertex = `#version 300 es
  const vec2 points[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));
  out vec2 screen;
  void main(){ screen=points[gl_VertexID]; gl_Position=vec4(screen,0,1); }`;
  const camera = `
    uniform vec3 eye, right, up, forward;
    uniform vec2 lens, shift, course, travel;
    uniform float time;
    uniform int scene;
    vec2 toBoat(vec2 point) { return vec2(dot(point,vec2(course.y,-course.x)),dot(point,course)); }
    float swell(vec2 p) {
      return .15*sin(dot(p,vec2(.29,.11))-time*1.47)
        +.11*sin(dot(p,vec2(-.18,.23))-time*1.31)
        +.045*sin(dot(p,vec2(.48,-.37))-time*1.92);
    }
    vec2 swellSlope(vec2 p) {
      return .15*vec2(.29,.11)*cos(dot(p,vec2(.29,.11))-time*1.47)
        +.11*vec2(-.18,.23)*cos(dot(p,vec2(-.18,.23))-time*1.31)
        +.045*vec2(.48,-.37)*cos(dot(p,vec2(.48,-.37))-time*1.92);
    }
    float amplitude(){ return scene==2?.40:(scene==1?.89:1.); }
  `;
  const water = `#version 300 es
    precision highp float;
    precision highp int;
    in vec2 screen;
    out vec4 outputColor;
    uniform sampler2D horizon, ripples, mirror;
    uniform float parallax;
    ` + camera + `
    // Wide-angle renders of the game's empty sky and shore provide the
    // incoming light for every wave. Reprojection keeps the coastline level as
    // the camera rolls. The nearer shore has stronger translation parallax.
    vec2 plateUV(vec3 ray,float coast) {
      float pitch=.15, s=sin(pitch), c=cos(pitch);
      float z=max(.18,ray.y*s+ray.z*c);
      vec2 plane=vec2(ray.x/z,(ray.y*c-ray.z*s)/z);
      return clamp(.5+.5*plane/vec2(1.203,.6841)+vec2(coast,0.),.001,.999);
    }
    vec3 environment(vec3 ray,float coast) {
      float low=1.-smoothstep(.025,.30,ray.y);
      vec2 uv=plateUV(ray,coast*low);
      if(scene==0){
        float ribbon=smoothstep(.015,.17,ray.y)*(1.-smoothstep(.40,.76,ray.y));
        uv.x+=ribbon*(.0045*sin(9.*uv.y+time*.17)+.003*sin(14.*uv.x-time*.13));
      }
      vec3 sky=texture(horizon,uv).rgb;
      if(scene==0){
        float green=smoothstep(.027,.16,sky.g-max(sky.r,sky.b));
        sky*=1.+green*(.085*sin(24.*uv.x+time*.32)+.05*sin(55.*uv.x-time*.25));
      }
      return sky;
    }
    vec4 grain(vec2 world,float scale,vec2 drift){
      return texture(ripples,world*scale+drift*time);
    }
    void main(){
      vec3 ray=normalize(forward+(screen.x-shift.x)*lens.x*right+(screen.y-shift.y)*lens.y*up);
      float coast=parallax*(scene==2?1.:scene==1?.59:.30);
      vec2 uv=plateUV(ray,coast*(1.-smoothstep(.025,.30,ray.y)));
      // The plate's alpha is the original game coastline and pier depth mask.
      float land=smoothstep(.27,.985,texture(horizon,uv).a);
      vec3 background=environment(ray,coast);
      if(ray.y>=-.001 || land>.998){ outputColor=vec4(background,1); return; }
      float range=-eye.y/min(ray.y,-.001);
      vec3 hit=eye+range*ray;
      for(int i=0;i<2;i++){
        float fade=1.-smoothstep(66.,260.,range);
        range=(swell(hit.xz+travel)*amplitude()*fade-eye.y)/min(ray.y,-.001);
        hit=eye+range*ray;
      }
      vec2 world=hit.xz+travel;
      vec4 broad=grain(world,.032,vec2(-.008,.004));
      vec4 chop=grain(mat2(.84,.54,-.54,.84)*world,.092,vec2(-.022,-.006));
      vec4 cap=grain(mat2(.91,-.41,.41,.91)*world,.255,vec2(.014,-.017));
      vec2 slope=(swellSlope(world)+(broad.rg-.5)*.27+(chop.rg-.5)*.15+(cap.rg-.5)*.068)*amplitude();
      vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 reflection=reflect(ray,normal);
      reflection.y=max(.003,reflection.y);
      vec3 light=environment(reflection,coast);
      float fresnel=.08+.89*pow(1.-clamp(dot(-ray,normal),0.,1.),4.);
      vec3 deep=scene==0?vec3(.023,.069,.108):(scene==1?vec3(.108,.199,.244):vec3(.022,.42,.52));
      vec3 sea=mix(deep*(.85+.29*broad.b),light,fresnel);
      sea*=.83+.19*chop.b+.14*cap.b;
      if(scene==2){
        vec4 shoal=grain(world,.014,vec2(0));
        float sand=.5+.5*sin(dot(world,vec2(1.41,1.03))+7.*shoal.b);
        vec2 bed=world*.84+1.8*(chop.rg-.5);
        float caustic=pow(max(0.,1.-abs(sin(bed.x+.41*time)+cos(.89*bed.y-.30*time))*.92),7.);
        vec3 sandbed=mix(vec3(.40,.72,.66),vec3(.72,.88,.70),shoal.b)+.050*sand+.085*caustic;
        sea=mix(sea,sandbed,clamp(.68-.019*range+.21*shoal.b,.12,.75)*(1.-fresnel));
      }
      vec2 mirrorUV=(screen+1.)*.5;
      vec2 distortion=vec2(dot(right.xz,normal.xz)*.14,normal.z*.062);
      vec4 boatReflection=(texture(mirror,mirrorUV+distortion)
        +texture(mirror,mirrorUV+distortion*.63+vec2(.002,0))
        +texture(mirror,mirrorUV+distortion*1.31-vec2(.002,0)))/3.;
      sea=mix(sea,boatReflection.rgb,boatReflection.a*(.13+.46*fresnel));
      vec2 wake=toBoat(hit.xz);
      float beam=1.48*sqrt(max(0.,1.-pow(abs(wake.y)/4.73,2.)));
      float contact=exp(-1.9*max(0.,abs(wake.x)-beam))*exp(-1.6*max(0.,abs(wake.y)-4.55));
      sea*=1.-.31*contact;
      float aft=max(0.,-wake.y-2.7);
      float axis=wake.x-.0028*aft*aft*sin(.12*time-.068*aft);
      float side=abs(axis), streak=broad.b*.48+chop.b*.37+cap.b*.15;
      float spread=.37+.15*aft;
      float wavefront=cos(2.3*aft-7.1*side+.75*sin(aft*.67)+1.3*chop.b);
      float wing=exp(-pow((side-.78-.235*aft)/(.35+.04*aft),2.))
        *(.27+.73*smoothstep(-.63,.74,wavefront));
      float churn=exp(-pow(side/spread,2.))*exp(-aft*.085);
      vec4 bubbles=grain(mat2(.76,.65,-.65,.76)*world,.71,vec2(.007,.003));
      float flecks=smoothstep(.34,.73,streak+.16*sin(7.*side-1.6*aft));
      float foam=(wing*.71+churn*.98)*exp(-aft*.047)*flecks*smoothstep(-1.7,2.1,-wake.y);
      float bow=exp(-pow((side-1.02+.08*wake.y)/.24,2.))*exp(-pow((wake.y-1.3)/2.6,2.));
      float shoulder=exp(-pow((side-beam-.07)/.18,2.))*(1.-smoothstep(3.65,4.8,abs(wake.y)));
      foam=clamp(foam+bow*.55*flecks+shoulder*.29*streak,0.,.95)*(.25+.89*smoothstep(.24,.75,bubbles.b));
      vec3 wash=scene==0?vec3(.13,.83,.82):(scene==1?vec3(.76,.72,.68):vec3(.88,.97,.90));
      sea=mix(sea,wash,foam*(scene==0?.92:.63));
      if(scene==0){
        vec2 lamp=wake-vec2(-1.,-3.6);
        float gleam=exp(-abs(lamp.x)*1.9-abs(lamp.y)*.55)*(.20+.8*chop.b);
        sea+=vec3(.64,.27,.037)*gleam;
      }
      float blend=(1.-land)*smoothstep(.001,.018,-ray.y);
      outputColor=vec4(mix(background,sea,blend),1);
    }`;

  const boatVertex = `#version 300 es
    precision highp float;
    precision highp int;
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 albedo;
    layout(location=3) in float material;
    layout(location=4) in vec3 sailUV;
    out vec3 tint, surface, local, point, weave;
    flat out int kind;
    uniform mat3 attitude;
    uniform float heave, reflected;
    ` + camera + `
    void main(){
      local=position/2048.;
      kind=int(material+.5);
      weave=sailUV;
      if(kind==1) local.x+=.095*sin(3.14159*weave.x)*sin(1.43*local.y+time*1.7);
      vec3 p=attitude*local+vec3(0,heave,0);
      point=p;
      surface=attitude*normal;
      tint=albedo;
      if(reflected<0.) p.y=2.*heave-p.y;
      vec3 v=p-eye;float z=dot(v,forward);
      gl_Position=vec4(dot(v,right)/lens.x+shift.x*z,dot(v,up)/lens.y+shift.y*z,
        1.001*z-.201,z);
    }`;
  const boatFragment = `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 tint,surface,local,point,weave;
    flat in int kind;
    uniform vec3 lamp;
    out vec4 outputColor;
    ` + camera + `
    void main(){
      float waterline=point.y-amplitude()*swell(point.xz+travel);
      if(waterline<-.005) discard;
      vec3 N=normalize(surface);
      vec3 sun=normalize(scene==1?vec3(-.5,.34,.6):vec3(-.55,.83,-.35));
      float direct=max(0.,dot(N,sun));
      vec3 ambient=scene==0?vec3(.21,.30,.40):(scene==1?vec3(.63,.53,.58):vec3(.75,.84,.87));
      vec3 sunlit=scene==0?vec3(.23,.36,.49):(scene==1?vec3(.98,.71,.51):vec3(1.,.95,.82));
      vec3 col=tint;
      if(kind==1) {
        vec2 uv=weave.xy;
        float strip=uv.x*(4.1+.75*uv.y)-.42*uv.y+.38*mod(floor(uv.y*6.),2.);
        float seamDist=abs(fract(strip+.5)-.5);
        float seam=1.-smoothstep(.015,.045+fwidth(strip),seamDist);
        float sleeve=1.-smoothstep(.045,.085,abs(fract(uv.y*6.+.5)-.5));
        float weathering=sin(17.*uv.x+1.6*sin(10.*uv.y))*sin(19.*uv.y-8.*uv.x);
        float wrinkles=sin(26.*uv.y+3.*sin(15.*uv.x))*(1.-uv.x)*.045;
        col*=.87+.13*weave.z+.040*weathering+wrinkles-.22*seam-.21*sleeve;
        col=mix(col,vec3(.44,.34,.245),.10+.07*weathering);
        direct=.22+.64*abs(dot(N,sun));
      } else {
        float fibre=sin(56.*local.y+3.*sin(2.7*local.z))*.042+sin(64.*local.z)*.020;
        col*=1.+fibre;
      }
      vec3 lit=col*(ambient+direct*sunlit);
      float d=length(local-lamp);
      lit+=col*vec3(2.8,1.15,.17)/(1.+2.1*d*d)*(scene==0?1.:.20);
      if(kind==3)lit=vec3(1.,.64,.22);
      lit*=mix(.59,1.,smoothstep(.015,.32,waterline));
      outputColor=vec4(pow(max(lit,0.),vec3(.70)),1.);
    }`;


  function bytes(encoded) {
    const data=atob(encoded), result=new Uint8Array(data.length);
    for(let i=0;i<data.length;i++) result[i]=data.charCodeAt(i);
    return result;
  }

  function makeRipples() {
    const size=128, slopesX=new Float32Array(size*size), slopesZ=new Float32Array(size*size);
    const heights=new Float32Array(size*size);
    // A repeatable directional spectrum. Integer wave numbers tile across the
    // map, so the mip-filtered distant waves never show a texture boundary.
    let seed=23981;
    const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<54;i++) {
      const kx=1+Math.floor(random()*19), kz=Math.round((random()-.43)*kx*1.5);
      const length=Math.hypot(kx,kz), power=1.05/Math.pow(length,.68);
      const phase=random()*Math.PI*2;
      for(let z=0;z<size;z++) for(let x=0;x<size;x++) {
        const angle=(x*kx+z*kz)*Math.PI*2/size+phase, slope=Math.cos(angle)*power;
        const pixel=x+z*size;
        slopesX[pixel]+=slope*kx/length; slopesZ[pixel]+=slope*kz/length;
        heights[pixel]+=Math.sin(angle)*power;
      }
    }
    const pixels=new Uint8Array(size*size*4);
    for(let i=0;i<heights.length;i++){
      pixels[4*i]=128+122*Math.tanh(slopesX[i]*.63);
      pixels[4*i+1]=128+122*Math.tanh(slopesZ[i]*.79);
      pixels[4*i+2]=128+125*Math.tanh(heights[i]*.63);
      pixels[4*i+3]=255;
    }
    return {pixels,size};
  }

  async function create(canvas, name='polar') {
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,depth:true,stencil:false,powerPreference:'low-power'});
    if(!gl || !globalThis.DecompressionStream) throw Error('Live sea unavailable');
    const resources=[];
    const controller=new AbortController();
    function own(type,object) {
      if(!object) throw Error('Unable to allocate sailing scene');
      resources.push(()=>gl['delete'+type](object));
      return object;
    }
    let animation=0, lastFrame=0, running=false, disposed=false, resize;
    const dispose=()=>{
      if(disposed)return;
      disposed=true;running=false;cancelAnimationFrame(animation);resize?.disconnect();
      controller.abort();
      for(const release of resources.reverse()) release();
    };
    function program(vs,fs) {
      const p=own('Program',gl.createProgram());
      for(const [source,type] of [[vs,gl.VERTEX_SHADER],[fs,gl.FRAGMENT_SHADER]]){
        const shader=own('Shader',gl.createShader(type));
        gl.shaderSource(shader,source);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(p,shader);
      }
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
      const u={};
      for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
        const key=gl.getActiveUniform(p,i).name;u[key]=gl.getUniformLocation(p,key);
      }
      return {p,u};
    }
    function texture(wrap,filter) {
      const tex=own('Texture',gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      return tex;
    }

    try{
      const ship=program(boatVertex,boatFragment), sea=program(vertex,water);
      const packed=new Response(new Blob([bytes(hull.bytes)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const plateTextures=[], loading=[];
      async function loadPlate(index){
        const response=await fetch(horizons[index],{signal:controller.signal});
        if(!response.ok) throw Error('Sailing horizon unavailable');
        const picture=await createImageBitmap(await response.blob(),{imageOrientation:'flipY',premultiplyAlpha:'none'});
        try {
          if(disposed || gl.isContextLost())throw Error('Sailing scene closed');
          const tex=texture(gl.CLAMP_TO_EDGE,gl.LINEAR_MIPMAP_LINEAR);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture);gl.generateMipmap(gl.TEXTURE_2D);
          plateTextures[index]=tex;
        } finally { picture.close(); }
      }
      const data=new Uint8Array(await packed), header=new DataView(data.buffer);
      const vertexBytes=header.getUint32(0,true)*16, indexCount=header.getUint32(4,true);
      if(data.length!==8+vertexBytes+2*indexCount) throw Error('Incomplete hull');
      const hullVAO=own('VertexArray',gl.createVertexArray());
      gl.bindVertexArray(hullVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER,own('Buffer',gl.createBuffer()));
      gl.bufferData(gl.ARRAY_BUFFER,data.subarray(8,8+vertexBytes),gl.STATIC_DRAW);
      for(const [i,size,type,normalized,offset] of [[0,3,gl.SHORT,false,0],[1,3,gl.BYTE,true,6],
        [2,3,gl.UNSIGNED_BYTE,true,9],[3,1,gl.UNSIGNED_BYTE,false,12],[4,3,gl.UNSIGNED_BYTE,true,13]]){
        gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,type,normalized,16,offset);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,own('Buffer',gl.createBuffer()));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.subarray(8+vertexBytes),gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const ripples=texture(gl.REPEAT,gl.LINEAR_MIPMAP_LINEAR), waveTexture=makeRipples();
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,waveTexture.size,waveTexture.size,0,gl.RGBA,gl.UNSIGNED_BYTE,waveTexture.pixels);
      gl.generateMipmap(gl.TEXTURE_2D);
      const reflection=texture(gl.CLAMP_TO_EDGE,gl.LINEAR);
      const frame=own('Framebuffer',gl.createFramebuffer()), depth=own('Renderbuffer',gl.createRenderbuffer());
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,reflection,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      let width=0,height=0,rw=0,rh=0,elapsed=0,scene=0,request=0;
      function render() {
        if(disposed || gl.isContextLost())return;
        const bounds=canvas.getBoundingClientRect();
        if(!bounds.width || !bounds.height)throw Error('Sailing canvas has no area');
        const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1340000/(bounds.width*bounds.height)));
        const w=Math.max(1,Math.round(bounds.width*scale)),h=Math.max(1,Math.round(bounds.height*scale));
        if(width!==w || height!==h){
          canvas.width=width=w;canvas.height=height=h;
          rw=Math.max(1,Math.floor(w*.48));rh=Math.max(1,Math.floor(h*.48));
          gl.bindTexture(gl.TEXTURE_2D,reflection);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,rw,rh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
          gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,rw,rh);
        }
        const t=elapsed+5,aspect=w/h,mobile=aspect<1.02;
        const heading=.80+.11*Math.sin(.085*t)+.049*Math.sin(.27*t), direction=[Math.sin(heading),Math.cos(heading)];
        const travel=[1.65*t+1.3*Math.sin(.085*t),1.49*t+.50*Math.sin(.27*t)];
        const sway=.115*Math.sin(.075*t)+.026*Math.sin(.17*t);
        const p=scene==2?-.09:.002+.007*Math.sin(.29*t);
        const c=Math.cos(sway),s=Math.sin(sway),cp=Math.cos(p),sp=Math.sin(p);
        const right=[c,0,-s],forward=[s*cp,sp,c*cp],up=[-s*sp,cp,-c*sp];
        const distance=(mobile?24.9:24.2)+1.3*Math.sin(.084*t);
        const eye=[-distance*s,(scene==2?6.15:4.05)+.13*Math.sin(.71*t),-distance*c];
        const yLens=Math.min(mobile?.45:.409,.87/aspect);
        const shift=[mobile?.15:.39,mobile?.29:-.03];
        const travelX=travel[0],travelZ=travel[1], amp=scene==2?.40:scene==1?.89:1.;
        const a=.29*travelX+.11*travelZ-1.47*t,b=-.18*travelX+.23*travelZ-1.31*t,e=.48*travelX-.37*travelZ-1.92*t;
        const heave=amp*(.15*Math.sin(a)+.11*Math.sin(b)+.045*Math.sin(e));
        const dx=amp*(.0435*Math.cos(a)-.0198*Math.cos(b)+.0216*Math.cos(e));
        const dz=amp*(.0165*Math.cos(a)+.0253*Math.cos(b)-.01665*Math.cos(e));
        const roll=.070+dx*direction[1]-dz*direction[0]+.025*Math.sin(.86*t);
        const pitch=-(dx*direction[0]+dz*direction[1])+.022*Math.sin(.59*t);
        const cy=direction[1],sy=direction[0],cr=Math.cos(roll),sr=Math.sin(roll),ca=Math.cos(pitch),sa=Math.sin(pitch);
        const attitude=[cy*cr+sy*sa*sr,ca*sr,-sy*cr+cy*sa*sr,-cy*sr+sy*sa*cr,ca*cr,sy*sr+cy*sa*cr,sy*ca,-sa,cy*ca];
        function uniforms(pass){
          gl.useProgram(pass.p);const u=pass.u;
          gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.right,right);gl.uniform3fv(u.forward,forward);gl.uniform3fv(u.up,up);
          gl.uniform2f(u.lens,yLens*aspect,yLens);gl.uniform2fv(u.shift,shift);gl.uniform1f(u.time,t);gl.uniform1i(u.scene,scene);
          gl.uniform2fv(u.travel,travel);
        }
        function drawHull(sign){
          uniforms(ship);const u=ship.u;
          gl.uniformMatrix3fv(u.attitude,false,attitude);gl.uniform1f(u.heave,heave);
          gl.uniform3fv(u.lamp,hull.lantern);gl.uniform1f(u.reflected,sign);
          gl.bindVertexArray(hullVAO);gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);gl.bindVertexArray(null);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
        gl.viewport(0,0,rw,rh);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);drawHull(-1);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST);uniforms(sea);
        gl.uniform2fv(sea.u.course,direction);
        gl.uniform1f(sea.u.parallax,.105*Math.sin(.036*t));
        for(const [unit,key,tex] of [[0,'horizon',plateTextures[scene]],[1,'ripples',ripples],[2,'mirror',reflection]]){
          gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(sea.u[key],unit);
        }
        gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);drawHull(1);
      }
      function tick(now){
        if(!running || disposed || gl.isContextLost())return;
        if(!lastFrame || now-lastFrame>=1000/30-1.25){
          if(lastFrame)elapsed+=Math.min(.15,(now-lastFrame)/1000);
          lastFrame=now;render();
        }
        animation=requestAnimationFrame(tick);
      }
      function setRunning(value){
        if(disposed || !!value===running)return;
        cancelAnimationFrame(animation);running=!!value;lastFrame=0;
        if(running)animation=requestAnimationFrame(tick);
      }
      async function setScene(next){
        const ticket=++request,index=Math.max(0,names.indexOf(next));
        if(!plateTextures[index]) {
          loading[index] ||= loadPlate(index).finally(()=>{loading[index]=null;});
          await loading[index];
        }
        if(disposed || ticket!==request)return;
        scene=index;render();
      }
      await setScene(name);
      if(gl.isContextLost() || gl.getError()!==gl.NO_ERROR)throw Error('Sailing frame could not be presented');
      resize=new ResizeObserver(()=>{if(!running && !disposed && canvas.clientWidth && canvas.clientHeight)render();});
      resize.observe(canvas);
      return {setScene,setRunning,dispose};
    }catch(error){dispose();throw error;}
  }
  window.LonelySailBackdrop={create};
})();
