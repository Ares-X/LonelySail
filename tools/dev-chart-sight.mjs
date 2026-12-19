// Private state for the synthetic voyage only. A jump is not an earned harbour trip,
// a circumnavigation, a coast sighting, or a new survey square.
let landing=null,held=false;
export const holdingPlacement=()=>held;
export function releasePlacement(){held=false;}
export function beginPlacement(x,z,globe){
  held=true;landing={x,z,globe,coasts:new Set(),cells:new Set(),places:new Set()};
}
export const hasPlaced=()=>landing!==null;
export function initialCoast(I,range,nowNear){
  if(!landing)return false;
  const {x,z,globe,coasts}=landing;
  if(coasts.has(I.id))return false;
  if(!nowNear){coasts.add(I.id);return false;}
  return Math.hypot(globe.dx(I.x-x),I.z-z)<range;
}
export function initialCell(survey,id,columns,rows,x,z){
  if(!landing)return false;
  const cols=survey.column(landing.x),row=survey.row(landing.z),i=id%columns,j=Math.floor(id/columns);
  const outside=(a,b)=>Math.min(Math.abs(a-b),columns-Math.abs(a-b))>1;
  if(outside(survey.column(x),cols)||Math.abs(survey.row(z)-row)>2)landing.cells.add('left');
  return !landing.cells.has('left') && !outside(i,cols) && Math.abs(j-row)<=1;
}
export function initialPlace(id,sight,x,z){
  if(!landing)return false;
  if(!sight(x,z)){landing.places.add(id);return false;}
  return !landing.places.has(id) && sight(landing.x,landing.z);
}
