import {BufferGeometry,Color,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {smooth,TAU} from '../../core/math.js';

const soot=new Color(0x1d1b1c), rump=new Color(0xcfcac0), edge=new Color(0x3a3431);
function solid(triangles) {
  const g=new BufferGeometry(), positions=[], colours=[];
  for(const [points,colour] of triangles)for(const p of points){positions.push(...p);colours.push(colour.r,colour.g,colour.b);}
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
  g.setAttribute('color',new Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}
// A bird no longer than a hand: a spindle with a white band above the forked tail.
function trunk() {
  const rings=[[.092,.003],[.074,.013],[.040,.025],[-.012,.027],[-.048,.018],[-.070,.013]], faces=[], n=8;
  const at=([z,r],k)=>[r*Math.cos(k*TAU/n),r*.86*Math.sin(k*TAU/n),z];
  for(let i=1;i<rings.length;i++)for(let k=0;k<n;k++){
    const colour=i===rings.length-1 && k<n/2 ? rump : soot, a=at(rings[i-1],k),b=at(rings[i-1],k+1),c=at(rings[i],k+1),d=at(rings[i],k);
    faces.push([[a,b,c],colour],[[a,c,d],colour]);
  }
  for(const s of [-1,1])faces.push([[[0,.004,-.062],[s*.012,.002,-.066],[s*.036,.004,-.118]],soot],[[[0,.004,-.062],[s*.036,.004,-.118],[0,.004,-.100]],soot]);
  return solid(faces);
}
function wing(side) {
  const front=[[0,.045],[.085,.066],[.225,-.018]], back=[[0,-.030],[.085,-.004],[.225,-.026]], faces=[];
  for(let i=1;i<3;i++){
    const p=([x,z],y=0)=>[side*x,y,z];
    faces.push([[p(front[i-1]),p(front[i]),p(back[i])],soot],[[p(front[i-1]),p(back[i]),p(back[i-1])],i===1 ? edge : soot]);
  }
  return solid(faces);
}

/** Storm petrels come in to their burrows after dark, and circle a fire on the shore. */
export function stormPetrels() {
  const group=new Group(), material=new MeshStandardMaterial({vertexColors:true,roughness:.8,side:DoubleSide}), body=trunk(), wings=[wing(-1),wing(1)];
  const birds=[0,1,2,3,4].map(i=>{
    const bird=new Group(), left=new Mesh(wings[0],material), right=new Mesh(wings[1],material);
    bird.add(new Mesh(body,material),left,right);group.add(bird);
    return {bird,left,right,seed:i*1.917+.6};
  });
  const here=new Vector3(), next=new Vector3();
  // Loops that never quite repeat, now close over the flames and now out of the light.
  const path=(out,t,seed)=>{
    const a=t*(.62+.09*Math.sin(seed*3))+seed*2.4+.8*Math.sin(t*.37+seed), r=3.3+1.9*Math.sin(t*.53+seed*1.7)+1.2*Math.sin(t*1.13+seed);
    return out.set(1.1*r*Math.cos(a),1.75+.55*Math.sin(t*.9+seed*2)+.32*Math.sin(t*2.3+seed)+.10*r,-1.6+r*Math.sin(a));
  };
  return {group,
    update(sample) {
      const {weather,fire,elapsed}=sample;
      group.visible=weather.sunElevation<-.12 && fire.flame>.12 && weather.rain<.35;
      if(!group.visible)return;
      const shown=smooth(.12,.5,fire.flame)*birds.length;
      birds.forEach(({bird,left,right,seed},i)=>{
        bird.visible=i<shown;
        path(here,elapsed,seed);path(next,elapsed+.06,seed);
        bird.position.copy(here);bird.rotation.set(0,Math.atan2(next.x-here.x,next.z-here.z),0);
        // A few quick beats and a short glide.
        const glide=smooth(.55,.8,Math.sin(elapsed*1.3+seed*4)), beat=Math.sin(elapsed*(34+4*Math.sin(seed)))*(1-glide)*.85+.16;
        bird.rotation.order='YXZ';bird.rotation.z=.4*Math.sin(elapsed*1.7+seed);
        left.rotation.z=-beat;right.rotation.z=beat;
      });
    },
    dispose() { group.removeFromParent();body.dispose();wings.forEach(g=>g.dispose());material.dispose(); }
  };
}
