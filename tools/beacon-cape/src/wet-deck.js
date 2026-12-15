import { V } from './kit.js';

const surface = `
  // Don't let a projected fibre smaller than a pixel modulate the specular lobe.
  float detailWeight(vec2 uv) {
    vec2 span=fwidth(uv);
    return 1.-smoothstep(.22,.86,max(span.x,span.y));
  }
  float fibreNoise(vec2 uv) {
    return mix(.5,n2(uv),detailWeight(uv));
  }
  // Each impact has a fixed spot on the deck and fades before its cell restarts.
  float rainRing(vec2 p, float t) {
    vec2 grid=mat2(.8,.6,-.6,.8)*p*3.6;
    vec2 cell=floor(grid);
    float id=hash(cell);
    float age=fract(t*(.78+.57*id)+hash(cell+19.));
    vec2 center=.23+.54*vec2(hash(cell+7.),hash(cell-4.));
    float d=length(fract(grid)-center);
    float band=1.-smoothstep(.004,.038,abs(d-.204*age));
    return band*detailWeight(grid*7.)*smoothstep(0.,.09,age)*(1.-age);
  }
`;

export function weatherDeck(material, anchors, { deckValues, noise, wet, time, pools, contact }) {
  const marks = anchors.filter((a) => a.name === '足下').map((a) => a.getWorldPosition(V()));
  material.customProgramCacheKey = () => 'wet-deck-' + marks.length + '-' + pools.value.length;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, deckValues, {
      wet,
      time,
      pools,
      contactMap: { value: contact },
      footprints: { value: marks.length ? marks : [V(0, 30, 0)] },
    });
    s.vertexShader =
      'attribute vec4 board; varying vec4 cutAt; varying vec3 deckAt;\n' +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n cutAt=board; deckAt=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    s.fragmentShader =
      'uniform sampler2D contactMap; uniform vec3 footprints[' +
      Math.max(1, marks.length) +
      ']; uniform vec4 pools[' +
      pools.value.length +
      ' ]; varying vec4 cutAt; varying vec3 deckAt;uniform mat4 mirrorMatrix; uniform sampler2D reflected;uniform float wet,time;\n' +
      noise +
      surface +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec4 q=mirrorMatrix*vec4(deckAt,1.);
    vec2 p=deckAt.xz;
    vec2 contactUV=(p+vec2(12.,7.))/24.;
    float occlusion=texture2D(contactMap,contactUV).r*float(all(lessThan(abs(contactUV-.5),vec2(.499))));
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    float top=smoothstep(.4,.8,N.y);
    // All weathering stays attached to the sawn piece when moved or curved.
    float l=cutAt.x, s=cutAt.y, seed=cutAt.w;
    float end=min(l,cutAt.z-l);
    float key=seed+step(cutAt.z*.5,l)*.394;
    float along=l+seed*17.;
    // Let the filtered scan carry the small-scale grain. The slower variation
    // follows the board, curving slightly where growth rings meet the edge.
    float fibre=s+.068*sin(along*3.)+.115*n2(vec2(along*1.45,seed));
    float grain=fibreNoise(vec2(along*2.6,fibre*4.2+seed*31.));
    float pores=fibreNoise(vec2(along*9.8,fibre*22.));
    float flake=smoothstep(.27,.77,.68*pores+.32*grain);
    float margin=min((1.-abs(s))*.127,end);
    float wear=1.-smoothstep(.002,.012+.033*flake,margin);
    // Integrate the narrow join over a pixel at oblique angles.
    float span=clamp(fwidth(margin),.001,.081);
    float seam=(1.-smoothstep(0.,.01+span*.58,margin))*.01/(.01+.58*span);
    float split=abs(s-.54*sin(37.*key)-.029*sin(end*26.)-.048*grain);
    float fissure=detailWeight(vec2(l,s)*7.)*(1.-smoothstep(.006,.038,split))*(1.-smoothstep(.02,.18+.47*fract(29.*key),end));
    vec2 pin=vec2(end-.086-.018*sin(key*37.+sign(s)),(abs(s)-.53-.069*sin(31.*key))*.125);
    float radius=length(pin);
    float nail=1.-smoothstep(.009,.014,radius);
    float rust=1.-smoothstep(.01,.036+.011*grain,radius);
    float metal=detailWeight(pin*53.)*(1.-smoothstep(.002,.006,abs(radius-.009)))*smoothstep(-.004,.007,pin.y);
    float weathered=wear*(.28+.62*flake);
    outgoingLight*=mix(vec3(1.),vec3(.6,.34,.24),rust);
    outgoingLight*=.89+.16*grain+.06*pores;
    outgoingLight+=top*(weathered*(outgoingLight*.75+vec3(.018,.014,.009))+.12*metal);

    // Collect water in low hollows. Keep the mask and reflection separate
    // from the fine wood pores so a fibre never becomes a row of bright dots.
    float relief=smoothstep(.044,.195,sampledDiffuseColor.r)-.5;
    float ring=rainRing(p,time)*smoothstep(.6,1.,wet);
    float stain=turbulence(mat2(.96,.28,-.28,.96)*p*vec2(1.31,2.07));
    float wash=fibreNoise(vec2(along*1.95,1.53*fibre+seed*29.));
    float run=fibreNoise(vec2(along*6.6+fibre*.73,fibre*9.1+seed*72.));
    float film=.61*stain+.22*wash+.17*grain-deckAt.y*10.5;
    float pool=smoothstep(.29,.71,film+.105*relief+.147*(run-.5));
    ring*=smoothstep(.25,.8,pool);
    vec2 slope=N.xz*(.87-.43*pool);
    vec2 uv=q.xy/max(q.w,.0001)+slope*vec2(.11,.33)
          +vec2(.009*(wash-.5),.046*(wash-.5)+.028*(stain-.5)+.016*ring+.028*(run-.5)+.012*relief);
    vec3 ref=wet>0.?textureLod(reflected,uv,2.5-1.48*pool).rgb:vec3(0.);
    vec3 eye=normalize(cameraPosition-deckAt);
    float f=pow(1.-abs(eye.y),2.);
    float r=wet*(.075+.88*f)*(.052+pool*1.07);
    float broken=.13+.98*smoothstep(.16,.85,.43*wash+.28*grain+.29*run+.37*relief)+.53*ring;
    float amber=0.;
    vec2 acrossView=vec2(eye.z,-eye.x)/max(length(eye.xz),.0001);
    // Wider lobe along the line of sight, broken up across the wood fibres.
    for(int i=0;i<${pools.value.length};i++){
      vec3 L=pools[i].xyz-deckAt;
      vec3 halfV=normalize(eye+normalize(L));
      float across=dot(halfV.xz,acrossView)+.031*(wash-.5)+.014*relief-.26*slope.x;
      float lobe=1.+422.*across*across+12.*dot(halfV.xz,halfV.xz);
      amber+=pools[i].w/(lobe*lobe*(2.+dot(L,L)));
    }
    vec3 glint=vec3(1.,.414,.143)*amber*(5.95*broken);
    glint+=vec3(.045,.064,.081)*(f*.42*pool+.32*ring);
    vec3 skylight=vec3(.025,.042,.063)*f*(pool*.41+.07+1.02*weathered);
    outgoingLight=outgoingLight*(1.-wet*(.54-.16*pool))+top*(r*ref+wet*((.13+pool)*glint+skylight));
    outgoingLight*=mix(.52,1.,top)*(1.-.84*fissure)*(1.-.61*seam*top)*(1.-.84*nail);
    // A thin, irregular sky catch on the rounded plank shoulder, not in the gap.
    float rim=1.-smoothstep(.002,.009+span,abs(margin-.014));
    float lip=pow(max(0.,1.-abs(dot(eye,N))),3.);
    float catchLight=rim*(.009/(.009+span))*smoothstep(.27,.78,grain+.26*relief);
    outgoingLight+=top*wet*(.09+lip)*vec3(.079,.124,.17)*
                   (weathered+2.35*catchLight);
    outgoingLight*=1.-.87*occlusion;
    // Occlude the reflected sky at the boot contacts even when the sun is behind the row of roofs.
    for(int i=0;i<${Math.max(1, marks.length)};i++){
      vec3 delta=(deckAt-footprints[i])*vec3(2.65,1.,3.36);
      outgoingLight*=1.-.64*exp(-dot(delta,delta));
    }
    #include <opaque_fragment>`,
      );
  };
}
