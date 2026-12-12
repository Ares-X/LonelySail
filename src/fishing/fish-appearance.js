// These IDs are the existing shared WGSL and paper recipes, not species IDs.
export const fishSkinRecipe={
  plain:0,wavyBack:1,flankBars:2,blueSpots:3,mottledSpots:4,bellyBands:5,
  coolSpots:6,looseBars:7,angledBars:8,flatMottle:9,ribbonSilver:10,
  shoulderMark:11,paleLateral:12,broadBars:13
};

const regular={
  recipe:fishSkinRecipe.plain,backGain:.57,bellyGain:.83,webBellyMix:.11,rayBellyMix:.21,finlets:0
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
  ribbon:{...regular,recipe:fishSkinRecipe.ribbonSilver},
  pike:{...regular,recipe:fishSkinRecipe.angledBars},
  gurnard:{...regular,recipe:fishSkinRecipe.mottledSpots}
};

export function fishAppearance(shape) {
  return families[shape]??regular;
}
