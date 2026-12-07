import { TAU, add3, cross3, dot3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { CLAW_OPENING } from '../shaders/vessels.js';
import { vesselMaterial } from './materials.js';
import { HULL, addFleetHull, deckStation, fleetDeck, fleetHalfBeam } from './hull-geometry.js';
import { MeshBuilder, uploadVesselGeometry } from './geometry.js';
import { buildBlackPearl, buildCorsair } from './square-riggers.js';
import { junkSpecification, buildJunkGeometry } from './junk-geometry.js';
import { buildBoat } from './shipyard.js';
import { measureCanvas } from './sail-plan.js';

function buildJunk(ship) {
  const vessel = buildJunkGeometry(ship);
  vessel.hull = uploadVesselGeometry(vessel.hull);
  for (const sail of vessel.sails) sail.mesh = uploadVesselGeometry(sail.mesh);
  for (const part of vessel.helmParts) part.mesh = uploadVesselGeometry(part.mesh);
  return vessel;
}

function buildCatamaran(ship) {
  const hull = new MeshBuilder(), width = ship.hullOffset, halfLength = ship.length / 2;
  const heartwood = [.112,.063,.033], rubbed = [.198,.121,.061], coir = [.248,.157,.075], tar = [.049,.034,.021];
  const palette = {bottom:[.043,.028,.019], side:[.092,.051,.028],
    sideAlt:[.123,.071,.037], deck:[.106,.062,.033], deckAlt:[.087,.050,.029]};
  const rim = z => fleetDeck(ship,z) + .24 + .34 * Math.pow(Math.abs(z/halfLength),3);
  const spar = (a,b,r,tip,color) => hull.cyl(a,b,r,tip,8,color,15,true);
  // A bamboo cut shows a fibrous annulus around a recessed hollow septum.
  const culm=(a,b,base,tip,color)=>{
    hull.cyl(a,b,base,tip,10,color,0);
    const axis=norm3(add3(b,scale3(a,-1))), u=norm3(cross3(axis,[0,1,0])), v=cross3(axis,u);
    for(const [end,r,sign] of [[a,base,1],[b,tip,-1]]){
      const inset=add3(end,scale3(axis,r*sign*.85));
      const rim=(j,k,p)=>add3(p,add3(scale3(u,k*Math.cos(j*TAU/10)),scale3(v,k*Math.sin(j*TAU/10))));
      for(let j=0;j<10;j++){
        const e=rim(j,r*.68,end), n=rim(j+1,r*.68,end), inner=rim(j,r*.68,inset), innerN=rim(j+1,r*.68,inset);
        hull.quad(rim(j,r,end),rim(j+1,r,end),n,e,scale3(color,1.20),0);
        hull.quad(e,n,innerN,inner,scale3(color,.27),0); hull.tri(inset,inner,innerN,scale3(color,.16),0);
      }
    }
  };
  // Each raised washstrake is sewn to a dugout. Its dark inner wall is visible
  // from the helmsman's platform, with the narrow hull open beyond the beams.
  for (const side of [-1,1]) {
    const center = side*width;
    addFleetHull(hull,ship,center,palette);
    for (const edge of [-1,1]) {
      const plank = (z,t,inner=false) => {
        const breadth = fleetHalfBeam(ship,z) * (inner ? .79 : 1);
        return [center + edge*breadth*(.99+.025*t),lerp(fleetDeck(ship,z)-.025,rim(z),t),z];
      };
      for (let j=0; j<28; j++) {
        const za=ship.length*(j/28-.5), zb=ship.length*((j+1)/28-.5);
        hull.quad(plank(za,0),plank(zb,0),plank(zb,1),plank(za,1),heartwood,15);
        hull.quad(plank(za,0,true),plank(za,1,true),plank(zb,1,true),plank(zb,0,true),tar,15);
        hull.quad(plank(za,1),plank(zb,1),plank(zb,1,true),plank(za,1,true),rubbed,15);
        if (j%2===0) hull.cyl(plank(za+.025,.36),plank(za+.16,.58),.015,.017,5,coir,0);
      }
    }
    // The separately carved end pieces sweep up beyond the loaded waterline.
    for (const end of [-1,1]) {
      const curve = t => [center, rim(end*halfLength)-.34 + t*(end>0?.93:.52),
        end*(halfLength-.4+.92*t-.30*t*t+(end<0?.33*t:0))];
      // A solid triangular cheek joins the rising stem to the canoe, tapering
      // above the sheer into the hooked carving.
      for (const face of [-1,1]) for (let j=0;j<6;j++) {
        const edge=(t,back) => {
          const p=curve(t), g=1-t;
          return [center+face*(.044+.061*g),p[1]-(back?.16*g:0),
            p[2]+end*(back?-.71*g:.15*g)];
        };
        hull.quad(edge(j/6,false),edge(j/6,true),edge((j+1)/6,true),edge((j+1)/6,false),heartwood,15);
      }
      for (let j=0;j<7;j++) {
        const t=j/7, v=(j+1)/7;
        spar(curve(t),curve(v),.125-.072*t,.125-.072*v,heartwood);
        if (j<3) spar(curve(t+.035),curve(t+.082),.133-.072*t,.134-.072*t,coir);
      }
    }
    // A carved counter continues the dugout behind its waterline and narrows
    // to a raised sternpost. The two hulls read as canoes from the helm camera.
    const stern=-halfLength, beam=fleetHalfBeam(ship,stern), top=fleetDeck(ship,stern), keel=HULL.keel(-3.5)*ship.depth;
    for(const edge of [-1,1]){
      const counter=(t,v)=>{
        const below=Math.min(v/.77,1), fullness=Math.pow(Math.sin(below*Math.PI/2),.6);
        const y=lerp(keel,top,Math.pow(1-Math.cos(below*Math.PI/2),.85))+Math.max(0,(v-.77)/.23)*(rim(stern)-top);
        return [center+edge*lerp(beam*fullness,.018,t),lerp(y,rim(stern)+.11+.09*v,t),stern-.58*t];
      };
      for(let i=0;i<6;i++)for(let j=0;j<8;j++){
        const t=i/6,v=j/8,next=(j+1)/8;
        hull.quad(counter(t,v),counter((i+1)/6,v),counter((i+1)/6,next),counter(t,next),
          j<3?palette.bottom:scale3(heartwood,.88+.04*j),15);
      }
      const inner=(t)=>[center,rim(stern)+.20*t,stern-.58*t];
      hull.quad(counter(0,1),counter(1,1),inner(1),inner(0),rubbed,15);
    }
  }
  const aftBeam=-2.90, forwardBeam=2.20, beamY=rim(aftBeam)+.08;
  for (const z of [aftBeam,-.36,forwardBeam]) {
    culm([-width-.41,beamY,z],[width+.41,beamY+.024,z-.022],.13,.098,[.218,.122,.053]);
    for (const side of [-1,1]) {
      const x=side*width;
      for (let j=-1;j<=1;j++) {
        // Three separate frapping turns wrap the beam and canoe together.
        const a=[x+j*.079-.062,beamY+.12,z+.035], b=[x+j*.079+.067,beamY+.12,z-.035];
        const c=[x+j*.079+.095,beamY-.075,z-.18], d=[x+j*.079-.084,beamY-.09,z+.175];
        for (const [start,end] of [[a,b],[b,c],[c,d],[d,a]]) hull.cyl(start,end,.022,.022,5,coir,0);
      }
    }
  }
  // Long culms lie fore and aft across the three crossbeams. The raised nodes
  // and the lacing over each beam remain visible around the sitter's bare feet.
  for (let i=0;i<19;i++) {
    const x=(i-9)*.133, y=beamY+.174+.009*Math.sin(1.72*i);
    const start=aftBeam-.15+.043*Math.sin(3.1*i), end=forwardBeam+.14+.057*Math.cos(i*2.6);
    const tint=scale3([.243,.137,.055],.80+.22*Math.sin(1.92*i)+.08*Math.cos(3.17*i));
    const pt=z=>[x,y,z];
    culm(pt(start),pt(end),.066,.060,tint);
    for (let z=start+.32+.23*Math.sin(i);z<end-.10;z+=.86+.06*Math.sin(i+z)) {
      hull.cyl(pt(z),pt(z+.035),.069,.069,8,scale3(tint,.77),0);
    }
    for (const beam of [aftBeam,-.36,forwardBeam]) {
      const a=[x-.058,y+.018,beam-.060], b=[x-.016,y+.073,beam-.017], c=[x+.058,y+.018,beam+.032];
      hull.cyl(a,b,.012,.014,5,coir,0); hull.cyl(b,c,.014,.012,5,coir,0);
    }
  }
  // The belly is one fair woven skin. The reed shader follows the circumference
  // so the slender wefts keep continuous light as they turn around the basket.
  const cargoY=beamY+.24, basketX=.55, basketZ=.76, straw=[.42,.30,.154];
  const basketSkin=[], bodyUV=[], lid=[], lidUV=[], basketRim=[], bindingUV=[];
  const mouth=.270, rimSteps=56;
  for(let k=0;k<=rimSteps;k++){
    const u=k/rimSteps, a=TAU*u, at=(r,y)=>[basketX+1.05*r*Math.sin(a),cargoY+y,basketZ+.91*r*Math.cos(a)];
    const rows=[], uv=[];
    for(let j=0;j<=15;j++){
      const h=j/15;
      rows.push(at(.192+.120*Math.sin(Math.PI*.78*h),.425*h));
      uv.push([u*1.75,h*.51,-.64]);
    }
    basketSkin.push(rows);bodyUV.push(uv);
    // A split hoop wraps the rim and a second bead under the lid sits into
    // its shoulder. Rounded sections give the edge a narrow, continuous glint.
    const lip=[[.267,.410],[.273,.412],[.276,.417],[.276,.422],[.272,.427],
      [.267,.429],[.266,.432],[.275,.435],[.277,.440],[.275,.446],[mouth,.450]];
    basketRim.push(lip.map(([r,y])=>at(r,y)));
    bindingUV.push(lip.map(([,y])=>[u*1.75,(y-.410)*.7,-.94]));
    const cover=[[mouth,.450],[.266,.453],[.240,.460],[.18,.470],[.08,.479],[.002,.481]];
    const coverRow=cover.map(([r,y])=>at(r,y));
    lid.push(coverRow);lidUV.push(coverRow.map(v=>[v[0]-basketX+.31,v[2]-basketZ+.31,-.42]));
  }
  hull.grid(basketSkin,bodyUV,vesselMaterial.reedMat,false);
  hull.grid(basketRim,bindingUV,vesselMaterial.reedMat,false);
  hull.grid(lid,lidUV,vesselMaterial.reedMat,false);
  // One bent split cane: the broad face curves over the hand, and flares
  // as each end passes through the cover. The two roots emerge from slots.
  const handle=[], handleUV=[];
  for(let i=0;i<=24;i++){
    const t=lerp(-.11,Math.PI+.11,i/24), c=Math.cos(t), s=Math.sin(t);
    const centre=[basketX+.158*c,cargoY+.467+.115*s,basketZ+.026*c];
    const outward=norm3([.115*c,.160*s,.019*c]), side=[-.162,0,.987];
    const width=.011+.004*(1-s), ring=[], uv=[];
    for(let k=0;k<=10;k++){
      const a=TAU*k/10, w=width*Math.cos(a), d=.0055*Math.sin(a);
      ring.push(add3(centre,add3(scale3(side,w),scale3(outward,d))));
      uv.push([.49*i/24,.063*k/10,-.96]);
    }
    handle.push(ring);handleUV.push(uv);
  }
  hull.grid(handle,handleUV,vesselMaterial.reedMat,false);
  // The rolled mat exposes its spiral at the cut ends. The outside wrap
  // is pinched under its two ties and opens slightly along the free edge.
  const matZ=[.37,.50,.55,.61,.80,1.16,1.22,1.28,1.42];
  const mat=(turn,z)=>{
    const a=TAU*turn-.65, tie=Math.max(0,1-Math.min(Math.abs(z-.55),Math.abs(z-1.22))/.060);
    const r=.032+.030*turn-.013*tie*turn/4;
    return [-.61+r*Math.cos(a),cargoY+.157+.94*r*Math.sin(a),z+.007*Math.sin(3*a+z)];
  };
  for(const [first,last,stations] of [[0,3,[matZ[0],matZ[matZ.length-1]]],[3,4,matZ]]){
    // Only the outer winding needs stations at the cinched ties. Deep in
    // the roll the reeds run straight between the two exposed end cuts.
    const roll=[],rollUV=[];
    for(let i=first*24;i<=last*24;i++){
      const turn=i/24, ring=stations.map(z=>mat(turn,z));
      const previous=roll[roll.length-1];
      roll.push(ring);
      rollUV.push(stations.map(z=>[z-.37,TAU*turn*(.032+.015*turn),.63]));
      if(!previous) continue;
      for(const k of [0,stations.length-1]){
        const a=previous[k],b=ring[k];
        const cut=v=>[-.61+.93*(v[0]+.61),cargoY+.157+.93*(v[1]-cargoY-.157),v[2]];
        hull.quad(a,b,cut(b),cut(a),straw,0);
      }
    }
    hull.grid(roll,rollUV,vesselMaterial.reedMat,false);
  }
  for(const z of [.55,1.22]){
    const tie=(i,edge)=>{
      const a=TAU*i/24;
      return [-.61+.143*Math.cos(a),cargoY+.157+.136*Math.sin(a),z+.007*Math.sin(2*a)+.012*edge];
    };
    for(let i=0;i<24;i++) hull.quad(tie(i,-1),tie(i+1,-1),tie(i+1,1),tie(i,1),coir,0);
  }
  const mastZ=.42, tackZ=1.22, footY=1.46, headZ=-2.30, headY=4.70;
  const upperLength=Math.hypot(headZ,headY), alpha=Math.atan2(-headZ,headY);
  const slingY=footY+headY*tackZ/-headZ, heel=[0,beamY+.19,mastZ];
  // Mast compression passes through the bamboo platform to a hardwood bearer
  // that seats across two hull beams. Two knees wedge the heel into its mortise.
  hull.box(-.16,beamY+.038,-.44,.16,beamY+.172,forwardBeam+.08,heartwood,15);
  const seatY=beamY+.222;
  hull.box(-.275,seatY-.047,mastZ-.29,.275,seatY+.028,mastZ+.28,heartwood,15);
  for (const side of [-1,1]) {
    const x0=side*.105, x1=side*.235;
    const wedge=(x,top,dz)=>[x,seatY+(top?(x===x0?.202:.057):.023),mastZ+dz];
    hull.quad(wedge(x0,true,-.18),wedge(x1,true,-.18),wedge(x1,true,.18),wedge(x0,true,.18),rubbed,15);
    hull.quad(wedge(x0,false,-.18),wedge(x0,true,-.18),wedge(x1,true,-.18),wedge(x1,false,-.18),heartwood,15);
    hull.quad(wedge(x0,false,.18),wedge(x0,true,.18),wedge(x1,true,.18),wedge(x1,false,.18),heartwood,15);
    hull.quad(wedge(x1,false,-.18),wedge(x1,true,-.18),wedge(x1,true,.18),wedge(x1,false,.18),rubbed,15);
  }
  spar(heel,[0,slingY+.19,mastZ],.115,.073,heartwood);
  spar([-.43,beamY+.23,mastZ-.29],[-.035,slingY-.29,mastZ],.064,.041,rubbed);
  const binding=(angle,t) => [.125*Math.cos(angle),seatY+.204+.073*t,mastZ+.125*Math.sin(angle)];
  for (let j=0;j<28;j++) hull.cyl(binding(j*TAU/10,j/28),binding((j+1)*TAU/10,(j+1)/28),.018,.018,5,coir,0);
  hull.cyl(binding(0,0),[.25,seatY+.014,mastZ-.14],.018,.018,5,coir,0);
  for (const side of [-1,1]) {
    hull.stay([side*.045,slingY-.08,mastZ],[side*width,rim(-1.11),-1.11],.021,.021,5,coir,0);
  }
  for (let j=0;j<3;j++) spar([0,slingY-.07*j,mastZ],[0,slingY-.07*j+.039,mastZ],.10,.102,coir);

  const sail=new MeshBuilder(), lowerLength=3.06;
  // The spars meet above the forebeam. The unsupported leech is scalloped by
  // the palm-mat panels between their tips. Both spars retain their full length.
  const onSail = (u,v) => {
    const a=alpha+CLAW_OPENING*u, len=v*(lerp(upperLength,lowerLength,u)+.48*Math.sin(Math.PI*u));
    return [0,footY+len*Math.cos(a),tackZ-len*Math.sin(a)];
  };
  const patchTri=(a,b,c)=>sail.tri(onSail(...a),onSail(...b),onSail(...c),[a,b,c].map(([u,v])=>[u,v,0]),1);
  for (let i=0;i<26;i++) for (let j=0;j<30;j++) {
    const u=i/26,v=.018+.982*j/30,du=1/26,dv=.982/30;
    const q=[[u,v],[u+du,v],[u+du,v+dv],[u,v+dv]];
    // Worn corners of two outer mats have lost a few crossed strips. Make the
    // openings in the mesh so the sea, sky and shadow agree through each one.
    const fray=(i>4&&i<10&&j>18&&j<28)||(i>17&&i<23&&j>24);
    if(fray && (i*19+j*13)%11<2){
      const bits=[[.43,.38],[.65,.36],[.58,.66],[.37,.60]].map(([x,y])=>[u+x*du,v+y*dv]);
      for(let k=0;k<4;k++){const n=(k+1)%4;patchTri(q[k],q[n],bits[n]);patchTri(q[k],bits[n],bits[k]);}
    }else{patchTri(q[0],q[1],q[2]);patchTri(q[0],q[2],q[3]);}
  }
  for (const u of [0,1]) {
    const mat=u===1?16:15; // lower yard pivots toward the upper one when reefing
    sail.cyl(onSail(u,-.018),onSail(u,1.035),.064,.034,9,rubbed,mat,true);
    for (let j=1;j<=17;j++) {
      const v=j/18, r=lerp(.069,.042,v);
      sail.cyl(onSail(u,v-.0028),onSail(u,v+.0028),r,r,7,coir,mat,true);
    }
  }
  const sitting=[-.83,beamY+.241,-2.46];
  const leadHand=add3(sitting,[.34,.43,.49]);
  const sheetLeads=[{spars:[onSail(1,.86)],deck:leadHand},{spars:[onSail(1,.86)],deck:[width,beamY+.10,-.36]}];
  sheetLeads.push({spars:[onSail(0,.006)],deck:[0,beamY+.235,forwardBeam],clawSpar:0});
  const sails=[{mesh:sail.build(),plan:measureCanvas(false,sail),z:mastZ,footY,rig:'claw',tackZ,headZ,headY,
    color:[.224,.078,.019],sheetLeads}];

  // The quarter sweep pivots in the steersman's right fist. Keeping the grip
  // on the turning axis lets the hand turn with the loom and the wrist stay put.
  const stock=add3(sitting,[-.61,.42,.29]), blade=new MeshBuilder();
  const shaft=norm3([.51,.62,.60]), across=norm3(cross3([0,1,0],shaft)), over=cross3(shaft,across);
  const oarAt=(u,v,w)=>[0,1,2].map(i=>across[i]*u+over[i]*v+shaft[i]*w);
  const oarWood=[.131,.069,.027];
  blade.cyl(oarAt(0,0,-1.83),oarAt(0,0,.43),.058,.033,10,oarWood,15,true);
  const stations=[[-1.64,.048],[-1.84,.085],[-2.17,.145],[-2.53,.158],[-2.86,.095],[-2.97,.016]];
  for (let j=1;j<stations.length;j++) {
    const [a,wa]=stations[j-1], [b,wb]=stations[j];
    for (const side of [-1,1]) for (const face of [-1,1])
      blade.quad(oarAt(0,face*.034,a),oarAt(side*wa,face*.008,a),oarAt(side*wb,face*.008,b),
        oarAt(0,face*.034,b),face===1?oarWood:heartwood,15);
  }

  const flesh=[.177,.072,.034], warm=[.143,.055,.026], hair=[.022,.015,.010];
  const barkcloth=[.188,.086,.037], skinMat=vesselMaterial.skin;
  const at=(x,y,z)=>[sitting[0]+x,sitting[1]+y,sitting[2]+z];
  // A ring loft with tapered ends serves the torso, folded limbs and knotted
  // hair at seated human scale. The knees and ankles have distinct bends.
  const loft=(rings,point,color,mat,sides=16)=>{
    const shape=[],tones=[];
    for (let j=0;j<=sides;j++) {
      const a=TAU*(j%sides)/sides;
      shape.push(rings.map(row=>point(row,a)));
      tones.push(rings.map((row,i)=>typeof color==='function'?color(i,a):color));
    }
    hull.grid(shape,tones,mat,false);
  };
  const body=(rings,color,mat,point=(r,a)=>at(r[0]+r[3]*Math.sin(a),r[1],r[2]+r[4]*Math.cos(a)))=>loft(rings,point,color,mat);
  const limb=(rings,color,mat)=>{
    const shape=[],tones=[],curve=[]; let lastSide=null;
    for(let k=0;k<rings.length-1;k++)for(let step=0;step<3;step++){
      const a=rings[Math.max(0,k-1)],b=rings[k],c=rings[k+1],d=rings[Math.min(rings.length-1,k+2)],t=step/3;
      curve.push(b.map((v,l)=>.5*(2*v+(-a[l]+c[l])*t+(2*a[l]-5*v+4*c[l]-d[l])*t*t+(-a[l]+3*v-3*c[l]+d[l])*t*t*t)));
    }
    curve.push(rings[rings.length-1]);
    for (let i=0;i<curve.length;i++) {
      const p=curve[i],a=curve[Math.max(0,i-1)],b=curve[Math.min(curve.length-1,i+1)];
      const dir=norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      const seed=lastSide || (Math.abs(dir[0])>.92?[0,1,0]:[1,0,0]);
      const side=norm3(add3(seed,scale3(dir,-dot3(seed,dir)))), up=cross3(dir,side);
      lastSide=side;
      const band=[],colors=[];
      for(let j=0;j<=12;j++) {
        const t=TAU*(j%12)/12, sx=p[3]*Math.cos(t), sy=(p[4]||p[3])*Math.sin(t);
        band.push(at(p[0]+side[0]*sx+up[0]*sy,p[1]+side[1]*sx+up[1]*sy,p[2]+side[2]*sx+up[2]*sy));
        colors.push(color);
      }
      shape.push(band);tones.push(colors);
    }
    hull.grid(shape,tones,mat,false);
  };
  for (const side of [-1,1]) {
    limb([[side*.105,.13,-.02,.113],[side*.21,.137,.10,.127],
      [side*.31,.126,.26,.115],[side*.345,.10,.33,.080]],barkcloth,7);
    limb([[side*.345,.10,.33,.076],[side*.32,.081,.38,.083],
      [side*.22,.075,.43,.068],[side*.071,.048,.48,.047]],flesh,skinMat);
    body([[side*.056,.018,.49,.044,.073],[side*.042,.030,.50,.063,.093],
      [side*.055,.066,.48,.050,.076],[side*.072,.086,.47,.024,.040]],flesh,skinMat);
  }
  const wrap=[[0,.012,-.025,.170,.145],[0,.052,-.035,.222,.184],[0,.113,-.024,.217,.176],
    [0,.175,-.005,.177,.152],[0,.215,0,.174,.147],[0,.227,0,.160,.142]];
  body(wrap,(i,a)=>scale3(barkcloth,.91+.26*Math.sin(a*9+i*.6)),7,(r,a)=>{
    const pleat=.014*Math.sin(a*11-12*r[1]);
    return at((r[3]+pleat)*Math.sin(a),r[1]+.008*Math.sin(4*a+3.4*r[1]),r[2]+(r[4]+pleat)*Math.cos(a));
  });
  for (let i=0;i<2;i++) body([[0,.174+i*.022,-.003,.179,.153],
    [0,.189+i*.022,-.002,.178,.151]],i?heartwood:barkcloth,7);
  const torso=[[0,.198,.005,.155,.130],[0,.26,.011,.143,.138],[0,.32,.020,.152,.141],
    [-.009,.415,.034,.187,.145],[-.016,.51,.046,.214,.139],[-.018,.58,.059,.234,.128],
    [-.021,.619,.064,.212,.112],[-.026,.657,.069,.102,.090],[-.024,.683,.069,.072,.069]];
  body(torso,(i,a)=>scale3(flesh,.97+.045*Math.cos(2*a+.3)),skinMat,(r,a)=>{
    const back=Math.max(-Math.cos(a),0), shoulders=smooth(.31,.51,r[1])*(1-smooth(.59,.68,r[1]));
    const relief=.022*back*shoulders*(Math.cos(4*a)-.60*Math.cos(2*a));
    return at(r[0]+r[3]*Math.sin(a),r[1],r[2]+(r[4]+relief)*Math.cos(a));
  });
  body([[-.023,.635,.071,.076,.064],[-.026,.712,.082,.061,.063],[-.025,.762,.100,.071,.067]],flesh,skinMat);
  const head=[[-.020,.716,.111,.052,.066],[-.023,.750,.111,.086,.092],
    [-.025,.799,.110,.098,.104],[-.026,.849,.107,.103,.106],[-.026,.902,.101,.099,.103],
    [-.027,.940,.093,.075,.084],[-.027,.964,.089,.031,.044]];
  const face=(r,a)=>{
    const x=r[3]*Math.sin(a), z=r[4]*Math.cos(a);
    return at(r[0]+x*.967-z*.255,r[1],r[2]+x*.255+z*.967);
  };
  body(head,flesh,skinMat,face);
  body([[-.028,.848,.089,.105,.103],[-.028,.885,.081,.108,.107],[-.028,.928,.079,.095,.098],
    [-.029,.962,.073,.071,.076],[-.029,.977,.069,.031,.039]],hair,7,(r,a)=>{
      const p=face(r,a);p[1]-=.072*Math.max(-Math.cos(a),0)*(1-smooth(.848,.91,r[1]));return p;
    });
  body([[-.022,.932,-.006,.049,.045],[-.022,.964,-.016,.069,.063],
    [-.018,1.008,-.018,.060,.056],[-.019,1.035,-.021,.028,.026]],hair,7);
  for(const side of [-1,1]){
    body([[side*.085-.027,.796,.106,.012,.022],[side*.098-.026,.825,.102,.016,.030],
      [side*.086-.026,.847,.101,.010,.018]],warm,skinMat);
  }
  const nose=[[0,.784,.192,.023,.012],[0,.805,.203,.022,.024],
    [0,.823,.204,.016,.027],[0,.846,.194,.012,.018]];
  body(nose,warm,skinMat,(r,a)=>at(-.048+r[3]*Math.sin(a),r[1],r[2]+r[4]*Math.cos(a)));
  for (const sign of [-1,1]) {
    const outer=at(-.055+sign*.066,.843,.179), inner=at(-.055+sign*.023,.849,.203);
    hull.cyl(outer,inner,.007,.008,6,hair,7,true);
    hull.cyl(at(-.056+sign*.060,.833,.181),at(-.055+sign*.026,.835,.199),.003,.004,6,warm,skinMat,true);
  }
  hull.cyl(at(-.073,.771,.193),at(-.023,.772,.204),.004,.003,6,warm,skinMat,true);
  const stillArm=(side,end)=>{
    const elbow=side<0?[-.382,.408,-.019]:[.303,.409,.235];
    const shoulder=[side*.170-.018,.564,.066],w=[end[0]-sitting[0],end[1]-sitting[1],end[2]-sitting[2]];
    const mid=(a,b,f,r)=>[...mix3(a,b,f),r];
    limb([[...shoulder,.086],mid(shoulder,elbow,.34,.087),mid(shoulder,elbow,.72,.070),
      [...elbow,.060],mid(elbow,w,.33,.066),mid(elbow,w,.73,.047),[...w,.035]],flesh,skinMat);
  };
  stillArm(-1,add3(stock,[0,.049,0]));
  stillArm(1,add3(leadHand,[-.015,.012,-.026]));
  body([[.34,.394,.49,.031,.039],[.34,.417,.49,.044,.046],[.34,.459,.49,.040,.044],
    [.34,.471,.488,.026,.034]],flesh,skinMat);
  hull.cyl(leadHand,at(.355,.023,.57),.015,.015,6,coir,0);
  // The four fingertips and opposing thumb curl around the actual sweep shaft.
  const grip=(a,v,w)=>oarAt(v*Math.sin(a),v*Math.cos(a),w);
  const palm=[], palmTone=[];
  for(let j=0;j<=12;j++){
    const a=TAU*(j%12)/12;
    palm.push([[-.069,.022,.019],[-.049,.044,.025],[.022,.047,.026],[.048,.026,.018]]
      .map(([w,rx,ry])=>oarAt(rx*Math.sin(a),.042+ry*Math.cos(a),w)));
    palmTone.push([flesh,flesh,flesh,flesh]);
  }
  blade.grid(palm,palmTone,skinMat,false);
  for(let i=0;i<4;i++){
    const w=-.038+.021*i;
    for(let j=0;j<5;j++) blade.cyl(grip(.24+j*.46,.045,w),grip(.24+(j+1)*.46,.045,w),
      .010,.009,6,flesh,skinMat,j===4);
  }
  for(let j=0;j<5;j++) blade.cyl(grip(-.4-j*.39,.045,.036),grip(-.4-(j+1)*.39,.045,.040),
    .013,.011,6,flesh,skinMat,j===4);

  // A small oil cup hangs in a wicker guard beside the steering station.
  const lightX=width-.08, lightZ=-2.32, lightY=beamY+.62, lantern=[lightX,lightY,lightZ];
  spar([lightX,beamY+.12,lightZ],[lightX,lightY-.14,lightZ],.042,.037,heartwood);
  hull.cyl([lightX,lightY-.16,lightZ],[lightX,lightY-.06,lightZ],.07,.145,9,heartwood,0,true);
  hull.cyl([lightX,lightY-.055,lightZ],[lightX,lightY+.085,lightZ],.088,.065,8,[.65,.42,.20],3,true);
  for (let i=0;i<6;i++) {
    const a=TAU*i/6, x=lightX+.120*Math.cos(a), z=lightZ+.120*Math.sin(a);
    hull.cyl([x,lightY-.07,z],[x,lightY+.11,z],.012,.014,5,coir,0);
  }
  hull.cyl([lightX,lightY+.1,lightZ],[lightX,lightY+.145,lightZ],.144,.072,9,heartwood,0,true);
  return {hull:hull.build(),sails,lantern,cargoBed:[.62,cargoY-.008,-1.03],eye:[-.69,beamY+1.38,-2.10],
    sprayPlatform:[1.26,beamY+.23,aftBeam-.095,forwardBeam+.095],
    deckStations:{
      bow:deckStation(-.81,beamY+.24,1.95,-.21),
      mast:deckStation(-.49,beamY+.24,.30,-1.1),
      stern:deckStation(.42,beamY+.24,-2.73,Math.PI-.33)
    },
    helmParts:[{mesh:blade.build(),pivot:stock,axis:'rudder',gain:-.46}]};
}

// Natural heave, pitch and roll periods in seconds and damping ratio.
const FLEET = [
  { id: 'sloop', name: '白鹭', handling: '灵活转舵', type: '单桅斜桁渔船', note: '掌舵人坐在艉板上，一面补过的灰麻帆撑开两根木桁。船轻，遇短浪抬头快。',
    grade: 1, price: 0, capacityKg: 240, seaworthiness: 1,
    motion: {heave: 2.05, pitch: 2.20, roll: 2.85, damping: .71},
    length: 7, beam: 2.24, loadDraft: .18, coaming: .193, sternTaper: .68, depth: 1, hullOffset: 0, inertia: 1, drive: 1, hullSpeed: 2.7, helm: 1, heel: 1, build: buildBoat },
  { id: 'corsair', name: '夜鸦', handling: '顺风走货', type: '双桅海盗船', note: '烟褐横帆低悬，艏斜桅牵着一面盐白色前帆。顺风拉满横帆最省力，只是船重，转弯得早些打舵。',
    grade: 3, price: 460, capacityKg: 900, seaworthiness: 1.9,
    motion: {heave: 4.10, pitch: 4.65, roll: 5.80, damping: .78},
    length: 11.6, beam: 3.35, loadDraft: 0, sternTaper: .3, depth: 1.45, hullOffset: 0, inertia: 1.65, drive: 1.48, hullSpeed: 3.25, helm: .68, heel: .77, squareRig: true, build: buildCorsair },
  { ...junkSpecification, build: buildJunk },
  { id: 'catamaran', name: '渡星', handling: '横风快航', type: '远洋木制双舟', note: '藤绳束住两条独木舟，蟹爪帆斜张在竹台之上。横风里走得轻快，靠艉侧长桨掌舵。',
    grade: 3, price: 320, capacityKg: 360, seaworthiness: 1.35,
    motion: {heave: 1.85, pitch: 2.48, roll: 2.68, damping: .89},
    length: 8.1, beam: .78, loadDraft: 0, sternTaper: .3, depth: .78, hullOffset: 1.36, inertia: .86, drive: 1.43, hullSpeed: 4.1, helm: 1.05, heel: .40, build: buildCatamaran },
  { id: 'black-pearl', name: '黑珍珠号', handling: '顺风远航', type: '三桅黑帆海盗船', note: '黑帆自桅顶逐层收起，艏像托着一只飞鸟，艉廊点着三盏灯。顺风极快，大船惯性沉，变向须留足水程。',
    grade: 4, price: 760, capacityKg: 1600, seaworthiness: 2.7,
    motion: {heave: 4.95, pitch: 5.65, roll: 7.05, damping: .73},
    length: 26, beam: 6.5, depth: 2.7, loadDraft: .21, sternTaper: .40, waistRise: .51, hullOffset: 0, rigHeight: 24.15, followQuarter: .62,
    inertia: 2.65, drive: 3.2, hullSpeed: 4.95, helm: 1.02, heel: .54, squareRig: true, build: buildBlackPearl }
];

// Each hull has its own rig, rudder, planking and sail wardrobe.

export { FLEET };
