// Integrate the cut canvas once, before the CPU mesh is released. Spars, holes
// and fittings carry no sail area. A differently dyed repair can share this plan.
export function measureCanvas(square,...pieces) {
  let area=0, yMoment=0, zMoment=0, low=Infinity, high=-Infinity;
  for(const {p,m} of pieces) for(let i=0;i<m.length;i+=3) {
    if(m[i]!==1) continue;
    const a=i*3, b=a+3, c=a+6, k=square?0:2;
    const tri=.5*Math.abs((p[b+k]-p[a+k])*(p[c+1]-p[a+1])-(p[c+k]-p[a+k])*(p[b+1]-p[a+1]));
    area+=tri;
    yMoment+=tri*(p[a+1]+p[b+1]+p[c+1])/3;
    zMoment+=tri*(p[a+2]+p[b+2]+p[c+2])/3;
    low=Math.min(low,p[a+1],p[b+1],p[c+1]); high=Math.max(high,p[a+1],p[b+1],p[c+1]);
  }
  return {area,y:yMoment/area,z:zMoment/area,low,high,chord:area/(high-low)};
}
