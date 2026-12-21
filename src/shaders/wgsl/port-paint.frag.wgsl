// V6 finish.js, painted mode. Fog is integrated in port-mist before the rain pass.
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRes: vec2<f32>,
    uNight: f32,
    uStorm: f32,
    uExposure: f32,
    uPalette: array<vec4<f32>, 13>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uScene_image: texture_2d<f32>;
@group(1) @binding(2) var uScene_sampler: sampler;
@group(1) @binding(3) var uBloom_image: texture_2d<f32>;
@group(1) @binding(4) var uBloom_sampler: sampler;
@group(1) @binding(5) var uDepth_image: texture_2d<f32>;
@group(1) @binding(6) var uDepth_sampler: sampler;

fn eyeZ(p:vec2f)->f32 {
    let d=textureSample(uDepth_image,uDepth_sampler,p).x;
    return unnamed.uProjZ.y/min(-.000001,2.0*d-1.0+unnamed.uProjZ.x);
}
fn occlusion(p:vec2f,z:f32)->f32 {
    var ao=0.0;
    for(var i=0;i<8;i++) {
        let t=f32(i)*2.39996;
        let delta=vec2f(cos(t),sin(t))*(.005+f32(i)*.0029)*unnamed.uRes.y/unnamed.uRes;
        let d=(z-eyeZ(p+delta))/z;
        ao+=smoothstep(.001,.024,d)*(1.0-smoothstep(.035,.139,d));
    }
    return 1.0-ao*.078;
}
fn dither(cell:vec2f)->f32 {
    let x=u32(cell.x)&3u;
    let y=u32(cell.y)&3u;
    let flip=x^y;
    let b=((flip&1u)<<3u)+((y&1u)<<2u)+(flip&2u)+((y&2u)>>1u);
    return (f32(b)-7.5)/16.0;
}
fn frame(p:vec2f)->vec3f {
    return textureSample(uScene_image,uScene_sampler,p).rgb;
}
fn luma(c:vec3f)->f32 {return dot(c,vec3f(.28,.6,.12));}

@fragment
fn main(@location(0) v:vec2f)->@location(0) vec4f {
    let res=unnamed.uRes;
    let night=unnamed.uNight;
    let grid=round(768.0*res/res.y);
    let cell=floor(v*grid);
    let p=(cell+.5)/grid;
    let h=.236/768.0*res.y/res;
    let k=vec2f(h.x,-h.y);
    let raw=(frame(p+h)+frame(p-h)+frame(p+k)+frame(p-k))*.25;
    let z=eyeZ(p);
    var c=max(vec3f(0),raw)*unnamed.uExposure*occlusion(p,z);
    c+=textureSample(uBloom_image,uBloom_sampler,p).rgb*.259;
    c*=1.19-1.03*dot(v-.5,v-.5);
    c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
    c=pow(clamp(c,vec3f(0),vec3f(1)),vec3f(.4545));
    c=mix(vec3f(luma(c)),c,.84)*.965+.022+vec3f(-.003,.004,.009)*night;
    // Keep depth in the blue-grey rain while preserving the hot lamp cores.
    let shoulder=smoothstep(.16,.89,luma(c));
    c*=mix(vec3f(1),mix(vec3f(.89,.93,.96),vec3f(1.06,.98,.9),shoulder),night);
    // Cool the half-tones under the rain deck, leaving firelight in colour.
    let warm=smoothstep(.11,.47,c.r-c.b);
    let rainGrade=mix(vec3f(.64,.733,.82),vec3f(1.06,.93,.75),max(shoulder*shoulder,warm));
    c*=mix(vec3f(1),rainGrade,unnamed.uStorm);
    c*=1.0-unnamed.uStorm*.33*(1.0-shoulder);
    let l=luma(c);
    let q=c+dither(cell)*(.009+.013*night);
    var err=100.0;
    var best=vec3f(0);
    for(var i=0;i<13;i++) {
        let stop=unnamed.uPalette[i].rgb;
        let d=(q-stop)*vec3f(.55,.77,.33);
        if(dot(d,d)<err) {err=dot(d,d);best=stop;}
    }
    let paint=floor(q*32.0+.5)/32.0;
    c=mix(paint,best,.112)+max(vec3f(0),paint-.74)*.19;
    let px=1.0/grid;
    let back=max(eyeZ(p+vec2f(px.x,0)),eyeZ(p+vec2f(0,px.y)));
    if(back>z*1.14 && l<.61) {c*=.79;}
    return vec4f(c,1);
}
