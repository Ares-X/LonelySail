// V6 mist.js, using the game's resolved scene depth and premultiplied blend.
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uInvRotationVP: mat4x4<f32>,
    uForward: vec3<f32>,
    uEye: vec3<f32>,
    uLights: array<vec4<f32>, 8>,
    uWeather: vec4<f32>,
}
@group(1) @binding(0) var uDepth_image: texture_2d<f32>;
@group(1) @binding(1) var uDepth_sampler: sampler;
@group(1) @binding(2) var<uniform> unnamed: gl_DefaultUniformBlock;

fn scatterHash(p:vec2f)->f32 {
    let v=fract(p.xyx*vec3f(.111,.097,.171));
    let r=v+dot(v,v.yzx+33.33);
    return fract((r.x+r.y)*r.z);
}
fn vapour(p:vec2f)->f32 {
    let q=floor(p);
    let u=fract(p);
    let f=u*u*(3.0-2.0*u);
    return mix(mix(scatterHash(q),scatterHash(q+vec2f(1,0)),f.x),
               mix(scatterHash(q+vec2f(0,1)),scatterHash(q+1.0),f.x),f.y);
}
@fragment
fn main(@location(0) uv:vec2f)->@location(0) vec4f {
    let air=unnamed.uWeather;
    let depth=textureSample(uDepth_image,uDepth_sampler,uv).x;
    let z=unnamed.uProjZ.y/min(-.000001,2.0*depth-1.0+unnamed.uProjZ.x);
    let clip=unnamed.uInvRotationVP*vec4f(uv*2.0-1.0,1,1);
    let dir=normalize(clip.xyz/clip.w);
    let limit=z/max(.1,dot(dir,unnamed.uForward));
    let ground=1.0-smoothstep(6.0,31.0,unnamed.uEye.y);
    var fog=0.0;
    let wind=air.x*.077;
    for(var i=0;i<4;i++) {
        let t=(f32(i)+.56)*.25*min(42.0,limit);
        let pos=unnamed.uEye+dir*t;
        let p=(pos.xy+.42*pos.z)*vec2f(.16,.32)-vec2f(wind,wind*.18);
        let density=.64*vapour(p)+.26*vapour(p*2.21)+.1*vapour(p*5.63);
        fog+=smoothstep(.21,.83,density)*(.41+.59*exp(-abs(pos.y-1.4)*.19));
    }
    let layer=smoothstep(4.0,34.0,limit)*(.06+.16*fog)*air.y*ground;
    var haze=0.0;
    for(var i=0;i<8;i++) {
        let light=unnamed.uLights[i];
        let offset=light.xyz-unnamed.uEye;
        let t=dot(offset,dir);
        let axis=offset-t*dir;
        let r2=dot(axis,axis);
        let radius=sqrt(r2+.019);
        let visibility=smoothstep(-1.0,.83,(limit-t)/radius)*smoothstep(.05,.65,t);
        let lobe=.054/(.037+r2*5.0)+.51/(1.0+r2*2.8);
        haze+=light.w*visibility*lobe*(1.0-smoothstep(2.0,8.0,r2))*exp(-.041*max(t,0.0));
    }
    let mist=vec3f(.056,.092,.137)*(1.23-.38*air.z)*layer;
    let lamps=vec3f(1.0,.408,.135)*haze*.021*(.28+.72*air.y)*(.87+.12*fog)*air.z;
    return vec4f((mist+lamps)*air.w,layer);
}
