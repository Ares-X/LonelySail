import { PlaneGeometry, Float32BufferAttribute } from 'three';

// Store coordinates of the entire opening independently of each pane.
export function pane(w, h, cols, i, j, lit) {
  const geo = new PlaneGeometry(w / cols - 0.019, h / 3 - 0.021),
    uv = geo.attributes.uv,
    coords = [];
  if (!lit) return geo;
  for (let k = 0; k < uv.count; k++) coords.push((i + uv.getX(k)) / cols, (j + uv.getY(k)) / 3, w, h);
  geo.setAttribute('opening', new Float32BufferAttribute(coords, 4));
  return geo;
}
export function glazing(mat, noise, time, wet, night) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wet, night, time });
    s.vertexShader =
      'attribute vec4 opening; varying vec4 windowAt; varying vec3 glass,face; varying vec2 paneUv;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   windowAt=opening; paneUv=uv;
   glass=(modelMatrix*vec4(transformed,1.)).xyz;
   face=mat3(modelMatrix)*normal;
  `,
      );
    s.fragmentShader =
      'uniform float time,wet,night; varying vec4 windowAt; varying vec2 paneUv; varying vec3 face,glass;\n' +
      noise +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=normalize(cameraPosition-glass);
      float facing=max(.12,dot(face,eye));
      vec2 slope=vec2(dot(vec3(face.z,0.,-face.x),eye),eye.y)/facing;
      vec2 xy=windowAt.xy;
      vec2 metre=xy*windowAt.zw;
      float seed=floor(dot(glass,face)*5.);
      float salt=n2(metre*vec2(47.,2.5));
      float drop=n2(metre*vec2(121.,12.)+vec2(0.,.93*time*wet));
      vec2 behind=xy-(slope*.29+vec2(.013*(salt-.5),.008*drop))/windowAt.zw;
      float side=windowAt.z>3.? .69 : .47+.18*sin(seed*27.);
      vec2 lamp=(behind-vec2(side,.66))*windowAt.zw;
      float range=dot(lamp,lamp);
      float flame=.037+1.6/(1.+5.3*range)+1.65*exp(-46.*range);
      float curtains=.38+.7*smoothstep(.19,.65,turbulence(behind*vec2(3.5,1.36)+seed));
      float t=behind.x*windowAt.z*5.;
      float jars=hash(vec2(floor(t),seed));
      float shelf=1.-smoothstep(.012,.029,abs(behind.y-.226));
      float jar=(1.-smoothstep(.24,.3,abs(fract(t)-.5)))*step(.226,behind.y)*step(behind.y,.25+.29*jars);
      float neck=(1.-smoothstep(.085,.12,abs(fract(t)-.5)))*step(.26,behind.y)*step(behind.y,.31+.29*jars);
      flame*=curtains*mix(1.,.12,max(shelf*.7,max(jar,neck)*step(.28,jars)));
      if(windowAt.z>3.){
        // The shopkeeper and shelves occupy separate parallax layers.
        vec2 body=(xy-vec2(.65,.37))*windowAt.zw-slope*.62;
        float head=length((body-vec2(.015,.09))*vec2(1.,.83))-.102;
        float coat=length((body+vec2(0.,.22))*vec2(.85,.73))-.204;
        flame*=mix(.038,1.,smoothstep(-.018,.014,min(head,coat)));
        flame+=.065*turbulence(behind*6.);
      }
      vec2 frame=min(paneUv,1.-paneUv);
      float grime=smoothstep(.0,.12,min(frame.x,frame.y)+.054*(drop-.5));
      float clearGlass=(.44+.56*grime)*(.74+.33*salt+.11*drop);
      outgoingLight*=mix(.47,flame,night)*clearGlass;
      float sky=pow(1.-facing,2.)+.07;
      outgoingLight+=vec3(.036,.072,.1)*sky*(.42+salt*.7+wet*.34*drop);
      #include <opaque_fragment>`,
      );
  };
}
