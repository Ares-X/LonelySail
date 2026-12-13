const fs=require('fs'),esbuild=require(process.env.ESBUILD_PATH||'esbuild');
const bundle=esbuild.buildSync({entryPoints:['study.js'],write:false,bundle:true,minify:true}).outputFiles[0].text;
const bytes=path=>fs.readFileSync(path).toString('base64');
const code=bundle.replace('__PHOTO04_DATA_URL__','data:image/png;base64,'+bytes(process.argv[2])).replace('__PREVIOUS_DATA_URL__','data:image/jpeg;base64,'+bytes(process.argv[3]));
fs.writeFileSync('Amos-Study.html',fs.readFileSync('study.html','utf8').replace('/*CODE*/',()=>code));
