import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFishMouthPoints, readFishSurfacePoint, retainFishMouth} from '../src/fishing/fish-mesh-surface.js';
import {buildFightingWhiting} from '../src/fishing/sand-whiting-visual.js';
import {buildFlatfishSurface, landedFlatfishProfiles} from '../src/fishing/landed-flatfish-visual.js';

// Columns: turn the fish, scale it once, then place it at the draw position.
const model=[0,0,-2,0, 0,2,0,0, 2,0,0,0, 10,-4,7,1];

test('a separate body anchor is not a selectable lip and static points match uploaded precision',()=>{
  const p=[0,0,0, -1.25,.625,.5, 99,99,99, .37,-.375,.25, 3.5,-.25,.125];
  const mouth=retainFishMouth(p,[4,1],3);
  p[12]=8;
  assert.deepEqual(mouth.vertices,[0,1]);
  assert.equal(mouth.bodyPlacementVertex,2);
  assert.deepEqual(readFishMouthPoints(mouth,model),[[10.25,-4.5,0],[11,-2.75,9.5]]);
  assert.deepEqual(readFishSurfacePoint(mouth.positions,mouth.bodyPlacementVertex,model),
    [10.5,-4.75,7-2*Math.fround(.37)]);

  const shared=retainFishMouth(p,[4,1],1);
  assert.equal(shared.bodyPlacementVertex,1);
  assert.equal(shared.positions.length,6,'an existing lip serving as the body anchor needs no duplicate');
});

test('a live mesh reads the latest deformed lip, not the body anchor or the previous frame',()=>{
  const p=new Float32Array([0,0,0, -1.25,.625,.5, 0,0,0, .5,0,.25, 3.5,-.25,.125]);
  const mouth={positions:p,vertices:[4,1],bodyPlacementVertex:3};
  const before=readFishMouthPoints(mouth,model);
  p.set([3,-.125,.25],12);
  const after=readFishMouthPoints(mouth,model);
  assert.deepEqual(before,[[10.25,-4.5,0],[11,-2.75,9.5]]);
  assert.deepEqual(after,[[10.5,-4.25,1],[11,-2.75,9.5]]);
});

test('the actual whiting fight keeps the same lip on its changing draw buffer at either quality',()=>{
  const frame={stamina:.8,burst:.7,tailPhase:1.7,strikeBlend:0,looseLine:.02,rail:null};
  for(const near of [false,true]){
    const {views,mouth,caudal,pose,poseSurface}=buildFightingWhiting(near);
    const draw=views[0].data;
    assert.ok(mouth.positions===draw,'the tracker must read the same positions that are submitted');
    const lip=readFishMouthPoints(mouth,model);
    const tail=Array.from(caudal,i=>draw[3*i]);
    pose(3.1,.08,poseSurface(frame,3.1,.08));
    assert.notDeepEqual(Array.from(caudal,i=>draw[3*i]),tail,'the pose must actually move the tail');
    assert.deepEqual(readFishMouthPoints(mouth,model),lip,'the real mouth must stay at the anchor');
  }
});

test('flatfish keep both eyes above the disc and separate the blind chart at either quality',()=>{
  for(const [id,hand] of [['european-plaice',1],['japanese-flounder',-1]])for(const near of [false,true]){
    const {p,c,m,index,mouthVertex}=buildFlatfishSurface(id,near);
    const {anchors,eyes,skinLane}=landedFlatfishProfiles[id];
    const [x,y,z]=anchors.mouth;
    assert.deepEqual([...p.slice(3*mouthVertex,3*mouthVertex+3)],[hand*x,y,z].map(Math.fround));
    assert.ok(index.includes(mouthVertex));
    const eyePoints=[],pages=new Set();
    for(let j=0;j<m.length;j++){
      if(m[j]===3){
        assert.ok(p[3*j+1]>0,'eye on blind face');
        eyePoints.push([p[3*j],p[3*j+2]]);
      }else if(m[j]===skinLane){
        const ocular=c[3*j+1]<1.5;
        pages.add(ocular);
        if(p[3*j+2]<.49)assert.ok((ocular?1:-1)*p[3*j+1]>-1e-6);
      }
    }
    assert.equal(pages.size,2);
    for(const [lateral,back] of eyes)
      assert.ok(eyePoints.some(([a,b])=>Math.hypot(a-hand*lateral,b-(.5-back))<1e-6));
  }
});
