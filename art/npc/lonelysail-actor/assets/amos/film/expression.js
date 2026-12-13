// Local expression changes compose with the actor's body, pitch and blink.
// A hold can be sampled in any order. No state depends on the previous frame.
export const moods={
  calm:{gaze:-.65,gazeY:.88,alert:.19,lower:.32,press:.39,lids:.08,slant:.38},
  avert:{gaze:2.88,gazeY:1.88,alert:.27,lower:.71,press:1,lids:.15,slant:-.67},
  tired:{gaze:.12,gazeY:2.04,alert:.06,lower:.08,press:.07,lids:.39,slant:.64}
};
export function express(pose,name,amount=1){
 const target=moods[name];
 if(!target)throw Error('Unknown expression '+name);
 const s={...pose,face:{...pose.face}};
 const mix=(a,b)=>a+amount*(b-a);
 for(const key of ['gaze','gazeY'])s[key]=mix(pose[key],target[key]);
 for(const key of ['alert','lower','press','slant'])s.face[key]=mix(pose.face[key]??0,target[key]);
 s.blink=pose.blink+(1-pose.blink)*amount*target.lids;
 return s;
}
