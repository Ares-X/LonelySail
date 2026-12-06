'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');

const regions = [
  {id:'06', subject:'丹霞的主帆、前帆与帆索', rect:[48,68,864,486]},
  {id:'06', subject:'岩拱内缘与透光的水道', rect:[800,165,640,360]},
  {id:'07', subject:'潮水碰到岩脚时的浪沫', rect:[435,375,560,315]},
  {id:'07', subject:'峰面与近水处的湿岩', rect:[948,330,480,270]},
  {id:'08', subject:'朝光穿过松冠与岸雾', rect:[0,92,640,360]},
  {id:'12', subject:'后甲板下方的艉窗与灯', rect:[504,492,432,243]}
];

async function detailSheet(browser, baselineFrames, frames, output, revision) {
  const page = await browser.newPage();
  try {
    const geometry = { width:1500, left:24, locator:270, panel:560, gap:24, imageHeight:315, rowHeight:371, top:108 };
    const labels = ['取样位置 · 上为上一轮，下为本轮','上一轮实机局部','本轮实机局部'];
    await page.evaluate(({g,labels,rows,revision}) => {
      const canvas = document.createElement('canvas');
      canvas.width=g.width; canvas.height=g.top+g.rowHeight*rows+16;
      document.body.append(canvas);
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#101e20'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#f3efe1'; ctx.font='600 29px system-ui';
      ctx.fillText('孤帆 · 细节与质感',g.left,41);
      ctx.font='16px system-ui'; ctx.fillStyle='#b8cac6';
      ctx.fillText('本地基线　/　本轮 '+revision.slice(0,12),g.left,71);
      const starts=[g.left,g.left+g.locator+g.gap,g.left+g.locator+g.panel+2*g.gap];
      for (const [i,label] of labels.entries()) ctx.fillText(label,starts[i],101);
    },{g:geometry,labels,rows:regions.length,revision});

    for (const [row,region] of regions.entries()) {
      const old=await fs.readFile(path.join(baselineFrames,region.id+'.png'));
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
        ctx.fillStyle='#f5e4b8'; ctx.font='600 19px system-ui';
        ctx.fillText(region.id+'  '+region.subject,g.left,y+28);
        const topY=y+40, scale=g.locator/1440;
        const insetHeight=810*scale;
        ctx.imageSmoothingQuality='high';
        for (const [i,image] of images.entries()) {
          const [left,top,width,height]=region.rect;
          const insetY=topY+i*(g.imageHeight-insetHeight);
          ctx.drawImage(image,g.left,insetY,g.locator,insetHeight);
          const box=[g.left+left*scale,insetY+top*scale,width*scale,height*scale];
          ctx.strokeStyle='#111'; ctx.lineWidth=4; ctx.strokeRect(...box);
          ctx.strokeStyle='#ffe6a0'; ctx.lineWidth=2; ctx.strokeRect(...box);
          const x=g.left+g.locator+g.gap+i*(g.panel+g.gap);
          ctx.drawImage(image,left,top,width,height,x,topY,g.panel,g.imageHeight);
        }
      },{g:geometry,row,region,photos});
    }
    const bytes=await page.evaluate(()=>document.querySelector('canvas').toDataURL('image/jpeg',.94).split(',')[1]);
    await fs.writeFile(output,Buffer.from(bytes,'base64'));
    return {baseline:path.basename(baselineFrames),currentGameCommit:revision,regions};
  } finally { await page.close(); }
}

module.exports = {detailSheet};
