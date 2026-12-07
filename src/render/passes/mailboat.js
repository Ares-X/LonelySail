import { Boat } from '../../vessels/boat-state.js';
import { gl } from '../context.js';
import { Globe } from '../../world/geography.js';
import { M4, clamp, cross3, lerp, norm3, scale3 } from '../../core/math.js';
import { setU } from '../webgl.js';
import { shoreCanvas } from '../../shaders/vessels.js';
import { Waves } from '../../world/waves.js';
import { MeshBuilder } from '../../vessels/geometry.js';
import { addFleetHull, fleetDeck } from '../../vessels/hull-geometry.js';
import { addSeatedHelmsman } from '../../vessels/helmsman-geometry.js';
import { uploadTillerSleeve } from '../../vessels/tiller-sleeve.js';
import { S } from '../../voyage/state.js';
import { inView } from './surface-objects.js';
import { MailboatWater } from '../../vessels/mailboat.js';

// Both postal vessels share one hull and crew. The mission selects the broken or repaired rig.
const MailboatRenderer = (() => {
  const lamp=[.36,2.95,1.42], amber=[1,.48,.12];
  let hullMesh,brokenRig,postalRig,crew,lineMesh;
  function build() {
    const b=new MeshBuilder(), wood=[.23,.135,.074], pale=[.68,.61,.41], blue=[.059,.116,.182], ochre=[.68,.24,.035];
    const ship={length:6.8,beam:2.06,depth:.91,sternTaper:.62};
    addFleetHull(b,ship,0,{side:[.24,.14,.076],sideAlt:[.19,.11,.063],bottom:[.081,.065,.048],deck:[.40,.29,.169],deckAlt:wood});
    // An indigo mail awning stays up after the mast has split. Its port eave
    // sags where one stay came undone, while the ridge and after hoop hold.
    for (const z of [-2.28,-.18]) {
      b.cyl([-.81,.57,z],[-.8,1.67,z],.034,.031,7,wood,15);
      b.cyl([.81,.57,z],[.8,1.43,z],.036,.031,7,wood,15);
      b.cyl([-.8,1.67,z],[0,2.03,z],.035,.031,7,wood,15);
      b.cyl([0,2.03,z],[.8,1.43,z],.034,.032,7,wood,15);
    }
    const roof=[], dyes=[];
    for (let i=0;i<=12;i++) {
      const t=i/12,z=-2.44+t*2.43, arc=Math.sin(t*Math.PI), row=[], colors=[];
      for(let j=0;j<=12;j++) {
        const u=(j-6)/6, crown=Math.abs(u);
        row.push([u*.94,2.04-crown*(u>0?.64:.37)-arc*(.08+crown*.12)+.018*Math.cos(u*21),z]);
        colors.push(scale3(blue,1+.13*Math.sin(u*21+arc)+(i===1 || i===11?.37:0)));
      }
      roof.push(row); dyes.push(colors);
    }
    b.grid(roof,dyes,shoreCanvas,false);b.grid(roof,dyes,shoreCanvas,true);
    for(const side of [-1,1]){
      b.cord([[-.8*side,1.55,-2.35],[-.88*side,.85,-2.62]],.019,.55);
      for(const z of [-2.2,-.2]) {
        const x=.96*side;
        b.cord([[.8*side,.70,z+.2],[x,.36,z+.08]],.018,.63);
        b.cyl([x,.37,z+.08],[x,.02,z],.073,.081,8,pale,0,true);
      }
    }
    // Two sealed leather cases stow under the awning. Corner straps and
    // tri-fold flaps remain visible when the survivors go aboard the tug.
    for (const x of [-.35,.33]) {
      b.box(x-.26,.56,-1.8,x+.26,.98,-1.32,[.28,.13,.060],15);
      b.tri([x-.25,.96,-1.318],[x,.74,-1.305],[x+.25,.96,-1.318],[.38,.20,.089],0);
      b.cyl([x,.76,-1.3],[x,.76,-1.27],.047,.047,8,ochre,0,true);
    }
    b.cyl([0,.57,1.1],[.09,3.26,1.23],.105,.065,11,wood,15,true);
    b.cord([[.09,3.18,1.22],[-.40,1.9,.5],[-.88,.65,-.12]],.02,.66);
    b.cyl([.12,3.10,1.23],[.39,3.13,1.45],.024,.019,6,wood,15);
    b.cyl([.36,3.13,1.42],[.36,3.06,1.42],.015,.013,6,wood,15);
    b.cyl([.36,2.82,1.42],[.36,2.88,1.42],.078,.125,10,wood,15,true);
    b.cyl([.36,2.88,1.42],[.36,3.02,1.42],.125,.105,10,ochre,3,true);
    b.cyl([.36,3.02,1.42],[.36,3.07,1.42],.125,.075,10,wood,15,true);
    const damaged=new MeshBuilder(), repaired=new MeshBuilder();
    damaged.cyl([.07,3.15,1.21],[.94,3.89,1.61],.075,.041,9,wood,15,true);
    damaged.cyl([-.62,2.93,1.01],[1.49,3.72,1.88],.039,.029,7,wood,15,true);
    // Ragged canvas hangs off a tilted spar. Each cut has its own free leech;
    // uneven cloth weight curls the yarns away from the neighbouring piece.
    for(const [start,width,drop] of [[0,.45,.9],[.46,.34,1.25],[.82,.18,.56]]) {
      const rows=[], tint=[];
      for(let i=0;i<=6;i++){
        const u=i/6,t=start+u*width,row=[],color=[];
        const depth=drop*(.63+.27*Math.sin(t*12+.7)+.22*Math.sin(i*5));
        for(let j=0;j<=4;j++){
          const f=j/4;
          row.push([-.62+2.11*t+.11*f+.06*f*Math.sin(12*t),2.93+.79*t-depth*f,
            1.01+.87*t+.24*f+.08*Math.sin(7*u+2*f)*f]);
          color.push(scale3(pale,.77+.15*Math.cos(7*u+2*f)+(j===4?.07:0)));
        }
        rows.push(row);tint.push(color);
      }
      damaged.grid(rows,tint,0,false); damaged.grid(rows,tint,0,true);
    }
    repaired.cyl([.09,3.21,1.23],[0,5.65,1.27],.067,.032,11,wood,15,true);
    repaired.cyl([0,4.8,1.40],[.12,5.53,-1.38],.046,.023,8,wood,15,true);
    // A diagonal seam follows the cut of the cloth. Split each cell along the
    // same bias so the red and unbleached panels meet at a common sail edge.
    const cut=22, sail=[];
    for(let i=0;i<=cut;i++){
      const u=i/cut, row=[];
      for(let j=0;j<=cut;j++){
        const v=j/cut, su=Math.sin(u*Math.PI), sv=Math.sin(v*Math.PI);
        const du=[.14+.44*Math.PI*Math.cos(Math.PI*u)*sv,.73-.13*v,-2.78-.34*v];
        const dv=[.44*Math.PI*su*Math.cos(Math.PI*v),-3.02-.13*u,-.34*u];
        row.push({p:[.04+.14*u+.44*su*sv,lerp(4.8+.73*u,1.78+.60*u,v),1.4-u*(2.78+.34*v)],
          n:norm3(cross3(du,dv)), tone:.94+.024*Math.cos(25*u+.6*v)+.020*Math.cos(16*v-u)});
      }
      sail.push(row);
    }
    const red=[.40,.105,.068];
    for(let i=0;i<cut;i++) for(let j=0;j<cut;j++){
      const a=sail[i][j], b=sail[i+1][j], c=sail[i+1][j+1], d=sail[i][j+1];
      for(const [vertices,corner] of [[[a,b,d],i+j>=35],[[d,b,c],i+j+1>=35]]){
        const colour=i===0||corner?red:pale;
        const points=vertices.map(v=>v.p), normals=vertices.map(v=>v.n), tint=vertices.map(v=>scale3(colour,v.tone));
        repaired.tri(...points,tint,shoreCanvas,normals);
        repaired.tri(...points.reverse(),tint.reverse(),shoreCanvas,normals.reverse().map(n=>scale3(n,-1)));
      }
    }
    repaired.cord([[0,5.62,1.27],[-.44,3.03,2.26],[-.50,.82,2.86]],.015,.6);
    brokenRig=damaged.build();postalRig=repaired.build();
    const satchel=new MeshBuilder();
    satchel.box(-.42,0,-.33,.42,.35,.35,[.33,.16,.061],15);
    const grip=[.23,.72,.30], {sleeve:attachment}=addSeatedHelmsman(satchel,0,.36,0,satchel,grip,[.22,.72,.42]);
    const sleeve=uploadTillerSleeve(attachment);
    satchel.box(.13,.41,.13,.39,.69,.35,ochre,7);
    sleeve.pose(0,M4.ident()); crew={body:satchel.build(),sleeve};
    hullMesh=b.build();
    const rope=new MeshBuilder();
    rope.cyl([0,0,0],[0,0,1],.041,.041,7,[.66,.44,.20],0);
    lineMesh=rope.build();
  }
  function drawMesh(P,mesh,model) {
    setU(P,'uModel',model); gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }
  function drawCrew(P,model) {
    drawMesh(P,crew.body,model);
    gl.bindVertexArray(crew.sleeve.vao); gl.drawElements(gl.TRIANGLES,crew.sleeve.count,gl.UNSIGNED_SHORT,0);
  }
  function drawLine(P,a,b,slack) {
    let from=a;
    for(let i=1;i<=7;i++){
      const t=i/7,x=lerp(a[0],b[0],t),z=lerp(a[2],b[2],t);
      const y=Math.max(Waves.height(x,z)-.08,lerp(a[1],b[1],t)-slack*4*t*(1-t));
      const to=i===7?b:[x,y,z], dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
      const length=Math.hypot(dx,dy,dz);
      if(length>.001){
        const model=M4.trs(from,Math.atan2(dx,dz),-Math.atan2(dy,Math.hypot(dx,dz)),0);
        for(let k=8;k<=10;k++)model[k]*=length;
        drawMesh(P,lineMesh,model);
      }
      from=to;
    }
  }
  function draw(P,vp,eye,t) {
    if (!t?.hull || t.rest) return;
    const h=t.hull,x=Globe.dx(h.x-Waves.originX),z=h.z-Waves.originZ;
    const packet=t.stage==='packet';
    const seen=Math.hypot(x-eye[0],z-eye[2])<750 && inView(vp,x,z,8,11);
    if (!seen && (t.stage==='search' || packet)) return;
    if (!hullMesh) build();
    if (!packet && t.stage!=='search' && Math.hypot(Boat.x-eye[0],Boat.z-eye[2])<130) {
      const seatZ=Boat.ship.length*.20;
      const aboard=M4.trs([Boat.ship.hullOffset || -Boat.ship.beam*.21,fleetDeck(Boat.ship,seatZ),seatZ],.7,0,0);
      drawCrew(P,M4.mul(Boat.model,aboard));
    }
    if (!seen) return;
    const sn=Math.sin(h.heading),cs=Math.cos(h.heading);
    const bow=Waves.height(x+3*sn,z+3*cs), stern=Waves.height(x-3*sn,z-3*cs);
    const port=Waves.height(x+cs,z-sn),star=Waves.height(x-cs,z+sn);
    const model=M4.trs([x,(bow+stern+port+star)*.25-.13,z],h.heading,
      clamp(Math.atan2(stern-bow,6),-.42,.42),clamp(Math.atan2(port-star,2)+.065,-.45,.45));
    const p=M4.xform(model,lamp), beat=(S.simT+(h.phase || 0))%3.6;
    const intensity=t.stage==='search'?(beat<.35 || beat>.59 && beat<.99?1.35:.08):.25+.45*S.lanternOn;
    setU(P,'uLanternPos',p); setU(P,'uLanternOn',intensity); setU(P,'uLanternCol',amber);
    drawMesh(P,hullMesh,model);
    drawMesh(P,packet?postalRig:brokenRig,model);
    if((packet || t.stage==='search') && Math.hypot(x-eye[0],z-eye[2])<140)
      drawCrew(P,M4.mul(model,M4.trs([.33,.57,.29],.7,0,0)));
    if(t.stage==='tow') {
      const sternZ=-Boat.ship.length*.43, a=M4.xform(Boat.model,[0,fleetDeck(Boat.ship,sternZ),sternZ]);
      const b=M4.xform(model,[0,.80,MailboatWater.bowAttachmentZ]);
      const gap=Math.hypot(a[0]-b[0],a[2]-b[2]);
      drawLine(P,a,b,.10+.13*Math.max(0,(h.lineOut ?? MailboatWater.ropeLength(t.line))-gap));
    }
    return {vessel:true,p,colour:amber,intensity};
  }
  function drawPacket(P,vp,eye,hull) {
    return draw(P,vp,eye,{hull,stage:'packet'});
  }
  return {draw,drawPacket};
})();

export { MailboatRenderer };
