// Each cross section shares one height. Store the slope changes across
// the ring and split the colour index bytes so gzip can recognise repeats.
function pack(vertices,count) {
 const pos=[],n=vertices.length/4,colors=new Uint8Array(n*2);
 let start=0;
 for(const [total] of count){
   let x=0,z=0,dx=0,dz=0;
   const y=vertices[start*4+1];
   const put=v=>{if(v>=-127&&v<128)pos.push(v&255);else pos.push(128,v&255,(v>>8)&255)};
   put(y);
   for(let j=0;j<total;j++){
    const i=start+j,u=vertices[i*4],v=vertices[i*4+2],color=vertices[i*4+3];
    if(y!==vertices[i*4+1])throw Error('uneven ring');
    put(u-x-dx);put(v-z-dz);
    dx=u-x;dz=v-z;x=u;z=v;
    colors[i]=color;colors[i+n]=color>>8;
   }
   start+=total;
 }
 return [Uint8Array.from(pos),colors];
}
function unpack(pos,colors,count){
 const n=colors.length/2,values=new Int16Array(n*4);
 let k=0,i=0;
 function get(){
   const v=pos[k++];
   return v===128?((pos[k++]|pos[k++]<<8)<<16)>>16:v<<24>>24;
 }
 for(const [total] of count){
  const y=get();let x=0,z=0,dx=0,dz=0;
  for(let j=0;j<total;j++,i++){
    dx+=get();dz+=get();x+=dx;z+=dz;
    values[4*i]=x;values[4*i+1]=y;values[4*i+2]=z;
    values[4*i+3]=colors[i]|colors[n+i]<<8;
  }
 }
 if(k!==pos.length||i!==n)throw Error('invalid ring data');
 return values;
}
module.exports={pack,unpack};
