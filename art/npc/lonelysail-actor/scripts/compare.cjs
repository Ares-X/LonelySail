const fs=require('fs'),path=require('path'),build=require('esbuild');
const [before,after,out]=process.argv.slice(2);
function get(dir,globalName){
 let bundle=build.buildSync({stdin:{contents:fs.readFileSync(path.join(after,'turn.js'),'utf8'),resolveDir:path.resolve(dir)},format:'iife',globalName,bundle:true,write:false,minify:true});
 return bundle.outputFiles[0].text;
}
const html=fs.readFileSync(path.join(__dirname,'compare.html'),'utf8');
if(!html.includes('/*BUNDLE*/')||path.resolve(out)===path.join(__dirname,'compare.html'))throw Error('Comparison template must be separate from output');
fs.writeFileSync(out,html.replace('/*BUNDLE*/',()=>get(before,'first')+'\n'+get(after,'next')));
