// From LonelySail #846 ae41e174, cape-r81-r79-exact-shelter.js.
// Keep the sewn skins, pleats, 6 mm thickness and hem. Resolve seats in local
// facade metres, without the historical scene indexes or baked PBR chart.
import * as T from 'three';
export function linen(width, depth) {
  const a = {
    xFront: [-width / 2, width / 2],
    xRear: [-width / 2 + 0.12, width / 2 - 0.12],
    zRear: 0,
    zFront: depth,
    thickness: 0.006,
  };
  const V = (...v) => new T.Vector3(...v),
    lerp = T.MathUtils.lerp,
    railY = (x) => 2.37 - x * 0.032;
  const Pos = [],
    uv = [],
    ix = [],
    vertex = (p, q) => {
      const n = Pos.length / 3;
      Pos.push(...p.toArray());
      uv.push(...q);
      return n;
    },
    edges = [];
  const spans = [
    [0, 0.49],
    [0.49, 1],
  ];
  function point(U, v, bottom = 0) {
    const frontX = lerp(...a.xFront, U),
      rearX = lerp(...a.xRear, U);
    const z = lerp(a.zRear, a.zFront, v);
    const h0 = 2.925 + 0.01 * Math.cos(U * 4.8),
      h1 = railY(frontX) + 0.059;
    const panelSag = (0.08 + 0.031 * Math.sin(Math.PI * U) ** 2) * Math.sin(Math.PI * v) ** 1.12;
    const creases =
      (0.012 * Math.sin(U * 81 + 0.8 * v) +
        0.01 * Math.sin(U * 31 - 2.1 * v) +
        0.007 * Math.sin(U * 118)) *
      Math.sin(Math.PI * v);
    return V(lerp(rearX, frontX, v), lerp(h0, h1, v) - panelSag + creases - bottom, z);
  }
  const edgeFall = (u) => {
    const x = u * Math.PI,
      stretch =
        0.153 +
        0.105 * Math.exp(-(((u - 0.81) / 0.18) ** 2)) +
        0.013 * Math.sin(u * 31) +
        0.013 * Math.sin(u * 81) +
        0.011 * Math.sin(u * 147);
    const between = Math.max(0, Math.min(1, (u - 0.711) / 0.26)),
      hangingBetweenOriginalSupports = 0.072 * Math.sin(Math.PI * between) ** 1.25;
    return (
      stretch +
      hangingBetweenOriginalSupports -
      0.088 * Math.max(0, (u - 0.91) / 0.09) ** 0.8 +
      0.02 * Math.sin(x)
    );
  };
  const physicalUv = (_, u, v, side, panel, w, edge) => [u * 3, edge ? 1 + w * 0.15 : v];
  const nx = 28,
    nv = 18,
    nh = 4;
  // Top, underside, selvage and front skirt meet exactly on duplicated UV seams.
  // Edge parity is verified by welded metre coordinates in the standalone proof.
  for (const [panel, span] of spans.entries()) {
    const layers = Array.from({ length: 2 }, () => []);
    for (let t = 0; t < 2; t++)
      for (let j = 0; j <= nv + nh + 1; j++) {
        const row = [];
        for (let i = 0; i <= nx; i++) {
          const U = lerp(...span, i / nx),
            v = Math.min(j / nv, 1),
            w = Math.max(0, j - nv - 1) / nh,
            p = point(U, v, t * a.thickness);
          const fall = !w ? 0 : edgeFall(U) * w;
          if (w) {
            p.z +=
              0.014 * w +
              0.027 * Math.sin(U * 49 + 0.33) * w * w +
              (t ? 0.006 * Math.sin((w * Math.PI) / 2) : 0);
            p.y -= fall;
          }
          row.push(vertex(p, physicalUv(p, U, v, t, panel, w, j > nv)));
          if (!t && j === nv + nh + 1) edges.push(p.toArray());
        }
        layers[t].push(row);
      }
    const trig = (a, b, c, reverse = false) => ix.push(...(reverse ? [a, c, b] : [a, b, c]));
    const grid = (L, flip) => {
      for (let j = 0; j < nv + nh + 1; j++)
        for (let i = 0; i < nx; i++) {
          if (j === nv) continue;
          trig(L[j][i], L[j + 1][i], L[j][i + 1], flip);
          trig(L[j][i + 1], L[j + 1][i], L[j + 1][i + 1], flip);
        }
    };
    grid(layers[0], false);
    grid(layers[1], true);
    function join(aa, bb, rev = false) {
      for (let m = 0; m < aa.length - 1; m++) {
        if (aa.length === nv + nh + 2 && m === nv) continue;
        trig(aa[m], bb[m], aa[m + 1], rev);
        trig(aa[m + 1], bb[m], bb[m + 1], rev);
      }
    }
    join(layers[0][0], layers[1][0], true);
    join(layers[0].at(-1), layers[1].at(-1));
    if (!panel)
      join(
        layers[0].map((q) => q[0]),
        layers[1].map((q) => q[0]),
      );
    if (panel)
      join(
        layers[0].map((q) => q.at(-1)),
        layers[1].map((q) => q.at(-1)),
        true,
      );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(Pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.userData.hem = [edges[0],edges.at(-1)];

  return geo;
}
