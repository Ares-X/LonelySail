import assert from 'node:assert/strict';
import test from 'node:test';
import { mulberry32 } from '../src/core/math.js';
import { Globe } from '../src/world/geography.js';
import { seaClimateAt, seasonLength } from '../src/world/climate.js';
import { whaleHabitat, whalePod } from '../src/wildlife/whale-migration.js';

const day=seasonLength/48;
function at(latitude,date,shore=600,depth=150,current=0,waterC=23) {
  return whaleHabitat({latitude,time:date*day,shore,depth,current,waterC});
}

test('ship clock mirrors all four phases and both travel directions across the equator',()=>{
  for(const [date,lat,phase,dir] of [[3,40,'poleward',1],[15,62,'feeding',0],[29,40,'equatorward',-1],[41,20,'breeding',0]]){
    for (const sign of [-1,1]) {
      const local=date+(sign<0?24:0);
      const z=Globe.zAtLatitude(sign*lat/90);
      const {latitude,localSeason}=seaClimateAt(0,z,local*day);
      const habitat=at(latitude*90,local);
      assert.equal(habitat.phase,phase);
      assert.equal(at(latitude*90,local+48).phase,phase);
      if(dir){
        const pod=whalePod(habitat,mulberry32(123));
        assert.ok(Math.cos(pod.heading)*sign*dir>.8);
        assert.ok(pod.speed>=1.54 && pod.speed<=3.09);
      } else assert.ok(localSeason*(phase==='feeding'?1:-1)>.7);
    }
  }
});

test('coast, shelf and deep ocean use local soundings as well as distance',()=>{
  assert.equal(at(39,3,29,80),null);
  assert.equal(at(39,3,170,12),null);
  assert.equal(at(39,3,170,160).species,'gray');
  assert.equal(at(39,3,170,210),null);
  assert.equal(at(39,3,230,140,.8).species,'humpback');
  assert.equal(at(60,15,1250,300).species,'humpback');
  assert.equal(at(60,15,1250,620),null);
  assert.equal(at(60,15,2000,500).species,'humpback');
  assert.equal(at(60,15,2000,501).species,'blue');
  assert.equal(at(20,41,400,100,0,13),null);
  assert.equal(at(20,15),null);
  assert.equal(at(60,3),null);
  assert.equal(at(0,41),null);
});

test('calves stay in the poleward coastal corridor, never on breeding or feeding grounds',()=>{
  const random=mulberry32(94);
  for(const [habitat,allowed] of [[at(40,3,180),true],[at(-40,27,220,100,.7),true],
    [at(40,3,320),false],[at(40,27,180),false],[at(15,41,180),false],[at(60,15,180),false]]){
    let pairs=0;
    for(let i=0;i<2000;i++){
      const pod=whalePod(habitat,random);
      if(pod.pair){pairs++;assert.equal(pod.size,2);}
    }
    if(allowed)assert.ok(pairs>400 && pairs<800);
    else assert.equal(pairs,0);
  }
});

test('seeded group sizes, blows, breaches and tail slaps follow the local species',()=>{
  const random=mulberry32(275);
  for(const [habitat,sizes] of [[at(36,3),[1,2,3]],[at(15,41),[2,3,4]],
    [at(60,15,1100,260),[2,3,4,5,6,7,8,10]],[at(20,41,1100,260),[2,3,4,5]],[at(40,3,2500,600),[1,2]]]){
    const counts=new Map();
    let breaches=0,tails=0;
    for(let i=0;i<4000;i++){
      const p=whalePod(habitat,random);
      counts.set(p.size,(counts.get(p.size)||0)+1);
      if(p.breach)breaches++;
      if(p.slaps){assert.ok(p.slaps>=2 && p.slaps<=5);tails++;}
      assert.ok(p.species==='humpback' ? p.blows>=2 && p.blows<=4 : p.blows>=3 && p.blows<=5);
    }
    assert.deepEqual([...counts.keys()].sort((a,b)=>a-b),sizes);
    if(habitat.species==='blue'){
      assert.ok(counts.get(1)>3000);
      assert.equal(breaches+tails,0);
    }else if(habitat.species==='gray'){
      assert.ok(breaches<80 && tails<240);
    }else if(habitat.feeding){
      assert.ok(counts.get(10)<160 && tails>600);
    }else assert.ok(breaches>=480 && breaches<=800 && tails>600);
  }
});
