#version 300 es
precision highp float;
precision highp int;

uniform highp sampler2D uSkyReflection;
vec3 skyRadianceAt(vec2 uv,float lod){
  return textureLod(uSkyReflection,uv,lod).rgb;
}
uniform float uCloudBase;
vec2 skyProbeUV(vec3 d){
  float az=dot(d.xz,d.xz)>.00000001?atan(d.x,d.z):0.;
  return vec2(az/6.2831853+.5,asin(clamp(d.y,0.,1.))/1.5707963);
}
// Angular transmittance is stored alongside sky radiance. Intersect the
// illumination ray from this point with the deck before looking up its gap.
float deckTransmission(vec3 rel,vec3 key,float lod){
  float reach=max(0.,uCloudBase-rel.y)/max(key.y,.032);
  vec3 hit=rel+key*reach;
  return textureLod(uSkyReflection,skyProbeUV(normalize(hit)),lod).a;
}
vec2 cloudLightAt(vec3 rel,vec3 sun,vec3 moon,vec2 radiance){
  vec2 vis=vec2(1.);
  if(radiance.x>0.) vis.x=mix(.14,1.,deckTransmission(rel,sun,1.6));
  if(radiance.y>0.) vis.y=mix(.14,1.,deckTransmission(rel,moon,1.6));
  return vis;
}
      in vec3 vP,vN,vC,vLocal; flat in float vMat;
      uniform vec3 uEye,uAmb,uMoon,uMoonCol,uSun,uSunCol,uFog,uHorizon;
      uniform vec2 uSea,uMythBearing;uniform vec4 uMythBank;uniform float uFogDensity;out vec4 o;
      vec2 hideSeed(vec2 cell){
        vec3 n=fract(cell.xyx*vec3(.1031,.1030,.0973));
        n+=dot(n,n.yzx+33.33);return fract((n.xx+n.yz)*n.zy);
      }
      // Irregular cutaneous bosses, each with a shallow annular crease. Cell
      // centres are fixed in the hide and never slide as the head rolls.
      vec2 skinGrain(vec2 uv){
        vec2 cell=floor(uv),f=fract(uv);float lump=0.,pore=0.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 nb=vec2(i,j),seed=hideSeed(cell+nb);
          vec2 d=f-nb-(.16+.68*seed);
          float r=length(d*vec2(1.,1.2)),width=.24+.22*seed.y;
          float cap=max(0.,1.-r*r/(width*width));
          lump+=cap*cap*(.30+.70*seed.x);
          pore=max(pore,(1.-smoothstep(.0,.20,abs(r/width-.99)))*(.36+.64*seed.x));
        }
        return vec2(lump,pore);
      }
      void main(){
        if(uSea.y>.5 && vP.y<uSea.x) discard;
        vec3 n=normalize(vN),v=normalize(uEye-vP);if(dot(v,n)<0.)n=-n;
        vec3 p=vLocal;
        vec2 uv=vMat==2. || vMat>=4. ? vec2(p.x+.36*p.y,p.z-.45*p.y) :
          vec2(p.z,atan(abs(p.x),p.y-.075)*.43+.20*p.x);
        uv+=.024*vec2(sin(9.3*uv.y+3.1*uv.x),sin(8.3*uv.x-5.2*uv.y));
        vec2 hide=skinGrain(uv*15.9),fine=skinGrain(uv*46.+vec2(12.3,4.7));
        float pixel=max(length(dFdx(uv)),length(dFdy(uv)));
        float resolve=1.-smoothstep(.007,.028,pixel),eye=vMat==1.?1.:0.;
        float h=((.0123*hide.x-.0020*hide.y)+(.0022*fine.x-.0009*fine.y)*resolve)*(1.-eye);
        vec3 ax=cross(dFdy(vP),n),az=cross(n,dFdx(vP));
        float det=dot(dFdx(vP),ax);
        n=normalize(max(abs(det),.000001)*n-sign(det)*(dFdx(h)*ax+dFdy(h)*az));
        vec3 R=reflect(-v,n);float facing=max(0.,dot(n,v)),rim=pow(1.-facing,3.);
        vec3 sky=mix(uHorizon,uAmb,.44+.46*n.y);
        vec3 radiance=skyRadianceAt(skyProbeUV(normalize(vec3(R.x,max(.025,R.y),R.z))),mix(2.65,.95,eye));
        float top=smoothstep(-.36,.89,n.y+.18*n.z);
        float mottle=.51+.29*sin(13.*uv.x+3.5*sin(17.*uv.y))+.20*sin(10.5*uv.y+2.4*cos(8.*uv.x));
        vec3 albedo=vC*mix(.59,1.15,mottle)*(1.-.25*hide.y+.17*hide.x);
        vec2 lens=vec2(p.z-.344,p.y-.231+.15*(p.z-.344));
        float cornea=0.;
        if(eye>.5){
          float iris=length(lens/vec2(.066,.050)),pupil=length((lens-vec2(.002,.002))/vec2(.030,.030));
          float fibre=.71+.29*sin(atan(lens.y,lens.x)*27.+4.8*iris);
          vec3 pigment=mix(vec3(.009,.010,.009),vec3(.235,.155,.071)*fibre,
                           smoothstep(.89,1.09,pupil)*(1.-smoothstep(.78,1.,iris)));
          cornea=1.-smoothstep(.76,.95,length(lens/vec2(.12,.066)));
          albedo=mix(albedo,pigment,cornea);
        }
        vec3 c=albedo*((.014+sky*1.61)*(.24+.76*top)+1.72*uMoonCol*max(0.,dot(n,uMoon))+.94*uSunCol*max(0.,dot(n,uSun)));
        float wet=.034+.24*rim+.055*hide.x+.026*eye;
        c+=radiance*wet*smoothstep(-.38,.28,R.y);
        vec3 opening=normalize(vec3(uMythBearing.x,.14,uMythBearing.y));
        vec3 windowLight=min(skyRadianceAt(skyProbeUV(normalize(vec3(uMythBearing.x,.042,uMythBearing.y))),2.),vec3(.92))*uMythBank.x;
        vec3 halfKey=normalize(opening+v);
        float film=pow(max(0.,dot(n,halfKey)),mix(13.,56.,eye));
        c+=windowLight*(albedo*(.13+.82*max(0.,dot(n,opening)))+film*(.095+.23*rim+.24*eye));
        // Narrow patches of open sky reflected in wet scutes and along the
        // knuckles. Their position follows both the viewer and surface normal.
        vec3 skylight=max(radiance,.57*sky);
        float sheen=pow(max(0.,dot(n,normalize(v+vec3(.08,.91,.39)))),12.);
        float glints=sheen*(.20+.42*hide.x+.15*fine.x)*(.40+.60*resolve);
        c+=skylight*glints*(1.-eye);
        if(cornea>.0){
          float pin=length((lens-vec2(.014,.019))/vec2(.012,.008));
          c+=skylight*(1.-smoothstep(.34,1.,pin))*cornea*.92;
        }
        float gloss=mix(37.,85.,eye);
        c+=(.13+.32*rim)*(uMoonCol*pow(max(0.,dot(n,normalize(v+uMoon))),gloss)+uSunCol*pow(max(0.,dot(n,normalize(v+uSun))),gloss));
        c=mix(uFog,c,exp(-uFogDensity*length(vP-uEye)));
        o=vec4(c,1.);
      }