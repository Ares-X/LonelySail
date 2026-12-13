// Diagnostic paint only. No image, font, external asset or per-frame generation.
// The four R2 sampling quadrants remain 192 × 192 with opaque integer pixels.
export function createCapeAtlasFixture(makeCanvas){
  const canvas=makeCanvas(384,384),ctx=canvas.getContext('2d');
  const image=ctx.createImageData(384,384),d=image.data;
  const cols=[[95,77,58],[75,65,54],[78,96,111],[92,105,113]];
  let i=0;
  for(let y=0;y<384;y++)for(let x=0;x<384;x++){
    const tile=(x>=192?1:0)+(y>=192?2:0),u=x%192,v=y%192;
    const f=(Math.imul(u+7,374761393)^Math.imul(v+19,668265263))>>>0;
    const grain=(f>>>26)-30, band=(v*3+((u>>3)&3))%16-8;
    const n=tile<2?Math.trunc(grain*.34+band*.65):Math.trunc(grain*.24+band*.25);
    const c=cols[tile];
    d[i++]=c[0]+n;d[i++]=c[1]+n;d[i++]=c[2]+n;d[i++]=255;
  }
  ctx.putImageData(image,0,0);
  return canvas;
}
