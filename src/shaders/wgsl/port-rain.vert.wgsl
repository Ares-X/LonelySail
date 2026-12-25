// V6 weather.js rainLines. Use narrow camera-facing strips in place of GL
// line primitives so both backends preserve the taper at the end of a drop.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uViewport: vec2<f32>,
    uCam: vec3<f32>,
    uEye: vec3<f32>,
    uLights: array<vec4<f32>, 12>,
    uWeather: vec4<f32>,
    uGutters: array<vec3<f32>, 32>,
    uFlues: array<vec3<f32>, 32>,
    uSmokeCount: u32,
    uSmoke: vec4<f32>,
    uSmokeColor: vec3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
struct Drop {
    @location(0) colour: vec3<f32>,
    @location(1) shape: vec3f,
    @builtin(position) pos: vec4<f32>,
}
fn seed(id:u32)->f32 {
    let v=id*747796405u+2891336453u;
    let x=((v>>((v>>28u)+4u))^v)*277803737u;
    return f32((x>>22u)^x)/4294967296.0;
}
fn project(p:vec3f)->vec4f {
    return unnamed.uVP*vec4f(unnamed.uCam+(p-unnamed.uEye),1.0);
}
@vertex
fn main(@builtin(vertex_index) corner:u32,@builtin(instance_index) instance:u32)->Drop {
    let air=unnamed.uWeather;
    let eye=unnamed.uEye;
    // V6 chimneySmoke, with depth-tested billboards in the same draw as the rain.
    let cornerXY=vec2f(f32(corner%2u),f32(corner/2u))*2.0-1.0;
    if(instance<unnamed.uSmokeCount){
        let flue=unnamed.uFlues[instance/14u];
        let i=f32(instance);
        let t=fract(air.x*.19+i/14.0+flue.x);
        let wind=vec3f(unnamed.uSmoke.x*t*t+.24*t*sin(i+air.x),unnamed.uSmoke.y*t,unnamed.uSmoke.z*t*t+.059*sin(i+t*3.0));
        let c=project(flue+wind);
        let radius=.14+.384*unnamed.uSmoke.y*t;
        let offset=cornerXY*radius*unnamed.uViewport.y/unnamed.uViewport;
        let opacity=unnamed.uSmoke.w*(1.0-t)*smoothstep(0.0,.09,t)*smoothstep(1.5,4.0,c.w);
        return Drop(unnamed.uSmokeColor,vec3f(cornerXY,opacity),vec4f(c.x+offset.x,-c.y-offset.y,(c.z+c.w)*.5,c.w));
    }
    let id=instance-unnamed.uSmokeCount;
    let r=vec3f(seed(id*3u),seed(id*3u+1u),seed(id*3u+2u));
    let along=f32(corner/2u);
    let side=f32(corner%2u)*2.0-1.0;
    var p:vec3f;
    var delta:vec3f;
    var strength:f32;
    if(id>=20800u) {
        // Runoff from the fly, canvas awning, warehouse eaves and gables.
        let row=(id-20800u)/44u;
        let a=unnamed.uGutters[2u*row];
        let b=unnamed.uGutters[2u*row+1u];
        let t=fract(r.y+air.x*(.63+.82*r.z));
        let q=t+.011+.015*r.y;
        let fall=vec3f(-.188,-4.18,0);
        p=mix(a,b,r.x)+fall*t*t;
        delta=fall*(q*q-t*t);
        strength=(.068+.38*r.y)*(1.0-smoothstep(.19,.75,t))*step(2.0,p.y)*(1.0+.63*smoothstep(.55,.96,r.y));
    } else {
        let size=vec2f(34,39);
        let xz=eye.xz+(fract(r.xz-eye.xz/size)-.5)*size;
        let v=fract(sin(r.z*534.3)*654.19);
        let h=fract(r.y-air.x*(9.0+4.0*v)/15.0)*15.0-1.0;
        p=vec3f(xz.x+h*.061+.11*sin(air.x*.71+.19*r.z*39.0),h+max(0.0,eye.y-7.0),xz.y);
        delta=vec3f(-.061,-1,0)*(.097+.21*v);
        strength=(.012+.092*v)*mix(1.3,.31,along)*smoothstep(1.0,4.0,project(p).w)
                 *(1.0-smoothstep(13.8,17.0,length(eye-p)))*(1.0-.7*smoothstep(5.0,25.0,eye.y));
    }
    let start=project(p);
    let finish=project(p+delta);
    var clip=mix(start,finish,along);
    let axis=(start.xy*finish.w-finish.xy*start.w)*unnamed.uViewport;
    let shift=vec2f(-axis.y,axis.x)/max(.001,length(axis))*side*clip.w*select(1.48,1.13,id>=20800u)/unnamed.uViewport;
    clip=vec4f(clip.x+shift.x,-clip.y-shift.y,(clip.z+clip.w)*.5,clip.w);
    var warm=0.0;
    for(var i=0;i<12;i++) {
        let light=unnamed.uLights[i];
        let diff=p-light.xyz;
        let d2=dot(diff,diff);
        warm+=light.w*max(0.0,1.0-d2*.26)/(1.0+d2*4.0);
    }
    let colour=vec3f(.35,.5,.66)+vec3f(.94,.42,.087)*min(3.0,warm)*air.z;
    return Drop(colour*(strength*air.y*air.w),vec3f(side,0,-1),clip);
}
