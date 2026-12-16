// A tower foot is on surveyed rock. Its chart mark is the safe approach in water.
const northernTowers=[
  {sea:'rose-swell',owner:'charted-red-coast-0',name:'回帆海盆灯塔',x:-268598,z:47565,water:[-268414,47785],signal:'S',period:6,state:'lit'},
  {sea:'star-tide',owner:'charted-basalt-chain-0',name:'星潮海灯塔',x:-266832,z:59430,water:[-266938,59203],signal:'SL',period:8,state:'lit'},
  {sea:'squall-passage',owner:'charted-basalt-chain-3',name:'风暴海峡灯塔废墟',x:-263025,z:61822,water:[-262919,61594],signal:'LSS',period:11,state:'ruin'},
  {sea:'lantern-gyre',owner:'charted-wind-chain-0',name:'南回海盆灯塔',x:-289103,z:48295,water:[-289214,48020],signal:'LS',period:8,state:'lit'},
  {sea:'flying-fish',owner:'charted-wind-chain-1',name:'长屿水道灯塔',x:-287826,z:49789,water:[-288107,49838],signal:'SSL',period:10,state:'lit'},
  {sea:'verdant-atoll',owner:'charted-verdant-grove-1',name:'浮翠环礁灯塔',x:-294453,z:54281,water:[-294497,54035],signal:'SSSS',period:11,state:'lit'},
  {sea:'polar-drift',owner:'charted-twin-ridge-glacier',name:'北冕冰缘灯塔',x:-279182,z:70207,water:[-279275,70007],signal:'SS',period:9,state:'unlit'},
];

const flashWords={S:'短闪',L:'长闪'};
const northernLighthouseMarks=northernTowers.map(({sea,name,water:[x,z],signal,period,state})=>{
  const light=Array.from(signal,flash=>flashWords[flash]).join('、')+'（'+period+' 秒一组）';
  const status=state==='ruin'?'废墟不发光。旧灯质：':state==='unlit'?'目前未点亮。灯质：':'灯质：';
  return {id:sea+'-lighthouse',kind:'sounding',symbol:'lighthouse',x,z,R:8,radius:12,name,
    description:status+light+'。航标在塔外水面。'};
});

export { northernLighthouseMarks, northernTowers };
