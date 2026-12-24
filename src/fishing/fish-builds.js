/* How each fish is put together. Lengths are fractions of the recorded length, nose at z=.5.
   form: half width, half depth, half height of the tail fan, depth of its fork (negative is a rounded tail).
   over / under: fins along the back and the belly as [kind, front, rear, height].
   mark: flank pattern in the fishing shader. fin: colour of the fins where it is not that of the back. */
const families={
  silver:{form:[.067,.113,.117,.074],over:[['web',.170,-.045,.080],['soft',-.050,-.232,.050]],under:[['soft',-.075,-.235,.048]],pelvic:-.02},
  bass:{form:[.081,.136,.145,.040],profile:'deep',over:[['spiny',.170,-.045,.082],['soft',-.050,-.232,.066]],under:[['soft',-.075,-.235,.062]],mark:4},
  bream:{form:[.077,.174,.146,.074],over:[['spiny',.170,-.045,.082],['soft',-.050,-.232,.066]],under:[['soft',-.075,-.235,.062]],mark:2},
  grouper:{form:[.104,.150,.155,.008],profile:'deep',over:[['spiny',.170,-.045,.082],['soft',-.050,-.232,.066]],under:[['soft',-.075,-.235,.062]],eyeAt:.347,mark:4},
  gurnard:{form:[.079,.110,.119,.051],profile:'gurnard',over:[['web',.170,-.045,.080],['soft',-.050,-.232,.050]],under:[['soft',-.075,-.235,.048]],mark:4},
  flying:{form:[.052,.084,.119,.073],over:[['web',.170,-.045,.080],['soft',-.050,-.232,.050]],under:[['soft',-.075,-.235,.048]],pelvic:-.02},
  mackerel:{form:[.063,.092,.128,.080],over:[['crest',.165,-.03,.078],['blade',-.055,-.165,.046]],under:[['blade',-.055,-.165,.046]],finlets:6,mark:1},
  tuna:{form:[.084,.122,.158,.108],over:[['crest',.165,-.03,.078],['blade',-.055,-.165,.080]],under:[['blade',-.055,-.165,.080]],finlets:6,pectoral:.21},
  mahi:{form:[.071,.136,.159,.094],profile:'mahi',over:[['mane',.37,-.29,.095]],under:[['soft',.02,-.28,.045]],eyeAt:.375,mark:3},
  pike:{form:[.059,.081,.122,.079],over:[['peak',.104,-.076,.068],['soft',-.154,-.28,.046]],under:[['soft',-.13,-.27,.05]],pelvic:-.02},
  cod:{form:[.077,.119,.106,.027],over:[['lobe',.215,.043,.073],['lobe',.015,-.142,.062],['lobe',-.158,-.27,.043]],
    under:[['lobe',.043,-.143,.045],['lobe',-.166,-.27,.036]],pelvic:.215},
  needle:{form:[.027,.044,.066,.036],over:[['peak',-.156,-.336,.042]],under:[['soft',-.15,-.27,.038]],pelvic:0,pectoral:.085,eye:.019},
  ribbon:{form:[.020,.087,.031,.014],profile:'ribbon',over:[['ribbon',.29,-.42,.034]],pelvic:0,pectoral:.085,mark:10},
  marlin:{form:[.068,.119,.152,.110],over:[['bill',.29,-.22,.144]],pelvic:0,pectoral:.25,mark:7},
  swordfish:{form:[.078,.144,.159,.112],over:[['peak',.244,.064,.18],['soft',-.154,-.28,.046]],under:[['soft',-.13,-.27,.05]],pelvic:0,pectoral:.25},
  flatfish:{form:[.186,.064,.079,0],mark:9},
  eel:{form:[.041,.039,0,0]}
};

// Builds that several relatives share.
const herring={form:[.050,.088,.118,.092],snout:.35,over:[['soft',.085,-.055,.068]],under:[['soft',-.165,-.275,.026]],pelvic:-.005,pectoral:.115};
const scad={form:[.058,.098,.120,.086],over:[['spiny',.165,.035,.062],['falcate',.025,-.255,.050]],under:[['falcate',-.025,-.255,.044]],pelvic:.11,scutes:true};
const jack={form:[.070,.150,.150,.112],profile:'steep',over:[['spiny',.140,.045,.040],['falcate',.030,-.262,.115]],under:[['falcate',-.015,-.262,.105]],finlets:0,pelvic:.105,pectoral:.235,scutes:true,mark:0};
const amberjack={form:[.072,.118,.142,.102],over:[['spiny',.165,.065,.034],['falcate',.050,-.262,.072]],under:[['falcate',-.070,-.262,.052]],finlets:0,pectoral:.13,mark:0};
const bonito={form:[.068,.106,.142,.096],over:[['low',.205,-.030,.056],['blade',-.040,-.130,.052]],under:[['blade',-.070,-.155,.048]],finlets:7,pectoral:.115,mark:14};
const pomfret={form:[.062,.188,.176,.108],profile:'disc',over:[['falcate',.130,-.262,.125]],under:[['falcate',.060,-.262,.115]],pelvic:0,pectoral:.235,eye:.026,mark:0};
const croaker={form:[.074,.122,.105,-.028],snout:1.7,over:[['spiny',.190,.030,.074],['low',.020,-.255,.044]],under:[['soft',-.105,-.200,.050]],eyeAt:.376,mark:0};
const snapper={form:[.074,.140,.138,.048],over:[['spiny',.190,-.040,.066],['round',-.040,-.215,.062]],under:[['round',-.090,-.215,.066]],pectoral:.19,mark:0};
const slope={form:[.070,.116,.150,.100],over:[['spiny',.180,-.040,.052],['soft',-.040,-.225,.046]],under:[['soft',-.105,-.225,.046]],pectoral:.19,eye:.026,mark:0};
const redfish={over:[['spiny',.205,-.055,.078],['round',-.055,-.215,.066]],under:[['round',-.100,-.205,.066]],eye:.029,mark:0};
const seabream={over:[['spiny',.195,-.050,.066],['soft',-.050,-.235,.046]],under:[['soft',-.095,-.235,.044]],pectoral:.21,mark:0};
const goat={form:[.062,.104,.120,.080],profile:'gurnard',snout:1.9,over:[['spiny',.165,.050,.082],['soft',-.050,-.165,.048]],under:[['soft',-.065,-.170,.046]],pelvic:.11,pectoral:.125,barbels:'goat',mark:14};
const oil={over:[['low',.215,-.020,.026],['soft',-.050,-.180,.050]],under:[['soft',-.070,-.185,.048]],eye:.026,mark:0};
const trout={form:[.062,.098,.116,.026],over:[['soft',.055,-.055,.066],['soft',-.200,-.235,.020]],under:[['soft',-.110,-.200,.048]],finlets:0,pelvic:-.035,pectoral:.115,mark:6};

const builds={
  // Shoaling silver fish.
  sardine:{...herring,mark:15}, 'atlantic-herring':herring, 'patagonian-sprat':{...herring,form:[.044,.096,.116,.088]},
  'silver-stripe-round-herring':{...herring,form:[.050,.074,.112,.088]}, capelin:{...trout,form:[.044,.068,.106,.074],mark:0},
  'japanese-anchovy':{...herring,form:[.046,.072,.110,.084],snout:-.9,eye:.026,eyeAt:.408},
  'gizzard-shad':{...herring,form:[.048,.142,.124,.094],over:[['falcate',.095,-.060,.082]],under:[['soft',-.140,-.285,.030]]},
  scad, 'bigeye-scad':{...scad,eye:.032},
  fusilier:{form:[.066,.122,.136,.104],over:[['low',.180,-.245,.044]],under:[['low',-.060,-.245,.038]],pelvic:.09,mark:14,fin:'#c9ad43'},
  'flathead-mullet':{form:[.078,.104,.124,.062],profile:'gurnard',over:[['spiny',.080,.010,.062],['soft',-.120,-.200,.056]],under:[['soft',-.115,-.205,.052]],pelvic:.06,pectoral:.115,mark:14},
  'japanese-goatfish':goat, 'striped-goatfish':goat,
  'striped-cardinalfish':{form:[.066,.130,.120,.030],profile:'deep',over:[['spiny',.170,.055,.074],['soft',.015,-.115,.080]],under:[['soft',-.005,-.115,.070]],pelvic:.12,eye:.034,mark:14},
  bonefish:{form:[.062,.092,.128,.100],snout:1.9,over:[['falcate',.075,-.050,.088]],under:[['soft',-.225,-.270,.036]],pelvic:-.035,pectoral:.115},

  // Coast and reef.
  'spotted-bass':{form:[.070,.110,.128,.040],over:[['spiny',.170,-.030,.076],['soft',-.050,-.205,.060]],under:[['soft',-.100,-.195,.056]]},
  'striped-bass':{form:[.076,.122,.132,.044],over:[['spiny',.175,.005,.076],['soft',-.025,-.185,.066]],under:[['soft',-.090,-.190,.060]],mark:14},
  'fat-greenling':{form:[.076,.124,.112,.004],over:[['low',.225,-.265,.058]],under:[['low',.000,-.265,.044]],eye:.019},
  'asian-sheepshead-wrasse':{form:[.082,.158,.120,.002],profile:'mahi',over:[['low',.225,-.262,.060]],under:[['round',-.070,-.250,.058]],eye:.016,mark:0},
  'spear-goby':{form:[.066,.072,.096,-.052],profile:'tadpole',over:[['spiny',.175,.075,.058],['low',.050,-.250,.048]],under:[['low',-.010,-.250,.040]],pelvic:.20,pectoral:.13,eye:.018,eyeAt:.385},
  'miiuy-croaker':croaker, meagre:{...croaker,form:[.076,.118,.112,-.006]}, 'white-croaker':{...croaker,form:[.076,.138,.108,-.020]},
  'threeline-grunt':{...snapper,snout:1.5,mark:14}, 'crescent-sweetlips':{form:[.078,.164,.124,.012],snout:1.9,over:[['spiny',.195,-.040,.084],['round',-.040,-.235,.062]],under:[['round',-.100,-.205,.060]],mark:2,fin:'#a49a52'},
  'red-tilefish':{form:[.074,.124,.122,.014],profile:'mahi',over:[['low',.215,-.262,.056]],under:[['low',-.040,-.262,.046]],eyeAt:.392,mark:0,fin:'#c79a4c'},
  bluefish:{form:[.066,.124,.144,.078],over:[['spiny',.150,.030,.038],['falcate',.015,-.262,.066]],under:[['falcate',-.040,-.262,.060]],mark:0},
  'mangrove-snapper':{...snapper,form:[.080,.142,.130,.010]}, 'red-bass':{...snapper,form:[.086,.166,.140,.022]}, 'crimson-snapper':{...snapper,form:[.076,.168,.138,.014]},
  'bluestripe-snapper':{...snapper,mark:14},
  'black-bream':{...seabream,mark:2}, 'yellowfin-seabream':{...seabream,mark:2,fin:'#bfa348'}, 'red-bream':seabream, 'threadfin-porgy':seabream, 'yellowback-seabream':{...seabream,form:[.074,.166,.144,.078]},
  'common-dentex':{...seabream,form:[.080,.158,.146,.076]}, 'thumbprint-emperor':{...seabream,form:[.078,.160,.142,.060],snout:1.6,mark:11},
  'threadfin-bream':{form:[.066,.112,.142,.104],over:[['low',.190,-.250,.056]],under:[['low',-.060,-.250,.042]],eye:.027,mark:0,fin:'#cfa24d'},
  'striped-knifejaw':{form:[.078,.190,.134,.020],profile:'disc',over:[['spiny',.170,-.045,.060],['falcate',-.045,-.245,.090]],under:[['falcate',-.075,-.240,.080]],eye:.020,mark:13},
  'japanese-silver-biddy':{form:[.066,.150,.136,.094],over:[['falcate',.175,-.245,.082]],under:[['soft',-.110,-.240,.036]],pectoral:.21,eye:.029,mark:0},
  filefish:{form:[.050,.150,.112,-.014],profile:'disc',over:[['spine',.292,.262,.135],['low',.005,-.268,.062]],under:[['low',-.005,-.268,.058]],pelvic:0,pectoral:.085,eyeAt:.300,eye:.020,mark:0},
  'oceanic-triggerfish':{form:[.066,.182,.142,.030],profile:'disc',over:[['spiny',.265,.150,.070],['falcate',.010,-.262,.130]],under:[['falcate',-.005,-.262,.125]],pelvic:0,pectoral:.095,eyeAt:.292,eye:.018,mark:0},
  'marbled-rockfish':{...redfish,form:[.090,.142,.126,-.012],eye:.026,mark:4}, 'black-rockfish':{...redfish,form:[.086,.150,.126,.004]},
  'giant-grouper':{form:[.116,.158,.132,-.034],over:[['spiny',.180,-.045,.056],['round',-.050,-.240,.074]],under:[['round',-.090,-.230,.070]],eye:.016},
  'honeycomb-grouper':{over:[['spiny',.180,-.045,.062],['round',-.050,-.235,.066]],under:[['round',-.090,-.225,.064]],form:[.092,.136,.124,-.030]},
  grouper:{form:[.096,.146,.128,-.026],over:[['spiny',.180,-.045,.064],['round',-.050,-.235,.066]],under:[['round',-.090,-.225,.064]]},
  'leopard-coralgrouper':{form:[.078,.126,.136,.022],over:[['spiny',.170,-.030,.048],['falcate',-.035,-.225,.070]],under:[['falcate',-.090,-.215,.068]],mark:6},
  tripletail:{form:[.078,.186,.112,-.026],over:[['spiny',.170,-.050,.064],['round',-.050,-.290,.112]],under:[['round',-.090,-.290,.108]],eyeAt:.396,eye:.017,mark:0},
  'atlantic-wolffish':{form:[.078,.104,.070,-.016],profile:'tadpole',over:[['low',.270,-.300,.062]],under:[['low',.040,-.300,.038]],pelvic:0,pectoral:.19,eye:.016,eyeAt:.398,mark:2},
  'bartail-flathead':{form:[.092,.062,.092,.002],profile:'tadpole',over:[['spiny',.165,.045,.066],['low',.015,-.240,.050]],under:[['low',.005,-.240,.040]],pelvic:.20,eye:.018,eyeAt:.372,mark:2},
  'shorthorn-sculpin':{form:[.112,.104,.092,-.020],profile:'tadpole',over:[['spiny',.190,.035,.070],['round',.010,-.215,.076]],under:[['round',-.020,-.205,.058]],pelvic:.19,eyeAt:.360,mark:4},

  // Open water.
  mackerel:{over:[['crest',.165,.020,.074],['blade',-.075,-.165,.044]]}, 'atlantic-mackerel':{form:[.060,.084,.122,.084],over:[['crest',.165,.045,.070],['blade',-.085,-.165,.040]]},
  'star-trevally':{...jack,form:[.066,.142,.142,.104],mark:6}, yellowtail:{...amberjack,form:[.070,.106,.138,.098],fin:'#a9974c'},
  'rainbow-runner':{...amberjack,form:[.060,.092,.140,.108],finlets:1,mark:14}, pilotfish:{...amberjack,form:[.066,.106,.134,.088],mark:16},
  'round-scad':{...scad,form:[.056,.078,.116,.086]}, 'mackerel-scad':{...scad,form:[.054,.080,.118,.088],finlets:1}, 'redtail-scad':{...scad,form:[.056,.084,.120,.090],fin:'#a8584a'},
  'arctic-char':trout,
  'greater-amberjack':amberjack, 'almaco-jack':{...amberjack,form:[.074,.140,.150,.110],over:[['spiny',.165,.065,.036],['falcate',.050,-.262,.110]],under:[['falcate',-.060,-.262,.080]]},
  'giant-trevally':{...jack,form:[.080,.162,.154,.112]}, 'bigeye-trevally':{...jack,form:[.072,.142,.146,.108],eye:.031}, 'bluefin-trevally':{...jack,form:[.070,.140,.150,.112],mark:6,fin:'#2f7ea6'},
  skipjack:{over:[['crest',.165,-.02,.070],['blade',-.045,-.125,.050]],under:[['blade',-.065,-.145,.048]],finlets:7,pectoral:.13,mark:5},
  albacore:{form:[.088,.124,.150,.104],pectoral:.37}, 'bigeye-tuna':{form:[.094,.138,.156,.108],pectoral:.27,eye:.029,finlets:7},
  yellowfin:{over:[['crest',.165,-.03,.070],['blade',-.055,-.165,.150]],under:[['blade',-.055,-.165,.150]],finlets:7,pectoral:.25,fin:'#d0aa35'},
  'longtail-tuna':{form:[.074,.104,.146,.106],finlets:7}, 'oriental-bonito':bonito, 'atlantic-bonito':{...bonito,form:[.066,.100,.140,.094]},
  'frigate-tuna':{form:[.076,.102,.132,.092],over:[['crest',.165,.060,.066],['blade',-.075,-.145,.040]],under:[['blade',-.095,-.160,.038]],finlets:7,pectoral:.105,mark:1},
  'pompano-dolphinfish':{form:[.070,.152,.146,.086],over:[['mane',.35,-.29,.082]],eyeAt:.362},
  'silver-pomfret':pomfret, 'pacific-pomfret':{...pomfret,form:[.064,.166,.170,.106]}, 'atlantic-pomfret':pomfret,
  sailfish:{over:[['sail',.29,-.17,.250]],form:[.056,.096,.152,.114]}, 'striped-marlin':{form:[.062,.110,.154,.114],over:[['bill',.29,-.22,.176]]},
  'black-marlin':{form:[.076,.132,.156,.112],over:[['bill',.29,-.22,.108]],mark:0}, 'blue-marlin':{over:[['bill',.29,-.22,.134]]},
  wahoo:{over:[['low',.215,-.050,.040],['blade',-.070,-.145,.046]],under:[['blade',-.080,-.155,.044]],finlets:7,pectoral:.10,mark:7},
  'japanese-spanish-mackerel':{form:[.054,.090,.140,.100],over:[['low',.205,-.030,.040],['blade',-.045,-.135,.058]],under:[['blade',-.055,-.145,.056]],finlets:7,pectoral:.11,mark:4},
  'japanese-barracuda':{form:[.050,.066,.118,.078],over:[['spiny',.080,.010,.056],['soft',-.140,-.215,.052]],under:[['soft',-.145,-.220,.050]],pelvic:.06,mark:0},
  'great-barracuda':{form:[.054,.076,.132,.076],over:[['spiny',.080,.010,.058],['soft',-.130,-.215,.064]],under:[['soft',-.135,-.220,.060]],pelvic:.06,mark:6},
  cobia:{form:[.078,.088,.128,.080],profile:'gurnard',over:[['spiny',.170,.075,.020],['falcate',.060,-.255,.074]],under:[['falcate',-.050,-.255,.052]],pelvic:.12,pectoral:.17,eye:.017,mark:14},

  // Cold and deep water.
  'polar-cod':{form:[.062,.086,.096,.046],eye:.028}, 'southern-blue-whiting':{form:[.056,.082,.100,.036],over:[['lobe',.170,.075,.060],['lobe',.040,-.055,.054],['lobe',-.150,-.265,.044]],eye:.028},
  tusk:{form:[.082,.116,.084,-.036],over:[['low',.215,-.290,.052]],under:[['low',.030,-.290,.042]],eye:.021},
  ling:{form:[.060,.072,.070,-.024],over:[['lobe',.215,.110,.050],['low',.095,-.290,.044]],under:[['low',.020,-.290,.038]],eye:.018},
  'patagonian-toothfish':{form:[.082,.094,.108,.004],profile:'gurnard',over:[['spiny',.205,.110,.046],['low',.085,-.262,.056]],under:[['low',.020,-.262,.046]],pelvic:.20,pectoral:.18},
  'bald-notothen':{form:[.068,.092,.104,.024],over:[['spiny',.205,.120,.040],['low',.095,-.262,.052]],under:[['low',.020,-.262,.044]],pelvic:.21,pectoral:.17,mark:0},
  sablefish:{form:[.066,.090,.114,.040],over:[['spiny',.170,.010,.052],['soft',-.095,-.205,.046]],under:[['soft',-.105,-.210,.042]],eye:.021,mark:0},
  'european-hake':{form:[.062,.080,.094,.010],over:[['lobe',.205,.105,.062],['low',.085,-.262,.048]],under:[['low',.000,-.262,.044]],pelvic:.17,pectoral:.16,mark:0},
  lanternbelly:{form:[.070,.128,.118,.038],over:[['spiny',.170,.045,.070],['soft',.005,-.140,.068]],under:[['soft',-.020,-.140,.060]],eye:.034,mark:0},
  'red-bigeye':{form:[.070,.158,.130,.006],over:[['low',.215,-.235,.076]],under:[['low',.030,-.235,.070]],eye:.044,eyeAt:.352,pelvicSize:.155,mark:0},
  'splendid-alfonsino':{form:[.072,.150,.162,.108],over:[['falcate',.090,-.080,.105]],under:[['falcate',-.030,-.265,.076]],eye:.044,eyeAt:.352,pectoral:.20,mark:0},
  pineconefish:{form:[.092,.186,.106,.030],profile:'disc',over:[['spine',.180,.150,.090],['spine',.120,.090,.090],['soft',-.060,-.200,.052]],under:[['soft',-.115,-.200,.046]],eye:.031,mark:18},
  bluenose:{form:[.082,.146,.134,.022],profile:'mahi',over:[['spiny',.175,.030,.044],['round',.020,-.225,.066]],under:[['round',-.090,-.215,.060]],pectoral:.21,eye:.028,mark:0},
  wreckfish:{form:[.102,.158,.128,-.010],over:[['spiny',.190,-.035,.058],['round',-.035,-.205,.070]],under:[['round',-.095,-.200,.062]],mark:0},
  'snowy-grouper':{form:[.096,.154,.132,-.004],over:[['spiny',.180,-.045,.062],['round',-.050,-.235,.064]],under:[['round',-.090,-.225,.062]],mark:6},
  'blackbelly-rosefish':{...redfish,form:[.086,.134,.124,.004],eye:.036},
  'blackthroat-seaperch':{form:[.070,.134,.130,.030],over:[['spiny',.170,.005,.074],['soft',-.010,-.180,.058]],under:[['soft',-.085,-.175,.052]],eye:.034,mark:0},
  'ruby-snapper':slope, 'crimson-jobfish':{...slope,form:[.070,.126,.146,.084]}, 'flame-snapper':{...slope,form:[.064,.106,.176,.122]},
  oilfish:{...oil,form:[.060,.092,.128,.084],finlets:2}, escolar:{...oil,form:[.064,.092,.128,.082],finlets:5},
  'longnose-lancetfish':{form:[.036,.058,.108,.076],over:[['sail',.250,-.200,.190]],under:[['soft',-.225,-.285,.040]],pelvic:.02,pectoral:.13,mark:0},
  'shortsnout-tonguesole':{form:[.098,.044,.020,0]}, 'pacific-halibut':{form:[.150,.062,.092,0]}, 'greenland-halibut':{form:[.140,.060,.084,0]}
};
for(const id of ['haddock','greenland-cod','polar-cod','tusk','ling'])builds[id]={...builds[id],barbels:'chin'};
builds.haddock.mark=11; builds.saithe={mark:12};

const known=new Map();
/** Everything the hull of this species needs, with the family filled in. */
export function fishBuild({id,shape}) {
  let build=known.get(id);
  if(!build){
    build={profile:'silver',snout:1,under:[],pelvic:.105,pelvicSize:.095,pectoral:.165,eye:.0225,eyeAt:.361,finlets:0,mark:0,...families[shape],...builds[id]};
    known.set(id,build);
  }
  return build;
}
