import { clamp, smooth } from '../core/math.js';

// Plane-wave boundary conditions on the incoming edge and the two open sides.
// Fast sweeping solves |grad phase| = k(depth); land is opaque to travel.
// Work is resumed by the coastal streamer's time budget, one row at a time.
export function shoreWaveNumber(kDeep,depth){
  // The deep limit is exact offshore. Newton's method solves the finite-
  // depth dispersion relation k tanh(kh)=omega²/g without changing omega.
  if(kDeep*depth>10)return kDeep;
  let k=Math.max(kDeep,Math.sqrt(kDeep/depth));
  for(let i=0;i<4;i++){
    const th=Math.tanh(k*depth);
    k-=(k*th-kDeep)/(th+k*depth*(1-th*th));
  }
  return k;
}

// Metres a second, for broken water a hand to a metre deep.
const BORE_SPEED=3;

// First arrivals in radians over the sampled bed. A positive depth is wet.
// The output channels are phase excess, shoaling gain, transported cap and the share of a
// breaking sea still running at that place, over shoals and low rock alike.
export function* solveShoreField(depth,n,step,kDeep,output){
  const count=n*n;
  const kCell=new Float32Array(count),arrival=new Float64Array(count);
  const direct=new Float32Array(count),cap=new Float32Array(count);
  arrival.fill(Infinity);
  for(let j=0;j<n;j++){
    let transmission=1;
    for(let i=0;i<n;i++){
      const q=j*n+i;
      if(depth[q]>0){
        kCell[q]=shoreWaveNumber(kDeep,Math.max(.55,depth[q]))*step;
        if(!i || !j || j===n-1)arrival[q]=i*step*kDeep;
      }
      // A headland removes the direct beam. Oblique energy can still
      // arrive around its flanks along the paths solved below.
      transmission=Math.min(transmission,.30+.70*smooth(.1,3.5,depth[q]));
      direct[q]=transmission;
    }
    yield;
  }
  // Use the upwind root of (t-a)^2+(t-b)^2 = (k*step)^2 when both
  // neighbours contribute. The one-sided root also works by a vertical cliff.
  for(let cycle=0;cycle<8;cycle++){
    let changed=false;
    for(const sx of [1,-1])for(const sz of [1,-1]){
      for(let row=1;row<n-1;row++){
        const j=sz>0?row:n-1-row;
        for(let col=1;col<n;col++){
          const i=sx>0?col:n-col,q=j*n+i,f=kCell[q];
          if(!f)continue;
          const a=Math.min(arrival[q-1],i+1<n?arrival[q+1]:Infinity);
          const b=Math.min(arrival[q-n],arrival[q+n]),lo=Math.min(a,b);
          if(!Number.isFinite(lo))continue;
          const delta=Math.abs(a-b);
          const t=delta>=f?lo+f:.5*(a+b+Math.sqrt(2*f*f-delta*delta));
          if(t<arrival[q]-1e-7){arrival[q]=t;changed=true;}
        }
        yield;
      }
    }
    if(!changed)break;
  }
  // Transport the breaker cap from earlier arrivals. Across a uniform
  // sandbar it can only fall. In a cove actual lateral inflow can refill it.
  const order=Uint16Array.from({length:count},(_,i)=>i);
  order.sort((a,b)=>arrival[a]-arrival[b]);
  for(let h=0;h<count;h++){
    const q=order[h],i=q%n,j=Math.floor(q/n),d=depth[q],t=arrival[q],p=4*q;
    if(Number.isFinite(t)){
      const left=i?arrival[q-1]:Infinity,right=i+1<n?arrival[q+1]:Infinity;
      const up=j?arrival[q-n]:Infinity,down=j+1<n?arrival[q+n]:Infinity;
      const ax=left<=right?q-1:q+1,az=up<=down?q-n:q+n;
      const wx=Math.max(0,t-Math.min(left,right)),wz=Math.max(0,t-Math.min(up,down));
      const incoming=!i || !j || j===n-1 || !(wx+wz)?32:
        ((wx?wx*cap[ax]:0)+(wz?wz*cap[az]:0))/(wx+wz);
      cap[q]=Math.min(incoming,.42*d);
      const k=kCell[q]/step,kd=k*Math.max(.55,d);
      const group=kd>8?1:1+2*kd/Math.sinh(2*kd);
      output[p]=Math.max(0,t-i*step*kDeep);
      output[p+1]=clamp(Math.sqrt(k/(kDeep*group)),.75,1.6)*direct[q];
      output[p+2]=cap[q];
    }
    if((h&127)===127)yield;
  }
  // A broken sea runs on over a low ledge until friction and the climb have spent it. Behind an island it is gone,
  // and the lee fills in again only slowly.
  const run=new Float32Array(count);
  for(let j=0;j<n;j++){
    let left=1;
    for(let i=0;i<n;i++){
      const height=-depth[j*n+i];
      left=height<0?Math.min(1,left+step/250):Math.max(0,left-step*(.033+.04*Math.min(height,5)**2));
      run[j*n+i]=left;
    }
    yield;
  }
  for(let q=0;q<count;q++)output[4*q+3]=.5*run[q]+.25*(run[q-n]??run[q])+.25*(run[q+n]??run[q]);
  // Beneath the first dry texel retain the nearest wet phase for bilinear
  // interpolation at the waterline. Its zero cap extinguishes the wave.
  // Farther in, the bore crosses the rock at a run and falls behind the crest at sea.
  const lag=(Math.sqrt(9.81*kDeep)/BORE_SPEED-kDeep)*step;
  for(let j=0;j<n;j++){
    for(let i=0;i<n;i++){
      const q=j*n+i;
      if(Number.isFinite(arrival[q]))continue;
      let sum=0,neighbors=0;
      for(let z=Math.max(0,j-1);z<=Math.min(n-1,j+1);z++)
        for(let x=Math.max(0,i-1);x<=Math.min(n-1,i+1);x++){
          const near=z*n+x;
          if(Number.isFinite(arrival[near])){sum+=output[4*near];neighbors++;}
        }
      if(neighbors)output[4*q]=sum/neighbors;
      else if(i && depth[q-1]<=0)output[4*q]=output[4*(q-1)]+lag;
    }
    yield;
  }
}
