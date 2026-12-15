import { weatherDeck } from './wet-deck.js';
import { glazing } from './glazing.js';
import { weatherTimber } from './timber.js';
import { quayContact } from '../../../src/render/scene/port/contact.js';
import { coastalField } from './island.js';
import * as T from 'three';
import { gutterRain } from './quayside.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { V, seeded } from './kit.js';

export const weather = {
  rain: {
    name: '雨夜',
    fog: 0x405264,
    sky: 0x101f30,
    ground: 0x998e80,
    hemi: 0xabccec,
    fill: 1.36,
    key: 0xaacef7,
    sun: 1.59,
    dir: [-8, 15, -14],
    haze: 0.0185,
    night: 1,
    wet: 1,
  },
  mist: {
    name: '晨雾',
    fog: 0xc9d0cb,
    sky: 0x728fa3,
    ground: 0x967961,
    hemi: 0xfffafa,
    fill: 1.6,
    key: 0xffe8ba,
    sun: 2.1,
    dir: [13, 10, -9],
    haze: 0.014,
    night: 0.31,
    wet: 0.41,
  },
  day: {
    name: '晴日',
    fog: 0xc2dae7,
    sky: 0x5a96bf,
    ground: 0xa5967a,
    hemi: 0xc6def7,
    fill: 1.83,
    key: 0xffecd1,
    sun: 4.15,
    dir: [14, 12, 8],
    haze: 0.0034,
    night: 0.025,
    wet: 0,
  },
  dusk: {
    name: '暮色',
    fog: 0xd39a80,
    sky: 0x584e74,
    ground: 0x84594b,
    hemi: 0xe0d4ff,
    fill: 1.17,
    key: 0xffb961,
    sun: 3.4,
    dir: [-18, 7, 4],
    haze: 0.012,
    night: 0.72,
    wet: 0.27,
  },
};
const noise = `
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float turbulence(vec2 p){return .52*n2(p)+.27*n2(p*2.26)+.14*n2(p*4.6)+.07*n2(p*8.5);}
`;
const varyingPosition = `varying vec3 world;
void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`;
function makeMirror(level, w, h) {
  const plane = new Reflector(new T.PlaneGeometry(1, 1), {
    textureWidth: w,
    textureHeight: h,
    multisample: 0,
    clipBias: 0.00015,
  });
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = level;
  plane.updateMatrixWorld(true);
  return plane;
}
export function atmosphere(scene, renderer, camera) {
  const contact = quayContact();
  const skyLight = new T.HemisphereLight(),
    key = new T.DirectionalLight(),
    sunTarget = new T.Object3D();
  sunTarget.position.set(0, 2, -12);
  key.target = sunTarget;
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -30, right: 30, top: 27, bottom: -27, near: 0.2, far: 95 });
  key.shadow.mapSize.set(3072, 3072);
  key.shadow.bias = -0.00012;
  key.shadow.normalBias = 0.018;
  key.shadow.radius = 2.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const time = { value: 0 },
    wet = { value: 1 },
    night = { value: 1 },
    skyColor = { value: new T.Color() },
    fogColor = { value: new T.Color() };
  const sky = new T.Mesh(
    new T.SphereGeometry(160, 32, 16),
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      side: T.BackSide,
      uniforms: { skyColor, fogColor, time },
      vertexShader: varyingPosition,
      fragmentShader: `varying vec3 world;uniform vec3 fogColor,skyColor; uniform float time;
   ${noise}
   void main(){
    vec3 ray=normalize(world-cameraPosition);
    vec2 p=ray.xz/(abs(ray.y)+.175)*1.63+time* .006;
    float wave=turbulence(p)+.29*turbulence(p*3.15)+.14*turbulence(p*6.8);
    vec3 col=mix(fogColor,skyColor,smoothstep(0.,.61,ray.y+.32*(wave-.6))*smoothstep(-.001,.111,ray.y));
    col*=mix(1.,.29+1.52*smoothstep(.38,1.,wave),smoothstep(.012,.16,ray.y));
    gl_FragColor=vec4(col,1.);
   }`,
    }),
  );
  sky.renderOrder = -100;
  scene.add(sky, skyLight, key, sunTarget);
  scene.fog = new T.FogExp2();
  const seaMirror = makeMirror(-0.87, 720, 440),
    deckMirror = makeMirror(0, 896, 512);
  // Prefilter only the deck reflection. The sea keeps its own ripple shader.
  const reflection = deckMirror.getRenderTarget().texture;
  reflection.generateMipmaps = true;
  reflection.minFilter = T.LinearMipmapLinearFilter;
  const mirrorValues = (plane) => ({
    reflected: plane.material.uniforms.tDiffuse,
    mirrorMatrix: {
      value: new T.Matrix4().multiplyMatrices(
        plane.material.uniforms.textureMatrix.value,
        plane.matrixWorld.clone().invert(),
      ),
    },
  });
  const seaValues = mirrorValues(seaMirror),
    deckValues = mirrorValues(deckMirror);
  function reflect(m, u) {
    m.onBeforeRender(renderer, scene, camera);
    u.mirrorMatrix.value.multiplyMatrices(
      m.material.uniforms.textureMatrix.value,
      m.matrixWorld.clone().invert(),
    );
  }
  const water = new T.Mesh(
    new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: {
        ...seaValues,
        time,
        night,
        fogColor,
        district: { value: 1 },
        island: { value: 1 },
        coast: { value: coastalField() },
      },
      vertexShader: varyingPosition,
      fragmentShader: `varying vec3 world;uniform mat4 mirrorMatrix;uniform sampler2D reflected;
    uniform float time,night,district,island;uniform sampler2D coast;uniform vec3 fogColor;
    ${noise}
    void main(){
      vec2 p=world.xz; float t=time;
      float a=turbulence(p*vec2(1.65,5.9)+vec2(t*.3,-t*.87));
      float b=turbulence(p*vec2(2.9,14.)-vec2(.3,t*.72));
      vec4 q=mirrorMatrix*vec4(world,1.);
      vec2 uv=q.xy/q.w+vec2(.032*(a-.5),.156*(a+b-1.));
      vec3 sky=texture2D(reflected,uv).rgb;
      float grazing=1.-abs(normalize(world-cameraPosition).y);
      vec3 deep=mix(vec3(.011,.117,.135),vec3(.002,.0125,.021),night);
      vec3 col=mix(deep*(.45+a),sky,.12+.52*pow(grazing,3.));
      // Turquoise shoals and receding wave crests follow the same field as the rock mesh.
      float distanceToLand=(texture2D(coast,(vec2(p.x,-p.y)+vec2(26.,4.))/52.).r-.5)*10.;
      float ledge=distanceToLand+.64*(a+b-1.);
      float shallow=smoothstep(-4.65,.5,ledge)*island;
      float fringe=.5+.5*sin(5.8*ledge+t*1.8+1.55*a);
      float lace=smoothstep(.51,.83,.36*fringe+.64*b)*(1.-smoothstep(.03,1.7,abs(ledge+.39)));
      col+=shallow*(vec3(.016,.156,.106)*(.55+a)+vec3(.57,.8,.81)*lace)*(1.-.94*night);
      col*=1.-.61*smoothstep(-.51,.87,ledge)*island;
      // Approximate the under-pier shade and foam where chop meets the piles.
      float bend=-.107*sin(3.14159*clamp(p.y/6.,0.,1.))+.024*pow(max(0.,p.y-6.),2.);
      vec2 pier=abs(p-vec2(-.49+bend,6.5))-vec2(2.32,6.5);
      vec2 quay=abs(p-vec2(5.23,1.54))-vec2(3.4,1.54);
      float edge=min(max(pier.x,pier.y),max(quay.x,quay.y));
      float shade=1.-smoothstep(-.17,1.57,edge+.22*(a-.5));
      col*=1.-.59*shade*district;
      float wash=(1.-smoothstep(.02,.62,abs(edge+.22*(b-.5))))*smoothstep(.55,.8,b);
      col+=vec3(.38,.64,.73)*wash*district*(1.-.91*night);
      col+=vec3(.74,.87,1.)*smoothstep(.73,.92,b)*(.75-.57*night);
      gl_FragColor=vec4(mix(col,fogColor,smoothstep(51.-night*31.,154.-night*58.,length(cameraPosition-world))),1.);
    }`,
    }),
  );
  water.position.y = -0.87;
  scene.add(water);
  const lamps = Array.from({ length: 11 }, () => new T.PointLight(0xffb269, 0, 7.8, 2));
  // Only the large hanging lantern casts a local shadow. Ignore the
  // brass cage within its near plane so the housing cannot eclipse the wick.
  const lampShadow = lamps[0].shadow;
  lampShadow.mapSize.set(512, 512);
  lampShadow.camera.near = 0.47;
  lampShadow.camera.updateProjectionMatrix();
  lampShadow.bias = -0.001;
  lampShadow.normalBias = 0.018;
  lampShadow.radius = 2.5;
  scene.add(...lamps);
  // Project compact light sources onto wet surfaces, in the same world coordinates as the lamps.
  const pools = { value: lamps.map(() => new T.Vector4()) };
  const rain = rainLines(time, pools),
    smoke = chimneySmoke(time, night);

  scene.add(rain, smoke);
  let cape, settings;
  const lensBeam = new T.Mesh(
    new T.ConeGeometry(1.35, 13, 24, 1, true).rotateZ(Math.PI / 2).translate(6.5, 0, 0),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms: { night, time },
      vertexShader: `varying vec3 eye,n; varying float along;
      void main(){along=uv.y;n=normalMatrix*normal;
      eye=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(eye,1.);}`,
      fragmentShader: `varying vec3 eye,n;varying float along;uniform float night,time;
      void main(){
        float chord=abs(dot(normalize(n),normalize(eye)));
        float veil=.93+.07*sin(19.*along+time);
        gl_FragColor=vec4(1.,.68,.34,.176*pow(chord,3.)*veil*pow(along,2.)*night);
      }`,
    }),
  );
  scene.add(lensBeam);
  function install(next) {
    cape = next;
    if (cape.sectors.bridge.parent || cape.sectors.town.parent) contact.bake(cape.root);
    water.material.uniforms.island.value = Number(!!cape.sectors.town.parent);
    water.material.uniforms.district.value = Number(!!cape.sectors.bridge.parent);
    const m = cape.K.m;
    smoke.visible = cape.root.userData.isolate === 'all';
    const sources = cape.K.anchors
      .filter((a) => a.name === '烟道')
      .filter((_, i) => [0, 3, 6, 10].includes(i));
    sources.forEach((a, i) => {
      const pos = a.getWorldPosition(V());
      for (let j = 0; j < 14; j++)
        smoke.geometry.attributes.position.setXYZ(i * 14 + j, ...pos.toArray());
    });
    smoke.geometry.setDrawRange(0, sources.length * 14);
    smoke.geometry.attributes.position.needsUpdate = true;
    m.fire.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader =
        'varying vec2 lanternGlass;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec3 toEye=normalize(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);
        lanternGlass=vec2(abs(dot(toEye,mat3(modelMatrix)*normal)),uv.y);
      `,
        );
      s.fragmentShader =
        'varying vec2 lanternGlass;uniform float time;\n' +
        noise +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float flicker=.95+.035*sin(time*7.)+.03*sin(time*10.7);
        float flame=smoothstep(.63,1.,lanternGlass.x)*(1.-smoothstep(.02,.51,abs(lanternGlass.y-.46)));
        float soot=.68+.33*n2(lanternGlass*vec2(19.,24.));
        outgoingLight*=soot*vec3(.14,.106,.084)+vec3(1.74,2.47,4.85)*pow(flame,1.76)*flicker;
        #include <opaque_fragment>`,
        );
    };
    glazing(m.pane, noise, time, wet, night);
    m.cloth.onBeforeCompile = (s) => {
      s.uniforms.wet = wet;
      s.fragmentShader =
        'uniform float wet;\n' +
        noise +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
      vec2 p=vMapUv;
      float soil=turbulence(p*vec2(4.,3.))+.16*n2(p*vec2(57.,6.));
      float tear=smoothstep(.665,.84,soil);
      if(p.y>1.034 && tear>.69)discard;
      float crease=n2(p*vec2(51.,3.));
      float sky=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      outgoingLight*=.61+.62*crease-.42*tear;
      outgoingLight+=wet*vec3(.04,.066,.088)*(.27+.87*sky)*(.29+crease)*(1.-tear);
      #include <opaque_fragment>`,
        );
    };
    // Cloth, cord and faces pick up a narrow wet rim against the key light.
    m.plain.onBeforeCompile = (s) => {
      s.uniforms.wet = wet;
      s.fragmentShader =
        'uniform float wet;\n' +
        noise +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 wn=inverseTransformDirection(normal,viewMatrix);
        vec3 point=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
        float thread=n2((point.xy+point.z*.485)*vec2(141.,157.));
        float rim=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float edge=max(0.,dot(wn,normalize(vec3(-.38,.85,-.31))));
        float skin=smoothstep(.24,.54,vColor.r)*smoothstep(.052,.17,vColor.r-vColor.g);
        outgoingLight*=mix(.79+.38*thread,.948+.09*thread,skin);
        outgoingLight+=skin*vec3(.017,.006,.002)*(.65+.35*wn.y);
        float silver=smoothstep(.041,.105,vColor.b-vColor.r)*smoothstep(.21,.52,vColor.b);
        outgoingLight+=wet*silver*step(.35,wn.y)*vec3(.121,.175,.231)*thread*thread;
        outgoingLight+=wet*vec3(.161,.251,.296)*(.15+thread)*edge*(rim+.061);
        #include <opaque_fragment>`,
        );
    };
    weatherTimber(m.oak, noise, wet);
    m.rock.onBeforeCompile = (s) => {
      s.uniforms.wet = wet;
      s.fragmentShader =
        'uniform float wet;\n' +
        noise +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float up=inverseTransformDirection(normal,viewMatrix).y;
        float horizontal=smoothstep(.68,.98,up);
        vec2 stone=vMapUv*vec2(7.,41.);
        float sheen=.2+.8*smoothstep(.24,.87,n2(stone));
        float growth=smoothstep(.49,.72,turbulence(vMapUv*3.7)+.13*n2(vMapUv*67.));
        outgoingLight*=mix(vec3(1.),vec3(.54,.68,.275),growth*smoothstep(.18,.7,up)*(1.-smoothstep(.82,.995,up)));
        outgoingLight+=wet*horizontal*vec3(.04,.067,.092)*sheen;
        #include <opaque_fragment>`,
        );
    };
    weatherDeck(m.deck, cape.K.anchors, {
      deckValues, noise, wet, time, pools, contact: contact.texture,
    });
    const anchor = cape.K.anchors.find((a) => a.name === '塔灯');
    anchor.getWorldPosition(lensBeam.position);
  }
  function apply(id, beacon = true) {
    const s = (settings = weather[id]);
    const { m, lightPoints } = cape.K;
    skyLight.color.set(s.hemi);
    skyLight.groundColor.set(s.ground);
    skyLight.intensity = s.fill;
    key.color.set(s.key);
    key.intensity = s.sun;
    key.position.copy(sunTarget.position).add(V(...s.dir).multiplyScalar(2.19));
    scene.fog.color.set(s.fog);
    scene.fog.density = s.haze;
    skyColor.value.set(s.sky);
    fogColor.value.set(s.fog);
    wet.value = s.wet;
    night.value = s.night;
    rain.visible = id === 'rain';
    rain.material.uniforms.gutters.value =
      cape.root.userData.isolate === 'all' && cape.root.userData.route !== 'kit';
    m.oak.roughness = 1.07 - 0.053 * s.wet;
    m.deck.roughness = 0.99 - 0.1 * s.wet;
    m.deck.normalScale.setScalar(0.36 - 0.115 * s.wet);
    m.fire.color.setRGB(5.18, 2.94, 1.76).multiplyScalar(0.036 + s.night);
    m.pane.color.setRGB(1.58, 0.959, 0.591).multiplyScalar(0.05 + 0.81 * s.night);
    m.pane.color.lerp(new T.Color(0.021, 0.064, 0.12), 1 - Math.pow(s.night, 0.46));
    const towerOn = !!cape.sectors.tower.parent && beacon;
    if (cape.sectors.tower.parent) cape.sectors.tower.getObjectByName('灯塔/fire').visible = towerOn;
    lensBeam.visible = towerOn;
    lamps.forEach((l, i) => {
      const src = lightPoints[i];
      l.visible = !!src && !!cape.root.getObjectById(src.at.id);
      pools.value[i].set(0, 1, 0, 0);
      if (!l.visible) return;
      l.castShadow = i === 0 && s.wet > 0;
      src.at.getWorldPosition(l.position);
      if (src.at.name === '鱼铺窗') l.position.z += 0.69;
      else if (src.at.parent.parent.name === '石阶与上街') l.position.z += 0.29;
      else l.position.z += 0.153;
      if (src.at.parent.parent.name === '石阶与上街') l.position.y -= 0.11;
      l.intensity = src.energy * (s.night + 0.028);
      pools.value[i].set(...l.position.toArray(), l.intensity);
    });
    renderer.shadowMap.needsUpdate = true;
  }
  function updateReflection() {
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    // Render the sea first. This updates the cached shadows with the planks
    // present, before they are hidden from their own planar reflection.
    const raining = rain.visible;
    water.visible = rain.visible = false;
    reflect(seaMirror, seaValues);
    if (settings.wet > 0) {
      const deck = cape.root.children.find((o) => o.material === cape.K.m.deck);
      if (deck) {
        deck.visible = false;
        reflect(deckMirror, deckValues);
        deck.visible = true;
      }
    }
    water.visible = true;
    rain.visible = raining;
  }
  function advance(t) {
    // At miniature scale keep the same ordering of atmospheric layers
    // without looking through the full player-height column of mist.
    const clearance = T.MathUtils.smoothstep(camera.position.y, 5, 31);
    scene.fog.density = settings.haze * (1 - 0.59 * clearance);
    time.value = t;
    lensBeam.rotation.y = -0.29 + 0.51 * Math.sin(t * 0.31);
    const boat = cape.sectors.skiff;
    boat.position.y = -0.184 + 0.026 * Math.sin(1.37 * t);
    boat.rotation.z = 0.011 * Math.cos(t * 1.36);
    boat.rotation.x = 0.027 * Math.sin(t * 1.88);
    boat.updateMatrix();
    for (const update of cape.K.animated) update(t);
  }
  return { install, apply, updateReflection, advance, pools, time, wet };
}
function chimneySmoke(time, night) {
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(14 * 32 * 3), 3));
  const mat = new T.ShaderMaterial({
    uniforms: { time, night },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float time;varying float w;void main(){
    float id=float(gl_VertexID),t=fract(time*.19+id*.07142857+position.x);
    vec3 p=position+vec3(1.64*t*t+.24*t*sin(id+time),2.5*t,.059*sin(id+t*3.));
    vec4 e=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*e;
    gl_PointSize=clamp((208.+1450.*t)/max(1.,-e.z),1.,175.);
    w=.085*(1.-t)*smoothstep(0.,.09,t);}`,
    fragmentShader: `uniform float night;varying float w;void main(){
      float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(mix(vec3(.85,.81,.74),vec3(.22,.25,.31),night),w*(1.-smoothstep(0.,1.,r)));}`,
  });
  const points = new T.Points(geom, mat);
  points.frustumCulled = false;
  return points;
}
function rainLines(time, pools) {
  const rng = seeded(1304),
    p = [];
  for (let j = 0; j < 20800; j++) {
    const x = rng(-17, 17),
      y = rng(0, 15),
      z = rng(-27, 12);
    p.push(x, y, z, x, y, z);
  }
  const { vertices, seeds } = gutterRain();
  const geo = new T.BufferGeometry();
  const data = new Float32Array((p.length / 3) * 2 + seeds.length);
  data.set(seeds, (p.length / 3) * 2);
  geo.setAttribute('drip', new T.BufferAttribute(data, 2));
  geo.setAttribute('position', new T.Float32BufferAttribute(p.concat(vertices), 3));
  const mat = new T.ShaderMaterial({
    uniforms: { time, pools, gutters: { value: false } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `uniform float time;uniform bool gutters; uniform vec4 pools[${pools.value.length}];
    attribute vec2 drip;varying float strength;varying vec3 rayColour;
    vec3 rainColour(vec3 p){
      float warm=0.;
      for(int i=0;i<${pools.value.length};i++){
        vec3 delta=p-pools[i].xyz;
        warm+=pools[i].w*max(0.,1.-dot(delta,delta)*.26)/(1.+dot(delta,delta)*4.);
      }
      return vec3(.35,.5,.66)+vec3(.94,.42,.087)*min(3.,warm);
    }
   void main(){vec3 p=position;float endp=mod(float(gl_VertexID),2.);
    if(drip.y>0.){
      float t=fract(drip.x+time*drip.y);
      float q=t+(.011+.015*drip.x)*endp;
      p+=vec3(-q*q*.188,-4.18*q*q,0.);
      strength=gutters?(.105+.58*drip.x)*(1.-smoothstep(.19,.75,t))*step(0.,p.y):0.;
      rayColour=rainColour(p)*(1.+.63*smoothstep(.55,.96,drip.x));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      return;
    }
    float v=fract(sin(p.z*13.7)*654.19);float h=mod(p.y-time*(9.+4.*v),15.);
    p.y=h-1.-endp*(.105+.235*v);
    p.x+=p.y*.061+.11*sin(time*.71+.19*p.z);
    p.y+=max(0.,cameraPosition.y-7.);
    p.xz=cameraPosition.xz+mod(p.xz-cameraPosition.xz+vec2(17.,19.5),vec2(34.,39.))-vec2(17.,19.5);
    vec4 eye=modelViewMatrix*vec4(p,1.);rayColour=rainColour(p);strength=(.008+.068*v)*mix(1.32,.41,endp)*smoothstep(1.,4.,-eye.z)*(1.-smoothstep(13.8,17.,length(eye.xyz)))*(1.-.7*smoothstep(5.,25.,cameraPosition.y));
    gl_Position=projectionMatrix*eye;}`,
    fragmentShader: `varying float strength;varying vec3 rayColour;void main(){gl_FragColor=vec4(rayColour,strength);}`,
  });
  const rain = new T.LineSegments(geo, mat);
  rain.frustumCulled = false;
  return rain;
}
