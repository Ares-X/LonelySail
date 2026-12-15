// Native diagnostic model-layer shape checks; no scene imports.
const ok=(x,message='Wrong exact fish-shop geometry or material binding')=>{if(!x)throw Error(message);};
export const shopAssert={ok,equal:(a,b)=>ok(a===b),deepEqual:(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b))};
