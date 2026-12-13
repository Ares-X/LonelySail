const fs=require('fs');
const [root,ref,sheet,folder]=process.argv.slice(2);
const json=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const [x,y]=json(root+'/anchors.json').origin;
const file=name=>fs.readFileSync(folder+'/'+name+'.bin');
const url=p=>'data:image/png;base64,'+fs.readFileSync(p).toString('base64');
const desc=json(folder+'/analysis.json');
function spans(buf){
 let out=[],open=-1;
 for(let i=0;i<=buf.length;i++){
  if(buf[i]&&open<0)open=i;
  if(!buf[i]&&open>=0){out.push(open,i);open=-1}
 }
 return out;
}
const data=[spans(file('original')),spans(file('sheet')),spans(file('matte')),spans(file('outline'))];
const js=`
const a=new Image(),b=new Image();
a.src='${url(ref)}';b.src='${url(sheet)}';
const [head,actor,matte,manual]=${JSON.stringify(data)}.map((runs,i)=>{
 const m=new Uint8Array([1672*941*3,1254*1254*4,1254*1254,260*260][i]);for(let j=0;j<runs.length;j+=2)m.fill(1,runs[j],runs[j+1]);return m;
});
const g=document.querySelector('canvas').getContext('2d');
let show=1;
function patch(img,u,v,w,h,x,y,scale,mode){
 const c=document.createElement('canvas');c.width=w;c.height=h;const p=c.getContext('2d');p.drawImage(img,-u,-v);
 const data=p.getImageData(0,0,w,h),d=data.data;

 if(show)for(let i=0;i<w*h;i++){
   const X=i%w,Y=Math.floor(i/w),at=(v+Y)*img.width+u+X,step=img.width*img.height;
   let color=null;
   if(mode==='head'){
     const A=!!head[at],B=!!manual[i];
     color=A&&!B?[78,228,231]:!A&&B?[250,110,72]:null;
   }else if(mode==='grip'){
     color=head[at+step*2]?[78,228,231]:head[at+step]?[255,167,70]:null;
   }else{
     const A=!!actor[at+mode*step],B=!!matte[at];
     color=A&&!B?[78,228,231]:!A&&B?[250,110,72]:null;
   }
   if(color)for(let j=0;j<3;j++)d[i*4+j]=.46*d[i*4+j]+.54*color[j];
 }
 p.putImageData(data,0,0);g.imageSmoothingEnabled=false;g.drawImage(c,x,y,w*scale,h*scale);
}
function draw(){
 patch(a,${x},${y},260,260,0,0,2,'head');patch(a,821,534,280,260,540,0,2,'grip');
 for(let i=0;i<4;i++)patch(b,i%2*627,Math.floor(i/2)*627,627,627,280*i,540,260/627,i);
 document.querySelector('button').textContent=show?'查看原图':'查看标记';
}
document.querySelector('button').onclick=()=>{show=!show;draw()};
Promise.all([a.decode(),b.decode()]).then(draw);`;
fs.writeFileSync(folder+'/masks.html',`<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>阿莫斯 · 遮罩检查</title><style>body{background:#12151a;color:#e1dacd;font:15px/1.65 system-ui;width:min(1100px,96vw);margin:20px auto}h1{font:500 25px 'Songti SC',serif}button{float:right;background:#d1a572;border:0;padding:8px 16px;border-radius:4px;cursor:pointer}canvas{max-width:100%}b{color:#61d9d1}i{color:#f28e5f;font-style:normal}</style><button>查看原图</button><h1>阿莫斯　·　SAM 2.1 遮罩检查</h1><p>左图与下排　<b>青色</b>为模型多选，<i>橙色</i>为模型少选。左图参照手工头部轮廓，下排参照底色阈值。均为对照参考，未做人工作准。<br>右图　<b>青色</b>为手，<i>橙色</i>为碗。注意食指压住碗沿的位置和指尖之间的空隙。</p><canvas width=1100 height=800></canvas><script>${js}</script></html>`.replace('均为对照参考，未做人工作准','两组参照都可能有误差'));
