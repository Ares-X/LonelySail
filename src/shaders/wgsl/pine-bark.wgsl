// Stagger short fissures across longer ones. The groove edges fray, but
// the bark phase is tied to the tree, independent of camera rebasing.
fn barkGrain(q: vec2<f32>) -> f32 {
    let i=floor(q);
    let f=smoothstep(vec2(0f),vec2(1f),fract(q));
    let h=fract(sin(dot(i,vec2(1f,57f))+vec4(0f,1f,57f,58f))*1234.67f);
    return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}

fn pineBark(p: vec3<f32>) -> f32 {
    let x=dot(p.xz,vec2(.75f,.66f));
    let y=dot(p.xz,vec2(-.66f,.75f));
    let chip=barkGrain(vec2(82f*x,35f*p.y+27f*y));
    let warp=barkGrain(vec2(27f*y,14f*p.y+7f*x));
    let seam=barkGrain(vec2(23f*x+1.47f*warp,8f*p.y+4f*y)+.41f*chip);
    let plate=smoothstep(.027f,.17f,abs(seam-.48f)+.09f*(chip-.5f));
    return .13f+.42f*plate+.3f*chip+.23f*warp+.26f*seam;
}
