// These IDs are the existing shared WGSL and paper recipes, not species IDs.
export const fishSkinRecipe={
  plain:0,wavyBack:1,flankBars:2,blueSpots:3,mottledSpots:4,bellyBands:5,
  coolSpots:6,looseBars:7,angledBars:8,flatMottle:9,ribbonSilver:10,
  shoulderMark:11,paleLateral:12,broadBars:13,edgedFlankBlotch:14,goldenBackBlotches:15
};

// The existing model and the generated landing model share these pigments.
export const sparidPaint={
  blackBream:{palette:['#2d3a3d','#697a7d','#b7beb4','#3d4948','#354042','#53605c','#776858']},
  yellowfinBream:{palette:['#384240','#87918a','#c5c6ad','#535c54','#424b46','#696f63','#948750'],
    lowerFin:{colour:'#bba45b',paired:.3264,tail:.68,anal:.62}},
  redBream:{palette:['#914e48','#bd7770','#e9cec0','#9f6c66','#734948','#9e6059','#bc7771'],
    caudalMargin:{colour:'#c5cfcb',strength:.25}},
};
// Red form is Lepidotrigla-inspired, not a species claim; neither fish has a blue fringe.
export const gurnardPectoral={
  'striped-goatfish':{root:'#76664c',web:'#a09174',lower:'#b4aa8d',stockFan:true,freeRays:0},
  gurnard:{root:'#844c41',web:'#a96554',lower:'#c2a18a',stockFan:true},
  'grey-gurnard':{root:'#625d50',web:'#746f62',lower:'#9c927c',stockFan:true},
  'bartail-flathead':{root:'#685b42',web:'#806747',lower:'#b19468',stockFan:true,freeRays:0},
  'shorthorn-sculpin':{root:'#56483a',web:'#74634b',lower:'#a28b65',stockFan:true,freeRays:0},
};

// Decapterus shares two principal dorsals and one finlet above and below the wrist.
const decapterusStockMedianFins=[
  [1,.131,[[.22,-.004],[.19648,.043],[.17296,.086],[.14944,.077],[.11584,.051],
        [.0856,.021],[.052,-.004]]],
  [1,-.151,[[.027,-.004],[.0118,.0265],[-.0034,.057],[-.02468,.0565],[-.04596,.056],
        [-.07332,.0475],[-.10068,.039],[-.16452,.024],[-.19644,.019],[-.22836,.014],
        [-.277,-.004]]],
  [-1,-.145,[[-.019,-.004],[-.05845,.041],[-.08738,.048],[-.13998,.034],[-.18995,.024],
        [-.24518,.013],[-.282,-.004]]],
  [1,-.331,[[-.324,-.004],[-.33361,.018],[-.342,-.004]]],
  [-1,-.333,[[-.326,-.004],[-.33491,.016],[-.342,-.004]]],
];

// Pigment on the free upper part of the stock first dorsal, not the roots or the other fins.
export const stockFirstDorsalMark={
  'striped-goatfish':{colour:'#302623',station:.29,span:.36,height:.075,width:.027,gain:.92},
  'grey-gurnard':{colour:'#252829',station:.54,span:.20,height:.061,width:.031,gain:.86},
};

const goatfishChin={curve:[[-.030,-.048],[-.061,-.139]],radius:.0044,splay:.019};

const stockNonSpinyFirstDorsal=[1,0,[[.155,-.009],[.125,.086],[.114,.079],[.097,.081],[.086,.074],
  [.069,.076],[.058,.069],[.041,.071],[.03,.064],[.013,.066],
  [.002,.059],[-.015,.061],[-.026,.054],[-.043,.056],[-.054,.049],
  [-.103,-.006]],-.023];

// Render-only silhouette by the existing longitudinal station order.
// Brama pomfrets carry a single long, low dorsal with an anterior lobe.
const bramaStockDorsal=[1,.018,[[.191,-.005],[.173,.032],[.153,.075],[.124,.103],
  [.099,.099],[.068,.070],[.020,.044],[-.027,.031],[-.087,.025],
  [-.147,.021],[-.194,.017],[-.231,.012],[-.264,.007],[-.288,-.005]]];

export const fishBodySilhouette={
  'japanese-goatfish':{chinBarbels:{...goatfishChin,ring:8}},
  'striped-goatfish':{chinBarbels:{...goatfishChin,ring:9}},
  // Sardine: one midbody dorsal and a short aft anal, sampled from the landing profile.
  // Match the stock 36-face budget so the following attached parts keep their offsets.
  sardine:{
    medianFins:[
      [1,.036,[[.134,-.004],[.124358,.0205],[.114715,.045],[.104057,.0585],[.0934,.072],
            [.080205,.0695],[.06701,.067],[.041635,.0525],[.01626,.038],[-.0284,.021],
            [-.0487,.0085],[-.069,-.004]]],
      [-1,-.231,[[-.148,-.004],[-.16105,.012],[-.1741,.028],[-.2089,.032],[-.22891,.0255],
            [-.24892,.019],[-.29068,.01],[-.322,-.004]]],
    ],
  },
  // Capelin: one mid-body soft dorsal, a separate anal and a low adipose fold.
  capelin:{
    medianFins:[
      [1,-.079,[[-.017,-.004],[-.034,.039],[-.053,.056],[-.074,.043],
        [-.095,.029],[-.116,.018],[-.136,.008],[-.149,-.004]]],
      [-1,-.243,[[-.157,-.004],[-.184,.027],[-.218,.036],[-.257,.027],
        [-.281,.019],[-.302,.012],[-.324,.005],[-.335,-.004]]],
      [1,-.333,[[-.284,-.004],[-.307,.009],[-.334,.015],[-.355,.013],[-.375,-.004]]],
    ],
  },
  // Bonefish: a triangular soft dorsal and a separate short anal set far aft.
  bonefish:{
    medianFins:[
      [1,-.041,[[.052,-.004],[.045,.023],[.035,.063],[.026,.088],[.009,.104],
        [-.012,.078],[-.031,.061],[-.052,.045],[-.070,.034],[-.091,.018],[-.106,.008],[-.120,-.004]]],
      [-1,-.282,[[-.231,-.004],[-.247,.025],[-.265,.034],[-.283,.027],
        [-.302,.017],[-.314,.012],[-.324,.005],[-.337,-.004]]],
    ],
  },
  // Japanese horse mackerel: a short spinous dorsal and a longer rear soft dorsal.
  // The two rims follow the already registered scad profile; keep the stock fin budget.
  scad:{
    medianFins:[
      [1,.131,[[.22,-.004],[.19648,.043],[.17296,.086],[.14944,.077],[.11584,.051],
            [.0856,.021],[.052,-.004]]],
      [1,-.196,[[.027,-.004],[.00915,.0265],[-.0087,.057],[-.03369,.0565],[-.05868,.056],
            [-.09081,.0475],[-.12294,.039],[-.160425,.0315],[-.19791,.024],[-.235395,.019],
            [-.27288,.014],[-.30144,.005],[-.33,-.004]]],
    ],
  },
  // Greenfin filefish: exposed first spine followed by opposing soft fins.
  filefish:{
    medianFins:[
      [1,.248,[[.252,-.004],[.245,.029],[.232,.092],[.222,.117],[.218,.107],[.227,.049],[.235,-.004]]],
      [1,-.134,[[-.006,-.004],[-.030,.058],[-.058,.101],[-.093,.105],[-.168,.070],[-.233,.030],[-.287,-.004]]],
      [-1,-.120,[[-.012,-.004],[-.039,.059],[-.070,.101],[-.101,.105],[-.153,.076],[-.202,.034],[-.248,-.004]]],
    ],
  },
  // Ocean triggerfish: three stepped front spines and opposed anterior-lobed membranes.
  'oceanic-triggerfish':{
    medianFins:[
      [1,.221,[[.239,-.004],[.221,.101],[.213,.046],[.199,.061],
        [.192,.025],[.173,.029],[.151,-.004]]],
      [1,-.041,[[.023,-.004],[-.001,.056],[-.042,.103],[-.089,.076],
        [-.151,.047],[-.228,.025],[-.302,-.004]]],
      [-1,-.105,[[-.034,-.004],[-.073,.058],[-.107,.084],[-.153,.058],
        [-.204,.044],[-.253,.023],[-.308,-.004]]],
    ],
  },
  'pacific-pomfret':{
    medianFins:[bramaStockDorsal],
  },
  'atlantic-pomfret':{
    medianFins:[bramaStockDorsal],
  },
  // Silver pomfret: a rounded crown and opposed anterior-lobed soft fins.
  'silver-pomfret':{
    upperDepth:[1,1,1,1.13,1.16,1.11,1,1,1,1,1],
    medianFins:[
      [1,.149,[[.221,-.004],[.167,.014],[.114,.033],[.066,.052],[.021,.054],
            [-.033,.042],[-.111,.031],[-.190,.022],[-.267,.011],[-.334,-.004]]],
      [-1,-.073,[[.205,-.004],[.107648,.023],[.064632,.045],[.025578,.071],[-.00725,.074],
            [-.042342,.054],[-.110828,.03],[-.17988,.021],[-.276666,.017],[-.334,-.004]]],
    ],
  },
  // Atlantic herring: one mid-body soft dorsal and a short aft anal.
  'atlantic-herring':{
    medianFins:[
      [1,-.055,[[.027,-.004],[.014,.022],[.003,.045],[-.016,.064],[-.029,.061],
        [-.049,.048],[-.080,.037],[-.105,.025],[-.128,.013],[-.151,-.004]]],
      [-1,-.255,[[-.205,-.004],[-.220,.014],[-.230,.029],[-.247,.039],[-.260,.034],
        [-.276,.027],[-.292,.021],[-.305,.013],[-.315,.007],[-.325,-.004]]],
    ],
  },
  // Japanese anchovy: a low crown, a short dorsal just aft of midbody and a separate anal.
  'japanese-anchovy':{
    upperDepth:[1,1,1,.91,.83,.84,1,1,1,1,1],
    medianFins:[
      [1,-.027,[[.055,-.004],[.046,.020],[.036,.043],[.021,.056],[.008,.058],
            [-.015,.046],[-.037,.032],[-.051,.022],[-.069,.014],[-.083,.009],
            [-.095,.004],[-.106,-.004]]],
      [-1,-.221,[[-.148,-.004],[-.172,.034],[-.201,.043],[-.226,.035],
            [-.249,.024],[-.273,.014],[-.291,.006],[-.305,-.004]]],
    ],
  },
  // Japanese silver-biddy: a tall front crest, a joined soft rear and a low anal.
  'japanese-silver-biddy':{
    medianFins:[
      [1,.006,[[.263,-.004],[.231,.020],[.200,.107],[.164,.088],[.095,.060],
            [.020,.036],[-.038,.023],[-.081,.041],[-.136,.043],
            [-.201,.031],[-.264,.014],[-.316,-.004]]],
      [-1,-.153,[[-.046,-.004],[-.071,.010],[-.098,.042],[-.126,.048],
            [-.168,.044],[-.214,.032],[-.269,.016],[-.305,-.004]]],
    ],
  },
  // Gizzard shad: a fuller shoulder, one soft dorsal and a low single anal fin.
  // Its fine trailing ray stays on the existing landing mesh.
  'gizzard-shad':{
    upperDepth:[1,1,1,1.09,1.22,1.24,1,1,1,1,1],
    medianFins:[
      [1,.052,[[.148,-.004],[.136,.022],[.115,.049],[.100,.090],[.086,.135],
            [.072,.123],[.053,.109],[.024,.085],[0,.064],[-.042,.038],[-.061,.020],[-.074,-.004]]],
      [-1,-.151,[[-.095,-.004],[-.109,.025],[-.129,.050],[-.159,.038],
            [-.175,.035],[-.210,.021],[-.247,.010],[-.280,-.004]]],
    ],
  },
  // Japanese round scad has one independent finlet above and one below the wrist.
  'round-scad':{
    medianFins:decapterusStockMedianFins,
    finletRows:[],
  },
  'redtail-scad':{
    medianFins:decapterusStockMedianFins,
    finletRows:[],
  },
  // Mackerel scad uses the same median fin plan on a lower shoulder.
  'mackerel-scad':{
    upperDepth:[1,1,.94,.88,.79,.80,1,1,1,1,1],
    medianFins:decapterusStockMedianFins,
    finletRows:[],
  },
  // Pacific chub-mackerel: the two narrow aft rings and only median fins.
  mackerel:{
    rearGirth:[.90,.94],
    medianFins:[
      [1,.173,[[.225,-.004],[.218,.012],[.209,.036],[.196,.054],[.184,.067],[.175,.060],
              [.164,.050],[.148,.043],[.131,.031],[.110,.018],[.094,.008],[.086,-.004]]],
      [1,-.095,[[-.041,-.005],[-.063,.024],[-.087,.031],[-.119,.017],[-.156,-.005]]],
      [-1,-.118,[[-.081,-.004],[-.100,.022],[-.121,.027],[-.145,.014],[-.171,-.004]]],
    ],
    finletRows:[[1,-.204],[-1,-.211]],
  },
  // Rainbow runner: short spiny dorsal, long soft dorsal, shorter anal and two isolated finlets.
  'rainbow-runner':{
    medianFins:[
      [1,.184,[[.213,-.004],[.211,.01],[.198,.009],[.196,.02],[.189,.019],
        [.182,.035],[.176,.024],[.167,.027],[.163,.02],[.152,.021],
        [.15,.014],[.131,.015],[.116,-.004]]],
      [1,.050,[[.110,-.004],[.083,.029],[.056,.058],[.022,.041],
        [-.068,.026],[-.154,.014],[-.231,-.003]]],
      [-1,-.087,[[-.019,-.004],[-.045,.039],[-.080,.025],[-.153,.014],[-.231,-.003]]],
      [1,-.253,[[-.239,-.002],[-.254,.014],[-.275,-.002]]],
      [-1,-.253,[[-.239,-.002],[-.256,.013],[-.275,-.002]]],
    ],
    finletRows:[],
  },
  // Atlantic mackerel: shorter first dorsal base and a longer gap before the second.
  'atlantic-mackerel': {
    medianFins:[
     [1,.174,[[.232,-.004],[.225,.010],[.215,.030],[.204,.049],[.193,.060],[.181,.058],
               [.168,.050],[.156,.040],[.145,.029],[.133,.017],[.121,.007],[.111,-.005]]],
     [1,-.117,[[-.071,-.005],[-.090,.023],[-.113,.029],[-.137,.017],[-.163,-.005]]],
     [-1,-.121,[[-.073,-.005],[-.092,.021],[-.117,.027],[-.142,.015],[-.170,-.005]]],
    ],
    finletRows:[[1,-.208],[-1,-.211]],
  },
  // Yellowtail amberjack: low first dorsal, continuous second dorsal, no finlets.
  yellowtail:{
    medianFins:[
      [1,0.156645,[[0.199287,-0.005562],[0.190944,0.008343],[0.178893,0.024102],[0.174258,0.019467],[0.166842,0.022248],
              [0.16128,0.015759],[0.152937,0.017613],[0.146448,0.011124],[0.139032,0.012978],[0.134397,0.007416],
              [0.126054,0.008343],[0.119565,-0.005562]]],
      [1,-0.051003,[[0.081558,-0.005562],[0.064872,0.025029],[0.049113,0.065817],[0.034281,0.091773],[0.018522,0.107532],
              [0.00369,0.099189],[-0.017631,0.067671],[-0.040806,0.043569],[-0.071397,0.029664],[-0.111258,0.022248],
              [-0.160389,0.015759],[-0.205812,0.012051],[-0.252162,0.007416],[-0.277191,0.004635],[-0.295731,-0.005562]]],
    ],
    finletRows:[],
  },
  // Flathead grey mullet: four short front spines and a separate soft dorsal.
  'flathead-mullet':{
    medianFins:[
      [1,.109,[[.137,-.006],[.130,.016],[.123,.070],[.116,.044],[.108,.060],[.100,.034],
              [.091,.046],[.081,.022],[.071,.029],[.052,.008],[.034,-.006]]],
      [1,-.213,[[-.146,-.005],[-.158,.014],[-.174,.035],[-.193,.047],[-.211,.038],
               [-.232,.026],[-.251,.016],[-.274,.008],[-.289,-.006]]],
    ],
  },
  // Redspotted grouper: a long single dorsal with a rounded soft rear lobe.
  grouper:{
    medianFins:[[1,.149,[[.235,-.005],[.215,.022],[.200,.064],[.181,.105],[.164,.079],
      [.145,.110],[.123,.083],[.104,.096],[.079,.073],[.052,.090],[.023,.059],
      [-.021,.051],[-.065,.044],[-.107,.054],[-.153,.071],[-.203,.071],
      [-.252,.050],[-.293,.023],[-.323,-.004]]]],
  },
  // Honeycomb grouper has a lower shoulder and more even spines into the soft lobe.
  'honeycomb-grouper':{
    upperDepth:[1,1,1,.95,.925,.925,1,1,1,1,1],
    medianFins:[[1,.130,[[.247,-.005],[.224,.027],[.199,.064],[.179,.091],[.161,.073],
      [.142,.096],[.123,.079],[.102,.096],[.083,.082],[.056,.095],[.033,.079],
      [.005,.092],[-.024,.071],[-.059,.058],[-.101,.070],[-.150,.086],
      [-.208,.071],[-.261,.038],[-.307,-.005]]]],
  },
  // Korean rockfish: one notched spiny-to-soft dorsal and one short anal.
  'black-rockfish':{
    medianFins:[
      [1,.095,[[.246,-.004],[.223,.047],[.188,.094],[.162,.072],[.142,.103],
        [.111,.073],[.087,.083],[.038,.065],[-.017,.057],[-.067,.046],
        [-.098,.046],[-.119,.051],[-.145,.058],[-.208,.046],[-.245,-.004]]],
      [-1,-.124,[[-.052,-.004],[-.083,.020],[-.120,.068],[-.166,.067],[-.196,-.004]]],
    ],
  },
  // Black seabream: continuous spiny-to-soft dorsal with a low joining saddle.
  'black-bream':{
    medianFins:[[1,.110,[[.202,-.005],[.186,.017],[.169,.051],[.148,.082],[.132,.066],
      [.115,.090],[.098,.068],[.079,.083],[.060,.065],[.039,.068],[.015,.052],
      [-.018,.041],[-.055,.030],[-.094,.030],[-.121,.037],[-.157,.045],
      [-.193,.045],[-.240,.025],[-.278,-.004]]]],
  },
  // Red seabream: a single membrane from the short forward spines to the soft aft edge.
  'red-bream':{
    medianFins:[[1,.142,[[.155,-.009],[.148,.014],[.137,.034],[.124,.086],[.116,.067],
      [.105,.084],[.097,.065],[.085,.079],[.076,.064],[.064,.071],[.046,.060],
      [.018,.049],[-.022,.035],[-.065,.022],[-.100,.032],[-.113,.038],
      [-.128,.045],[-.181,.031],[-.224,-.004]]]],
  },
  // Spotted sea bass: two nearly joined dorsal sections and a distinct short anal.
  'spotted-bass':{
    medianFins:[
      [1,.03,[[.227,-.005],[.212,.018],[.19,.048],[.178,.081],[.153,.072],
        [.149,.076],[.123,.064],[.118,.068],[.08,.042],[.018,.013],[-.021,.044],
        [-.063,.072],[-.101,.055],[-.174,.039],[-.264,-.003]]],
      [-1,-.108,[[-.090,-.004],[-.119,.028],[-.154,.058],
        [-.216,.023],[-.267,-.004]]],
    ],
  },
  // Red tilefish: a continuous dorsal and a separate long anal membrane.
  'red-tilefish':{
    medianFins:[
      [1,-.049,[[.229,-.006],[.205,.022],[.185,.042],[.150,.064],[.116,.072],
          [.080,.068],[.040,.073],[-.010,.069],[-.050,.069],[-.104,.064],
          [-.156,.054],[-.204,.043],[-.257,.022],[-.310,-.005]]],
      [-1,-.142,[[-.012,-.006],[-.036,.016],[-.071,.038],[-.133,.047],[-.234,.025],[-.300,-.004]]],
    ],
  },
  // Tripletail: a continuous dorsal and broadly rounded, opposing rear lobes.
  tripletail:{
    medianFins:[
      [1,-.135,[[.229,-.005],[.215,.042],[.189,.05],[.168,.05],[.143,.053],
          [.117,.057],[.089,.055],[.045,.051],[-.003,.058],[-.059,.069],
          [-.111,.081],[-.166,.097],[-.218,.119],[-.263,.126],[-.309,.109],
          [-.345,.083],[-.358,.045],[-.318,-.005]]],
      [-1,-.208,[[-.09,-.005],[-.112,.022],[-.136,.046],[-.161,.056],[-.191,.077],
          [-.231,.097],[-.276,.106],[-.321,.095],[-.349,.065],[-.355,.042],
          [-.302,-.005]]],
    ],
  },
  // European hake: a short first dorsal and paired long, notched soft fins.
  'european-hake':{
    medianFins:[
      [1,.176,[[.236,-.005],[.215,.038],[.196,.081],[.154,.055],[.103,-.005]]],
      [1,-.089,[[.074,-.005],[.046,.048],[-.012,.054],[-.087,.045],[-.139,.039],[-.195,.053],[-.261,.036],[-.293,-.005]]],
      [-1,-.148,[[.003,-.005],[-.026,.028],[-.069,.048],[-.119,.046],[-.151,.036],[-.204,.054],[-.264,.037],[-.295,-.005]]],
    ],
  },
  // Bluefin trevally retains the stock forward dorsal and has no finlets.
  'bluefin-trevally':{
    medianFins:[
      stockNonSpinyFirstDorsal,
      [1,-.174,[[-.112,-.005],[-.119,.025],[-.129,.0952],[-.145,.14],[-.158,.1176],
          [-.178,.084],[-.199,.0546],[-.226,.0406],[-.255,.0294],[-.28,.0189],
          [-.302,.0098],[-.308,-.005]],-.006,.68],
    ],
    finletRows:[],
  },
  'striped-eel-catfish':{
    eelDorsal:{rearEnd:.018,front:[[.164,.002],[.188,.015],[.213,.032],[.233,.047],
      [.251,.051],[.267,.066],[.283,.013],[.307,.002]]},
  },
  // Broader head stations on the stock sculpin, without changing its lips, fin fans or tail.
  'shorthorn-sculpin':{rearGirth:[1,1,1,1,1,1,1,1.45,1.58]},
  // Arctic charr has one soft adipose fold, not a second rayed dorsal or separate finlets.
  'arctic-char':{
    medianFins:[stockNonSpinyFirstDorsal,
      [1,-.264,[[-.229,-.006],[-.239,.005],[-.248,.015],[-.258,.023],[-.268,.028],
        [-.277,.029],[-.285,.027],[-.292,.023],[-.298,.016],[-.302,.010],[-.305,.003],[-.308,-.005]]]],
    finletRows:[],
  },
  // Japanese Spanish mackerel: true paired finlet rows after both soft fins.
  'japanese-spanish-mackerel':{
    medianFins:[
      [1,0.03,[[0.104,0],[0.072,0.03835],[0.022,0.065],[-0.033,0.0234],[-0.07700000000000001,0.008]],-0.016],
      [1,-0.111,[[-0.08,-0.004],[-0.092,0.018],[-0.103,0.044],[-0.115,0.043],[-0.134,0.029],[-0.153,0.012],[-0.168,-0.004]],-0.01],
      [-1,-0.127,[[-0.091,-0.004],[-0.103,0.015],[-0.121,0.033],[-0.138,0.027],[-0.158,0.013],[-0.171,-0.004]],-0.009],
    ],
    finletRows:[[1,-.178,8,.016],[-1,-.179,8,.016]],
  },
  // Pilotfish: four free dorsal spines, then continuous soft dorsal and anal fins.
  pilotfish:{
    medianFins:[
      [1,.127,[[.141,-.005],[.128,.031],[.119,-.004]]],
      [1,.090,[[.102,-.005],[.089,.026],[.081,-.004]]],
      [1,.052,[[.063,-.005],[.052,.021],[.045,-.004]]],
      [1,.015,[[.024,-.005],[.015,.017],[.009,-.004]]],
      [1,-.072,[[.001,-.005],[-.008,.037],[-.025,.082],[-.046,.077],
        [-.060,.055],[-.079,.031],[-.105,.023],[-.140,.019],[-.181,.018],
        [-.219,.018],[-.247,.015],[-.266,.012],[-.283,.006],[-.298,-.005]]],
      [-1,-.076,[[-.068,-.005],[-.079,.016],[-.084,-.004]]],
      [-1,-.104,[[-.095,-.005],[-.107,.013],[-.112,-.004]]],
      [-1,-.152,[[-.124,-.005],[-.136,.032],[-.151,.060],[-.171,.052],
        [-.193,.026],[-.217,.017],[-.241,.016],[-.258,.012],[-.281,.007],[-.298,-.005]]],
    ],
    finletRows:[],
  },
  'thumbprint-emperor':{upperDepth:[1,1,.95,.82,.69,.72,.89,1,1,1,1]},
  'bartail-flathead':{upperDepth:[1,1,1,1,1,.94,.76,.49,.47,.63,.90]},
  mahi:{upperDepth:[1,1,.94,.74,.54,.535,.81,.85,1,1,1]},
};

// Stock caudal outline: transverse fan factor (Y upright, X flatfish) and longitudinal station.
export const fishCaudalSilhouette={
  // Barred knifejaw: a shallow caudal notch, preserving both old lobe tips.
  // Bluestripe snapper: a shallow caudal notch, keeping the original lobe tips.
  'bluestripe-snapper':[[.38,-.363],[.94,-.465],[1,-.5],[.68,-.497],[.31,-.487],[0,-.481],
    [-.36,-.487],[-.73,-.495],[-.93,-.495],[-.72,-.446],[-.22,-.343]],
  // White croaker: blunt diamond tail; retain both old corners and the water-sample vertex.
  'white-croaker':[[.38,-.363],[.94,-.465],[1,-.5],[.70,-.502],[.34,-.505],[0,-.507],
    [-.33,-.505],[-.68,-.501],[-.93,-.495],[-.72,-.446],[-.22,-.343]],
  'striped-knifejaw':[[.31,-.350],[.77,-.425],[1,-.5],[.68,-.496],[.35,-.489],
    [0,-.481],[-.35,-.487],[-.67,-.493],[-.93,-.495],[-.72,-.412],[-.41,-.352]],
  // Rock sole: a broad rounded fan with shallow shoulders; keep the stock tail-water point.
  'rock-sole':[[-.304,-.345],[-.70,-.422],[-1,-.470],[-.062/.079,-.502],
    [0,-.496],[.062/.079,-.502],[.98,-.470],[.70,-.422],[.316,-.346]],
  'arctic-flounder':[[-.304,-.345],[-.57,-.419],[-.69,-.456],[-.54,-.480],[-.28,-.495],[0,-.502],
    [.28,-.495],[.54,-.480],[.69,-.456],[.57,-.419],[.316,-.346]],
  // Japanese flounder: a short wedge-shaped fan, with the stock water-contact corner.
  'japanese-flounder':[[-.304,-.345],[-.49,-.408],[-.78,-.474],[-.062/.079,-.502],
    [-.48,-.508],[0,-.512],[.48,-.508],[.062/.079,-.502],[.78,-.474],[.49,-.408],[.316,-.346]],
  'spear-goby':[[.27,-.337],[.49,-.372],[.60,-.409],[.56,-.445],[.34,-.475],
    [0,-.500],[-.34,-.475],[-.56,-.445],[-.60,-.409],[-.49,-.372],[-.27,-.337]],
};

// Scale the conforming stock eye as one part (rim, iris, pupil and glint).
export const fishOrbitScale={'red-bigeye':1.92,'bigeye-scad':.034/.022};

const regular={
  recipe:fishSkinRecipe.plain,skinMaterial:1,backGain:.57,bellyGain:.83,webBellyMix:.11,rayBellyMix:.21,finlets:0
};
// Stock mackerel and tuna have the same four little fins, but not the same skin.
const pelagic={...regular,finlets:4};
const families={
  mackerel:{...pelagic,recipe:fishSkinRecipe.wavyBack},
  tuna:pelagic,
  bream:{...regular,recipe:fishSkinRecipe.flankBars},
  bass:{...regular,recipe:fishSkinRecipe.mottledSpots},
  mahi:{...regular,recipe:fishSkinRecipe.blueSpots},
  grouper:{...regular,recipe:fishSkinRecipe.mottledSpots},
  marlin:{...regular,recipe:fishSkinRecipe.looseBars},
  flatfish:{...regular,recipe:fishSkinRecipe.flatMottle},
  ribbon:{...regular,recipe:fishSkinRecipe.ribbonSilver,skinMaterial:8},
  pike:{...regular,recipe:fishSkinRecipe.angledBars},
  gurnard:{...regular,recipe:fishSkinRecipe.mottledSpots}
};

export function fishAppearance(shape) {
  return families[shape]??regular;
}
