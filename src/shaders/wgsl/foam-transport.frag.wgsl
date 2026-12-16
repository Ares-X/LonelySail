// RG = surface thickness and entrained air. BA = residual horizontal
// velocity of the disturbed parcel, in metres/second.
struct gl_DefaultUniformBlock {
    uShift: vec4<f32>,
    uFlow: vec4<f32>,
    uPatch: vec4<f32>,
    uBands: array<vec4<f32>, 17>,
    uSteep: array<vec4<f32>, 5>,
    uFront: vec2<f32>,
    uLines: array<vec4<f32>, 24>,
    uLoads: array<vec4<f32>, 24>,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uHistory_image: texture_2d<f32>;
@group(1) @binding(2) var uHistory_sampler: sampler;

fn history(uv: vec2<f32>) -> vec4<f32> {
    let packed = textureSampleLevel(uHistory_image,uHistory_sampler,uv,0f);
    let sample = vec4(packed.xy,(packed.zw-vec2(.5f))*4f);
    return select(vec4(0f),sample,all(abs(uv-vec2(.5f)) < vec2(.5f)));
}

@fragment
fn main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let dt = field.uShift.z;
    let p = (uv - vec2(.5f))*field.uShift.w;
    let old = uv + field.uShift.xy;
    let q = (p + field.uPatch.xy)*.39269908f;
    let phase = field.uPatch.z;
    // Periodic curl: moving the tile by 256 m leaves every octave in phase.
    let shear = sin(q.yx * vec2(3f,5f) + phase*vec2(.87f,-.63f)) +
        .54f*sin(q.yx*vec2(11f,9f) - phase*vec2(.65f,.74f));
    let flow = history(old);
    let current = field.uFlow.xy + flow.zw + shear*(.04f+.21f*flow.x);
    let deep = history(old-current*(dt/field.uShift.w));
    let skin = history(old-(current+field.uFlow.zw)*(dt/field.uShift.w));
    var velocity = deep.zw*exp(-1.37f*dt);
    var thickness = max(0f,skin.x*exp(-dt*(.91f+.42f*shear.x)) - dt*.042f);
    var air = max(0f,deep.y*exp(-.22f*dt)-dt*.017f);
    // Break only on the compressing, elevated face. The forward rush
    // outlives that face and carries foam down it after the wave passes.
    if (dt>0f && field.uFront.x>0f) {
        var height=0f;
        var pressure=0f;
        var downhill=vec2(0f);
        for (var j=0i;j<17i;j++) {
            let band=field.uBands[j];
            let phase=dot(band.xy,p)+band.z;
            let lift=band.w*sin(phase);
            height += lift;
            pressure += lift*field.uSteep[j/4i][j%4i];
            downhill -= band.xy*(band.w*cos(phase));
        }
        let active=field.uFront.x*smoothstep(.26f,.84f,height/field.uFront.y);
        let lip=smoothstep(.25f,.52f,pressure+.042f*shear.x);
        let spill=active*lip*dt*(1.28f+.72f*shear.y);
        thickness += spill*(1f-thickness);
        air += .32f*spill*(1f-air);
        velocity = mix(velocity,downhill*1.15f+field.uFlow.zw,vec2(spill));
    }
    for(var i=0; i<i32(field.uPatch.w); i++){
        let line = field.uLines[i];
        let source = field.uLoads[i];
        let axis = line.zw-line.xy;
        let r = p-line.xy;
        let delta = r - axis*clamp(dot(r,axis)/max(.00001f,dot(axis,axis)),0f,1f);
        let d2 = dot(delta,delta)/(source.x*source.x);
        if(d2 < 4f) {
            let charge = source.y*exp(-1.4f*d2)*(.78f+.27f*shear.y);
            thickness += charge*(1f-thickness);
            air += charge*(1f-air);
            velocity = mix(velocity,source.zw+.36f*shear,vec2(min(1f,charge)));
        }
    }
    return vec4(thickness,air,velocity*.25f+vec2(.5f));
}
