import { Globe } from '../world/geography.js';
import { keepersGround, keepersPlan, keepersTower } from '../world/keepers-tower.js';

// The ground around the Turnsail Basin tower. u and v are metres from its axis along the world's x and z.
const {x:axisX,z:axisZ,water}=keepersTower.tower;
const {along,landing,shaft,lodge,bench,posts,ring}=keepersPlan, shoulder=.28;
const world=(u,v)=>({x:axisX+u,z:axisZ+v});

const inside=({x0,x1,z0,z1},u,v)=>u>x0-shoulder && u<x1+shoulder && v>z0-shoulder && v<z1+shoulder;
const lodgeWalls={x0:lodge.x0,x1:lodge.x1,z0:-lodge.half,z1:lodge.half};
const blocked=(u,v)=>Math.hypot(u,v)<shaft+shoulder || inside(lodgeWalls,u,v) || inside(bench,u,v) ||
  posts.some(([x,z])=>Math.hypot(u-x,v-z)<.06+shoulder);

export const TowerSite={
  id:'rose-swell-tower',
  landingWater:{x:water[0],z:water[1]}, landing:world(...along(landing)), firstLook:world(0,0), world,
  local:(x,z)=>({u:Globe.dx(x-axisX),v:z-axisZ}),
  ground:keepersGround,
  // Try the whole step, then either half of it, so a wall is walked along and not stuck to.
  step(from,to) {
    for (const [u,v] of [[to.u,to.v],[to.u,from.v],[from.u,to.v]]) {
      if (!blocked(u,v) && Math.hypot(u,v)<230 && keepersGround(u,v)>=.55) return {u,v};
    }
    return null;
  },
  // The gallery runs all the way round between the lantern and the rail.
  gallery({u,v}) {
    const a=Math.atan2(v,u), r=Math.min(ring[1],Math.max(ring[0],Math.hypot(u,v)));
    return {u:r*Math.cos(a),v:r*Math.sin(a)};
  }
};
