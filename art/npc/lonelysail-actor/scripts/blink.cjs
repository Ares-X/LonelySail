const fs=require('node:fs'),path=require('node:path');
const [root,index,shift]=process.argv.slice(2);
const delta=Number(shift),f=Number(index);
if(!Number.isSafeInteger(f)||!Number.isSafeInteger(delta)||!delta)throw Error('Use blink DIR peakFrame signedFrameDelta');
const file=path.join(root,'hut','marks.json'),raw=fs.readFileSync(file,'utf8');
const obj=JSON.parse(raw),a=obj.Lids,i=a.findIndex(row=>row[0]===f);
if(i<2||i+2>=a.length||a[i][1]<=0||a[i-1][1]!==0||a[i+1][1]!==0)
 throw Error('Select an isolated blink by its peak frame');
const block=a.slice(i-1,i+2);
if(block.some(row=>row[2]!==block[0][2]))throw Error('This blink shares changing expression keys. Edit the two channels independently.');
for(const row of block)row[0]+=delta;
if(a.some(([t],j)=>j&&t<=a[j-1][0])||block[2][0]>=96&&block[0][0]<=144)
 throw Error('Blink would overlap another cue or the recognition hold');
const text=JSON.stringify(obj).replace(/,"([A-Za-z]+)":\[/g,',\n "$1":[')+'\n';
const temp=file+'.'+process.pid+'.tmp';
if(fs.readFileSync(file,'utf8')!==raw)throw Error('Cue file changed');
fs.writeFileSync(temp,text,{flag:'wx'});fs.renameSync(temp,file);
console.log('onset / peak / open = '+block.map(row=>row[0]).join(' / '));
