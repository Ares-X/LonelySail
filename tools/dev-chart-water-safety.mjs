// Use the sailing model's current load and waterplane, but sound at the
// proposed coordinates, not Islands.active around the boat's old position.
export function loadedDraft(base,{dryMassKg,waterplaneM2},cargoKg,flood,seaDensity){
  return base+(cargoKg+flood*dryMassKg*.30)/(seaDensity*waterplaneM2);
}
export function clearSuggestedHull({point,heading,ship,sections,draft,depth,harbourContact}){
  const {x,z}=point, sinH=Math.sin(heading), cosH=Math.cos(heading);
  // Same waterline dimensions used by sailing's rigid harbour contacts.
  if (harbourContact(x,z,sinH,cosH,ship.length*.48,sections[1].edge)) return false;
  for (const {z:fore,edge} of sections.slice(0,3)) for (const side of [-1,1]){
    const bed=depth(x+sinH*fore+cosH*side*edge,z+cosH*fore-sinH*side*edge);
    if (!Number.isFinite(bed) || bed===-999 || bed>-draft) return false;
  }
  return true;
}
