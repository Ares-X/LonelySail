'use strict';
const {execFileSync} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');

// The merge that contains the previous round's delivered 1440 × 810 game captures.
const previous = '9bccd9af82545c9a85de14f1fb05e39035c1df07';
const regions = [
  {id:'04', subject:'近浪的浪脊、白沫与水纹', rect:[735,430,600,338]},
  {id:'08', subject:'松冠、浅岸与雾层', rect:[82,102,600,338]},
  {id:'11', subject:'双舟甲板、绑缚与木船体', rect:[460,337,640,360]},
  {id:'12', subject:'横帆、索具与桅杆', rect:[625,130,560,315]},
  {id:'14', subject:'艉灯、舷边与水上反光', rect:[140,459,560,315]},
  {id:'19', subject:'海床石棱和裂口附近的光', rect:[556,312,600,338]}
];

async function detailSheet(browser, root, frames, output, revision) {
  const page = await browser.newPage();
  try {
    const geometry = { width:1500, left:24, locator:270, panel:560, gap:24, imageHeight:315, rowHeight:371, top:108 };
    const labels = ['上一轮全图 · 框内为取样位置','上一轮实机 · 同区局部','本轮实机 · 同区局部'];
    await page.evaluate(({g,labels,rows,previous,revision}) => {
      const canvas = document.createElement('canvas');
      canvas.width=g.width; canvas.height=g.top+g.rowHeight*rows+16;
      document.body.append(canvas);
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#101e20'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#f3efe1'; ctx.font='600 29px system-ui';
      ctx.fillText('孤帆 · 细节与质感',g.left,41);
      ctx.font='16px system-ui'; ctx.fillStyle='#b8cac6';
      ctx.fillText('上一轮 '+previous.slice(0,12)+'　 /　 本轮 '+revision.slice(0,12),g.left,71);
      const starts=[g.left,g.left+g.locator+g.gap,g.left+g.locator+g.panel+2*g.gap];
      for (const [i,label] of labels.entries()) ctx.fillText(label,starts[i],101);
    },{g:geometry,labels,rows:regions.length,previous,revision});

    for (const [row,region] of regions.entries()) {
      const file='output/实机对照-第一批/frames/'+region.id+'.png';
      const old=execFileSync('git',['show',previous+':'+file],{cwd:root,maxBuffer:8*1024*1024});
      const current=await fs.readFile(path.join(frames,region.id+'.png'));
      const photos=[old,current].map(bytes=>'data:image/png;base64,'+bytes.toString('base64'));
      await page.evaluate(async ({g,row,region,photos}) => {
        const images=await Promise.all(photos.map(async src=>{
          const image=new Image(); image.src=src; await image.decode();
          if (image.width!==1440 || image.height!==810) throw Error('取样须来自 1440 × 810 实机截图');
          return image;
        }));
        const ctx=document.querySelector('canvas').getContext('2d');
        const y=g.top+row*g.rowHeight;
        const [left,top,width,height]=region.rect;
        ctx.fillStyle='#f5e4b8'; ctx.font='600 19px system-ui';
        ctx.fillText(region.id+'  '+region.subject,g.left,y+28);
        const topY=y+40, scale=g.locator/1440;
        ctx.drawImage(images[0],g.left,topY,g.locator,810*scale);
        ctx.strokeStyle='#111'; ctx.lineWidth=4;
        ctx.strokeRect(g.left+left*scale,topY+top*scale,width*scale,height*scale);
        ctx.strokeStyle='#ffe6a0'; ctx.lineWidth=2;
        ctx.strokeRect(g.left+left*scale,topY+top*scale,width*scale,height*scale);
        for (const [i,image] of images.entries()) {
          const x=g.left+g.locator+g.gap+i*(g.panel+g.gap);
          ctx.drawImage(image,left,top,width,height,x,topY,g.panel,g.imageHeight);
        }
      },{g:geometry,row,region,photos});
    }
    const bytes=await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.94).split(',')[1]);
    await fs.writeFile(output,Buffer.from(bytes,'base64'));
    return {previousCaptureCommit:previous,currentGameCommit:revision,regions};
  } finally { await page.close(); }
}

module.exports = {detailSheet};
