import * as T from 'three';

// Store face coordinates in metres before batching. Every cut, nail and
// streak follows the member through rotation, instancing and packing.
export function dressedBox(w, h, d, seed, row, siding) {
  const sizes = [w, h, d],
    grain = sizes.indexOf(Math.max(...sizes));
  const segments = [1, 1, 1];
  if (siding) segments[grain] = Math.max(3, Math.ceil(sizes[grain] / 0.46));
  const geo = new T.BoxGeometry(w, h, d, ...segments);
  const { position: p, normal: n, uv } = geo.attributes;
  const board = new T.BufferAttribute(new Float32Array(p.count * 4), 4);
  for (let i = 0; i < p.count; i++) {
    const axis = n.getX(i) ? 0 : n.getY(i) ? 1 : 2;
    const u = axis === grain ? (axis + 1) % 3 : grain;
    const v = 3 - axis - u;
    const a = p.getComponent(i, u),
      b = p.getComponent(i, v);
    uv.setXY(i, seed + a / 3.7, row + (b / sizes[v]) * 0.071);
    board.setXYZW(i, a, b, sizes[u] * 0.5, sizes[v] * 0.5);
    if (siding) {
      const t = p.getComponent(i, grain) / sizes[grain] + 0.5;
      const bow = Math.sin(t * Math.PI);
      const angle = seed * 71;
      const cross = grain === 1 ? 0 : 1;
      const side = p.getComponent(i, cross);
      const chip = Math.pow(Math.max(0, Math.sin(t * 19 + angle + Math.sign(side) * 4)), 10);
      p.setComponent(
        i,
        cross,
        side + bow * (0.006 * Math.sin(t * 7 + angle) - Math.sign(side) * chip * 0.012),
      );
      p.setZ(
        i,
        p.getZ(i) + bow * (0.014 * Math.sin(angle) + 0.008 * Math.cos(t * 9 + angle) + side * 0.042),
      );
    }
  }
  if (siding) geo.computeVertexNormals();
  geo.setAttribute('cut', board);
  return geo;
}

export function weatherTimber(material, noise, wet) {
  material.onBeforeCompile = (s) => {
    s.uniforms.wet = wet;
    s.vertexShader =
      'attribute vec4 cut; varying vec4 sawn; varying vec3 piece;\n' +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n sawn=cut;piece=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    s.fragmentShader =
      'uniform float wet; varying vec4 sawn; varying vec3 piece;\n' +
      noise +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    vec2 p=piece.xy+piece.z*vec2(.655,.037);
    vec2 gap=max(vec2(0.),sawn.zw-abs(sawn.xy));
    float end=gap.x, edge=gap.y;
    float shaped=step(.003,sawn.w);
    float seed=vMapUv.x-sawn.x/3.7;
    vec2 fibre=vec2(sawn.x+seed*19.,sawn.y+seed*5.);
    fibre.y+=.006*n2(fibre*vec2(5.,9.))+.004*sin(7.*fibre.x);
    float grain=n2(fibre*vec2(5.,162.));
    float ripple=n2(fibre*vec2(27.,336.));
    float salt=turbulence(fibre*vec2(2.8,19.));
    float flake=smoothstep(.36,.72,.38*grain+.23*ripple+.39*salt);
    float seam=1.-smoothstep(.001,.008,min(edge,end));
    float lip=(1.-smoothstep(0.,.014+.026*flake,min(edge,end)))*shaped;
    float drops=n2(p*vec2(23.,1.4));
    float damp=smoothstep(.26,.78,.65*turbulence(p*1.97)+.35*drops);
    float teal=step(vColor.r*1.62,vColor.g);
    float bare=smoothstep(.484,.678,.32*salt+.14*ripple+.13*grain+.22*lip+.19*damp+.086*teal)*shaped;
    float scars=smoothstep(.56,.71,salt*.53+ripple*.21+grain*.26)*shaped;
    bare=max(bare,.8*scars);
    float runoff=smoothstep(.63,.86,drops*.62+n2(p*vec2(5.,.7))*.38);
    // Two rust stains run from the fastening near each plank end.
    vec2 pin=vec2(end-.107-.021*sin(seed*19.),abs(sawn.y)-sawn.w*.48);
    float hardware=smoothstep(.28,.52,sawn.z)*smoothstep(.045,.075,sawn.w)*(1.-smoothstep(.16,.22,sawn.w));
    float pinhole=(1.-smoothstep(.006,.012,length(pin)))*hardware;
    float oxide=(1.-smoothstep(.012,.068,length(pin*vec2(1.8,.87))))*hardware;
    float split=abs(sawn.y+.53*sawn.w*sin(seed*141.)+.006*grain+.004*sin(17.*end));
    float fracture=(1.-smoothstep(.001,.004,split))*(1.-smoothstep(.05,.45,end))*hardware;
    float base=smoothstep(-.1,.56,piece.y+.22*drops);
    diffuseColor.rgb*=mix(vec3(1.24,1.2,1.18),vec3(.76,1.39,1.28),teal);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.164,.092)*(.46+grain),bare*.86);
    diffuseColor.rgb*=mix(.43,1.,base)*(.87+.28*grain-.26*runoff*wet);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.6,.32,.2),oxide);
    diffuseColor.rgb*=1.-.7*max(fracture,pinhole);
    diffuseColor.rgb*=1.-.48*seam*shaped;
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.14-wet*(.13+.15*damp)+.11*bare,.365,.98);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    float up=smoothstep(.23,.78,N.y);
    float moss=smoothstep(.53,.79,.74*damp+.26*salt)*max(up,1.-base);
    outgoingLight*=mix(vec3(1.),vec3(.36,.57,.26),.79*moss);
    vec3 view=normalize(cameraPosition-piece);
    float rim=pow(clamp(1.-dot(N,view),0.,1.),3.);
    float sheen=.21+.79*smoothstep(.23,.81,damp*.62+grain*.38);
    float reflectSky=smoothstep(-.12,.55,reflect(-view,N).y);
    // Silver bevels and intermittent rain trails interrupt the roof and posts.
    float rub=lip*(.16+flake)*(.35+.65*n2(fibre*vec2(18.,11.)));
    outgoingLight+=rub*(.52*outgoingLight+vec3(.024,.017,.011));
    outgoingLight*=1.-wet*.57*up*rim;
    outgoingLight+=wet*vec3(.125,.19,.215)*rub*smoothstep(.5,.82,ripple)*(.14+.86*up);
    outgoingLight+=wet*vec3(.048,.079,.111)*sheen*
      ((rim+.13)*reflectSky+.22*rub+.15*runoff+.23*lip*step(.78,ripple));
    #include <opaque_fragment>`,
        );
  };
}
