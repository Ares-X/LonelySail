// Small-scale occlusion from the resolved depth, in camera metres. Opposite
// horizons cancel on a tilted beach. A leaf metres in front casts no halo.
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uScale: vec2<f32>,
}
@group(1) @binding(0) var uDepth_image: texture_2d<f32>;
@group(1) @binding(1) var uDepth_sampler: sampler;
@group(1) @binding(2) var<uniform> unnamed: gl_DefaultUniformBlock;

fn distanceZ(uv: vec2<f32>) -> f32 {
    let z = textureSampleLevel(uDepth_image,uDepth_sampler,uv,0f).x;
    return unnamed.uProjZ.y/min(-.000001f,2f*z-1f+unnamed.uProjZ.x);
}

fn horizon(uv: vec2<f32>, z: f32, r: f32) -> f32 {
    let dz = z-distanceZ(uv);
    return dz*inverseSqrt(r*r+dz*dz)*(1f-smoothstep(.16f,.64f,abs(dz)));
}

@fragment
fn main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let z=distanceZ(uv);
    if (z>21f) { return vec4(0f); }
    var shade=0f;
    // Interleave the directions across a pixel quad so fine grass
    // doesn't leave eight displaced copies of its silhouette.
    let pixel = floor(uv*vec2<f32>(textureDimensions(uDepth_image,0)));
    let turn = dot(pixel-2f*floor(.5f*pixel),vec2(.38f,.72f));
    var axis=vec2(cos(turn),sin(turn));
    let rotate=mat2x2(vec2(.362f,.932f),vec2(-.932f,.362f));
    for(var i=0;i<8;i++){
        let radius=.034f+.18f*f32(i%3)/2f;
        let span=axis*radius*unnamed.uScale/z;
        let arc=horizon(uv+span,z,radius)+horizon(uv-span,z,radius);
        shade+=max(0f,arc-.085f);
        axis=rotate*axis;
    }
    return vec4(0f,0f,0f,(1f-smoothstep(10f,21f,z))*(1f-exp(-.155f*shade)));
}
