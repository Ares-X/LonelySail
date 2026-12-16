// Cut once, at the decoded bank's sample rate. All contacts come from the
// same bank so a slow download cannot change which layers a cue contains.
export function shapeFoley(ctx, bank) {
  const rate=ctx.sampleRate, takes={...bank};
  // A layer is a short region of a take. Fade the cut, not the recorded
  // attack. Interpolate at fractional speeds so the rope can run out slowly.
  function mix(name, seconds, draw) {
    const buffer=ctx.createBuffer(1,Math.round(seconds*rate),rate);
    const out=buffer.getChannelData(0);
    draw((key, at, gain, speed=1, from=0, span=seconds, cutoff=0)=>{
      const source=takes[key].getChannelData(0);
      const start=Math.round(at*rate), offset=from*rate;
      const count=Math.min(out.length-start,Math.round(span*rate),Math.floor((source.length-1-offset)/speed));
      const damping=cutoff ? 1-Math.exp(-2*Math.PI*cutoff/rate) : 1;
      let filtered=0;
      for(let i=0;i<count;i++){
        const x=offset+i*speed, j=Math.floor(x);
        const value=source[j]+(source[j+1]-source[j])*(x-j);
        filtered+=damping*(value-filtered);
        out[start+i]+=gain*filtered*Math.min(1,i/(rate*.001),(count-i)/(rate*.016));
      }
    });
    let peak=0;
    for(const x of out)peak=Math.max(peak,Math.abs(x));
    if(peak>.94)for(let i=0;i<out.length;i++)out[i]*=.94/peak;
    bank[name]=buffer;
  }
  if(bank.sailFill){
    // Short slips in the same joint, broken up by the change in load.
    mix('creakSoft',.35,add=>{
      add('creakSoft',0,.64,1.37,.036,.097);
      add('creakSoft',.085,.54,1.16,.314,.062);
      add('creakSoft',.16,.37,1.06,.414,.12);
    });
    mix('creakLoad',.48,add=>{
      add('creakLoad',0,.60,1.08,.037,.177);
      add('creakSoft',.07,.46,1.44,.326,.087);
      add('creakLoad',.16,.50,1.24,.286,.118);
      add('creakLoad',.263,.42,.91,.53,.163);
      add('sailFill',.186,.21,.56,.083,.19,1050);
    });
    // The belly takes the wind first, then the leech snaps taut.
    mix('sailFill',.55,add=>{
      add('sailFlutter',0,.83,.69);
      add('sailFill',.139,.70,.90);
    });
    // Leave a broken wash behind the short impact.
    mix('heavySplash',1.19,add=>{
      add('lightSplash',0,.78,.74);
      add('heavySplash',.063,.54);
      add('lightSplash',.29,.38,.92,.088);
      add('lightSplash',.49,.17,.65,.13);
    });
  }
  if(bank.anchorRaise){
    // Two pulls of the chain across the roller, runoff, then the shank
    // lands on the timber. Avoid the long high squeal of the uncut take.
    mix('anchorRaise',1.54,add=>{
      add('deckWater',0,.48,.94,.76,.68);
      add('anchorDrop',.095,.62,.81,.064,.33);
      add('anchorDrop',.53,.69,.93,0,.37);
      add('cabinCup',.755,.23,.62,0,.32);
      add('anchorRaise',.77,.82,1,.79);
      add('reboard',.64,.39,1.11,.49);
    });
    mix('reboard',1.32,add=>{
      add('deckWater',0,.55,.88,2.53,.64);
      add('reboard',.085,.9);
    });
    mix('campLog',.83,add=>{
      add('campLog',0,.89,.85);
      add('campFire',.105,.40,1.13,.18,.62);
    });
  }
  if(!bank.quayWater)return;
  // A short pull ends on the cleat. A line being eased runs on after the
  // first movement. Use separate stretches of fibre rather than pitched hiss.
  for(const [i,v] of ['A','B','C'].entries()){
    mix('rigHaul'+v,.44,add=>{
      add('campSandStepA',0,.33,.77+i*.09,.035,.23,2050);
      add('rigHaul'+v,.046,.89,.92);
    });
    const key='deckStepWet'+v;
    mix(key,.415,add=>{
      add(key,0,.91);
      add('quayWater',.031,.30,1.28,1.1+i*1.15,.27);
    });
  }
  for(const [i,v] of ['A','B'].entries()){
    mix('rigEase'+v,.46,add=>{
      add('rigEase'+v,0,.65,.97);
      add('campSandStep'+v,.045,.36,.95,0,.39,2930);
    });
    mix('moorRelease'+v,.94,add=>{
      add('rigEase'+v,0,.86,.75);
      add('campSandStep'+v,.023,.50,.65,0,.55,2100);
      add('rigHaul'+v,.39,.52,.84);
      add('quayWater',.49,.22,1.12,2.1,.41);
    });
    // The plank shifts in small jerks, then seats against its support.
    mix('quayWood'+v,i ? .81 : .61,add=>{
      const plank='quayWood'+v;
      add('deckStepDry'+v,0,.32,.65);
      add(plank,.016,.36,.67,.043,.089,1420);
      add(plank,.097,.28,.64,.157,i ? .19 : .105,1060);
      if(i)add(plank,.28,.29,.51,.56,.17,1160);
      add('deckStepDryC',i ? .39 : .183,.49,.71);
    });
    mix('campDryStep'+v,.45,add=>{
      add('deckStepDry'+v,0,.39,.89);
      add('campDryStep'+v,.031,.78);
    });
    mix('campSandStep'+v,.49,add=>{
      add('deckStepWet'+v,0,.48,.79);
      add('campSandStep'+v,.032,.58,.93);
    });
  }
  mix('campIgnite',1.05,add=>{
    add('campIgnite',0,.92);
    add('campDryStepB',.16,.22,.78);
    add('campLogB',.32,.38,1.1);
  });
}
