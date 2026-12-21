// V6 mist.js, using the game's resolved scene depth and premultiplied blend.
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uInvRotationVP: mat4x4<f32>,
    uForward: vec3<f32>,
    uEye: vec3<f32>,
    uLights: array<vec4<f32>, 12>,
    uWeather: vec4<f32>,
    uLamp: f32,
    uUpland: vec3<f32>,
    uKeyVP: mat4x4<f32>,
    uRainSky: vec3<f32>,
    uRainFog: vec3<f32>,
}
@group(1) @binding(0) var uDepth_image: texture_2d<f32>;
@group(1) @binding(1) var uDepth_sampler: sampler;
@group(1) @binding(2) var<uniform> unnamed: gl_DefaultUniformBlock;

@group(1) @binding(3) var uKeyDepth_image: texture_depth_2d_array;
@group(1) @binding(4) var uKeyDepth_sampler: sampler_comparison;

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
// The study's cloud field, confined to the rain sky behind the surveyed island.
fn turbulence(p:vec2f)->f32 {
    return .52*vapour(p)+.27*vapour(p*2.26)+.14*vapour(p*4.6)+.07*vapour(p*8.5);
}
fn cloud(ray:vec3f,time:f32)->vec3f {
    let p=ray.xz/(abs(ray.y)+.175)*1.63+time*.006;
    let wave=turbulence(p)+.29*turbulence(p*3.15)+.14*turbulence(p*6.8);
    let sky=smoothstep(0.0,.61,ray.y+.32*(wave-.6))*smoothstep(-.001,.111,ray.y);
    return mix(unnamed.uRainFog,unnamed.uRainSky,sky)*mix(1.0,.29+1.52*smoothstep(.38,1.0,wave),smoothstep(.012,.16,ray.y));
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
    let slope=unnamed.uUpland;
    let near=smoothstep(slope.x-4.0,slope.x+1.0,unnamed.uEye.y);
    var rayLight=0.0;
    var low=0.0;
    if(near*(slope.y+slope.z)>.001) {
        let stepSize=min(limit,19.0)/14.0;
        for(var i=0;i<14;i++){
            let p=unnamed.uEye+dir*((f32(i)+.5)*stepSize);
            let patch=vapour(p.xz*.26-vec2f(wind,wind*.56));
            let particles=near*stepSize*patch;
            low+=slope.z*particles*(1.0-smoothstep(.25,1.9,p.y-slope.x));
            let key=(unnamed.uKeyVP*vec4f(p,1)).xyz*.5+.5;
            let lit=textureSampleCompareLevel(uKeyDepth_image,uKeyDepth_sampler,key.xy,0,key.z-.00018);
            rayLight+=particles*slope.y*lit*(1.0-smoothstep(2.4,6.1,p.y-slope.x));
        }
    }
    let layer=smoothstep(16.0,49.0,limit)*(.049+.145*fog)*air.y*ground + low*.018 + rayLight*.008;
    var haze=0.0;
    for(var i=0;i<12;i++) {
        let light=unnamed.uLights[i];
        let offset=light.xyz-unnamed.uEye;
        let t=dot(offset,dir);
        let axis=offset-t*dir;
        let r2=dot(axis,axis);
        let radius=sqrt(r2+.019);
        let visibility=smoothstep(-1.0,.83,(limit-t)/radius)*smoothstep(.05,.65,t);
        let lobe=.061/(.022+r2*5.0)+.29/(1.0+r2*4.8)+.052/(1.0+r2);
        // Window spill and low stair markers scatter softly. Reserve a
        // sharp mist core for a bare wick so it cannot float off a wall.
        let focus=smoothstep(1.9,3.6,light.w);
        haze+=light.w*visibility*mix(.11/(1.0+r2),lobe,focus)*(1.0-smoothstep(2.0,8.0,r2))*exp(-.022*max(t,0.0));
    }
    // Rain hangs in the streets behind the first roofs. Depth holds the
    // foreground lantern, crew and ropes clear of the blue scattering.
    let veil=smoothstep(19.0,65.0,limit)*(.1+.9*fog)*air.y*(1.0-smoothstep(.16,.56,dir.y));
    let mist=vec3f(.007,.018,.031)*veil+vec3f(.047,.078,.113)*(1.23-.48*air.z)*layer+
        vec3f(.21,.128,.061)*rayLight*.054+vec3f(.107,.14,.17)*low*.014*(1.0-air.z);
    let lamps=vec3f(1.0,.264,.039)*haze*.038*(.2+.8*air.y)*(.68+.52*fog)*unnamed.uLamp;
    let cover=select(0.0,.89*air.y*air.z,depth>=1.0 && dir.y>0.0);
    var background=vec3f(0);
    if(cover>0.0) {background=cloud(dir,air.x)*.49*cover*(1.0-layer);}
    return vec4f((background+mist+lamps)*air.w,layer+cover*(1.0-layer));
}
