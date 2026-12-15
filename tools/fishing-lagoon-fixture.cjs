'use strict';
// Preserve the original overlap at White Sand for the picker tests. The real
// survey no longer guarantees an occupied cell in every casting lane.
module.exports=function lagoonSchools() {
  const {FishingEcology}=require('../src/fishing/school-ecology.js');
  const {fishingGroundAt,schoolProfile}=require('../src/fishing/grounds-and-gear.js');
  return [[-69354,15081,false],[-69356,15082,true],[-69351,15081,false]].map(([x,z,hunting])=>{
    const s=FishingEcology.localCell(x,z);
    return Object.assign(s,schoolProfile(fishingGroundAt(s).id,s.seed,hunting,Boolean(s.seed&1)));
  });
};
