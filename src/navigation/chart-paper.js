export function composeSeaStamp(symbol, Path = Path2D) {
  const full = new Path();
  for (const part of symbol.querySelectorAll('path[d]')) full.addPath(new Path(part.getAttribute('d')));
  return full;
}

export function chartSymbol(place) {
  return place.kind==='sea' ? place.id : place.symbol || place.voyageId || place.kind;
}

const overlaps = (a, b) => a.left < b.right && a.right > b.left &&
  a.top < b.bottom && a.bottom > b.top;

// Everything here is in chart CSS pixels, after the caller's DPR transform.
// Survey origin is where ChartSurvey.veil places its bitset texture.
export function coverage(box, survey) {
  if (!survey) return {area: (box.right-box.left)*(box.bottom-box.top), rects:null};
  const {left,top,period,height,columns,rows,pxX,pxY,has} = survey;
  const dx=period/columns, dy=height/rows;
  // Share the boundary between adjacent cells; do not antialias into the
  // neighbouring unknown pixel when the grid falls between backing pixels.
  const sx = x => Math.round(x*pxX)/pxX, sy = y => Math.round(y*pxY)/pxY;
  const x0=Math.floor((box.left-left)/dx), x1=Math.ceil((box.right-left)/dx)-1;
  const y0=Math.max(0,Math.floor((box.top-top)/dy)), y1=Math.min(rows-1,Math.ceil((box.bottom-top)/dy)-1);
  const rects=[]; let area=0;
  for(let y=y0;y<=y1;y++) {
    const v0=Math.max(box.top,sy(top+y*dy)), v1=Math.min(box.bottom,sy(top+(y+1)*dy));
    for(let x=x0;x<=x1;x++) {
      const column=(x%columns+columns)%columns;
      if(!has(y*columns+column)) continue;
      const u0=Math.max(box.left,sx(left+x*dx)), u1=Math.min(box.right,sx(left+(x+1)*dx));
      if(u1<=u0 || v1<=v0) continue;
      rects.push([u0,v0,u1-u0,v1-v0]); area+=(u1-u0)*(v1-v0);
    }
  }
  return {area,rects};
}

// Supply only labels that Chart.drawLabels actually accepted. Stamps have no
// hit target and do not move text. The path map is keyed by logical sea ID.
export function drawSeaStamps(c, {labels, paths, occluded, bounds, fog, survey, compact}) {
  const placed=[], seen=new Set(), size=compact?14:18, half=size/2, pad=2;
  const radius=half+pad, gap=3;
  for(const label of labels) {
    const {I,left,right,top,bottom}=label;
    if(I?.kind!=='sea' || seen.has(I.id)) continue;
    const path=paths.get(I.id);
    if(!path) continue;
    const x=(left+right)/2, y=(top+bottom)/2, offset=radius+gap;
    const options=[[x,top-offset],[x,bottom+offset],[right+offset,y],[left-offset,y]];
    let best=null;
    for(const [sx,sy] of options) {
      const box={left:sx-radius,right:sx+radius,top:sy-radius,bottom:sy+radius};
      if(box.left<bounds.left+2 || box.right>bounds.right-2 ||
         box.top<bounds.top+2 || box.bottom>bounds.bottom-2 ||
         (fog && overlaps(box,fog)) || occluded.some(b=>overlaps(box,b)) ||
         placed.some(p=>overlaps(box,p.box))) continue;
      const {area,rects}=coverage(box,survey);
      if(area>0 && (!best || area>best.area)) best={sx,sy,box,area,rects};
      if(!survey && best) break;
    }
    if(!best) continue;
    seen.add(I.id);
    const {sx,sy,box,rects}=best;
    c.save();
    if(rects) {
      c.beginPath();
      for(const rect of rects) c.rect(...rect);
      c.clip();
    }
    c.translate(sx-half,sy-half); c.scale(size/24,size/24);
    c.lineJoin=c.lineCap='round';
    c.strokeStyle='#ecdeb7c0';c.lineWidth=2.5*24/size;c.stroke(path);
    c.strokeStyle='#514b36c0';c.lineWidth=1.15*24/size;c.stroke(path);
    c.restore();
    placed.push({id:I.id,box,clipCells:rects?.length??null});
  }
  return placed;
}

export function unvisitedChartRuns({columns,rows,has}) {
  return Array.from({length:rows},(_,y)=>{
    const runs=[];
    for(let x=0;x<columns;){
      if(has(y*columns+x)){x++;continue;}
      const first=x++;
      while(x<columns&&!has(y*columns+x))x++;
      runs.push([first,x]);
    }
    return runs;
  });
}

export function shadeUnvisitedChart(c, neutral, grid, runs, bounds) {
  const {left,top,period,height,columns,rows,pxX,pxY}=grid;
  const cellW=period/columns, cellH=height/rows;
  const row0=Math.max(0,Math.floor((bounds.top-top)/cellH));
  const row1=Math.min(rows,Math.ceil((bounds.bottom-top)/cellH));
  const clip=new Path2D(); let visible=false;
  for(let y=row0;y<row1;y++){
    const y0=Math.round((top+y*cellH)*pxY)/pxY;
    const y1=Math.round((top+(y+1)*cellH)*pxY)/pxY;
    for(const [start,end] of runs[y])for(const copy of [-1,0,1]){
      const x0=Math.round((left+copy*period+start*cellW)*pxX)/pxX;
      const x1=Math.round((left+copy*period+end*cellW)*pxX)/pxX;
      if(x0>=bounds.right||x1<=bounds.left||x0>=x1||y0>=y1)continue;
      clip.rect(x0,y0,x1-x0,y1-y0);visible=true;
    }
  }
  if(!visible)return;
  const {width,height:backingHeight}=c.canvas;
  if(neutral.width!==width)neutral.width=width;
  if(neutral.height!==backingHeight)neutral.height=backingHeight;
  const ink=neutral.getContext('2d');
  // Desaturate the painted sheet, then restore its original alpha so the
  // paper texture under the translucent watercolor remains visible.
  ink.globalCompositeOperation='copy';ink.drawImage(c.canvas,0,0);
  ink.globalCompositeOperation='saturation';ink.fillStyle='#808080';
  ink.fillRect(0,0,width,backingHeight);
  ink.globalCompositeOperation='destination-in';ink.drawImage(c.canvas,0,0);
  // A dry, broken wash leaves faint pencil coastlines in the unsurveyed
  // cells. Source-atop keeps their alpha and all known cells unchanged.
  ink.globalCompositeOperation='source-atop';
  ink.fillStyle='#eaeaea77';ink.fillRect(0,0,width,backingHeight);
  ink.strokeStyle='#fafafa77';ink.lineWidth=2*pxX;ink.beginPath();
  for(let x=-backingHeight;x<width;x+=6*pxX){
    ink.moveTo(x,backingHeight);ink.lineTo(x+backingHeight,0);
  }
  ink.stroke();
  c.save();c.clip(clip);c.resetTransform();
  c.clearRect(0,0,width,backingHeight);c.drawImage(neutral,0,0);c.restore();
}

// Pencil-soft exterior only; draw the existing fully opaque fog separately
// above all navigation ink, with its original world extents.
export function shadeFogMargins(c, {left,top,right,bottom}, edgeTop, edgeBottom, fade, pxY) {
  for(const [edge,direction] of [[edgeTop,-1],[edgeBottom,1]]){
    const tail=edge+direction*fade;
    const edgePixel=(direction<0?Math.floor(edge*pxY):Math.ceil(edge*pxY))/pxY;
    const y0=Math.max(top,Math.min(edgePixel,tail)),y1=Math.min(bottom,Math.max(edgePixel,tail));
    if(y0>=y1)continue;
    const wash=c.createLinearGradient(0,edge,0,tail);
    wash.addColorStop(0,'#f1dcafe8');wash.addColorStop(1,'#f1dcaf00');
    c.fillStyle=wash;c.fillRect(left,y0,right-left,y1-y0);
  }
}
