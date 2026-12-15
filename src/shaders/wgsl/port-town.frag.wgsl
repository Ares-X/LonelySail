struct gl_DefaultUniformBlock {
    uSunDir: vec3<f32>,
    uSun: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoon: vec3<f32>,
    uSky: vec3<f32>,
    uGround: vec3<f32>,
    sceneFogColor: vec3<f32>,
    sceneFog: f32,
    sceneWet: f32,
    sceneStorage: f32,
    uNight: f32,
    uLights: array<vec4<f32>, 8>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

fn hashCell(p: vec2f) -> f32 {
    let q = fract(vec3f(p.xyx) * vec3f(0.1031,0.103,0.0973));
    let r = q + dot(q,q.yzx+33.33);
    return fract((r.x+r.y)*r.z);
}
fn stain(p: vec2f) -> f32 {
    let a=floor(p);
    let t=fract(p);
    let u=t*t*(3.0-2.0*t);
    return mix(mix(hashCell(a),hashCell(a+vec2f(1,0)),u.x),
               mix(hashCell(a+vec2f(0,1)),hashCell(a+vec2f(1,1)),u.x),u.y);
}

@fragment
fn main(@location(0) p: vec3<f32>, @location(1) normal: vec3<f32>,
        @location(2) surface: vec3<f32>, @location(3) colour: vec3<f32>,
        @location(4) ray: vec3<f32>) -> @location(0) vec4<f32> {
    let n=normalize(normal);
    let v=normalize(ray);
    let range=length(ray);
    let night=unnamed.uNight;
    let wet=unnamed.sceneWet;
    let plane=select(vec2f(p.x+p.z,p.y),p.xz,abs(n.y)>0.65);
    let patch=stain(plane*1.9);
    let wear=stain(plane*8.0);
    let uv=surface.xy;
    let aa=length(fwidth(uv));
    let detail=1.0-smoothstep(0.02,0.12,aa);
    let material=round(surface.z);
    let timber=material==1.0 || material==5.0;
    var base=colour*(0.63+0.4*patch+0.18*wear);
    if(timber) {
        let fibre=stain(vec2f(uv.x*3.6,uv.y*71.0+patch*1.4));
        let bleaching=stain(uv*vec2f(1.4,14.0));
        base *= 0.49+bleaching*0.57+detail*(fibre-0.5)*0.52;
        if(material==5.0) {
            // Cupped board edges dry first. Darken the split and leave
            // a worn shoulder alongside it, softened as the board recedes.
            let edge=abs(uv.y)*8.0;
            base*=1.0+detail*(0.24*smoothstep(0.74,0.94,edge)-0.66*smoothstep(0.93,1.0,edge));
        }
        base=mix(base,vec3f(0.29,0.26,0.21),0.14*smoothstep(0.58,0.88,bleaching));
    }
    if(material==2.0) {
        let courses=(plane+0.018*vec2f(wear,patch))*vec2f(1.67,3.4);
        let block=vec2f(courses.x+0.5*floor(courses.y),courses.y);
        let joint=abs(fract(block)-0.5);
        let edge=smoothstep(0.437,0.49,max(joint.x,joint.y));
        base *= 0.43+0.42*hashCell(floor(block))-0.23*edge*(0.45+0.55*detail);
    }
    let skylight=mix(unnamed.uGround,unnamed.uSky,0.48+0.49*n.y);
    let ambient=skylight*0.32+night*vec3f(0.042,0.071,0.114);
    let sun=unnamed.uSun*max(0.0,dot(n,unnamed.uSunDir));
    let moon=unnamed.uMoon*max(0.0,dot(n,unnamed.uMoonDir));
    var result=base*(ambient+0.32*(sun+moon))*(1.0-0.29*wet);
    let gold=vec3f(1.0,0.456,0.145);
    let film=select(0.36+0.67*patch,0.24+0.54*patch-0.17*abs(uv.y)*8.0,material==5.0);
    let pool=(0.04+wet)*smoothstep(0.52,0.94,n.y)*film;
    let fresnel=pow(1.0-clamp(dot(n,v),0.0,1.0),4.0);
    result+=pool*(0.06+0.35*fresnel)*(ambient+unnamed.uSky*0.17);
    if(night>0.0 && range<110.0) {
        let fade=night*(1.0-smoothstep(70.0,110.0,range));
        let broken=normalize(n+vec3f(patch-0.5,0.0,wear-0.5)*pool*0.26);
        let reflected=reflect(-v,broken);
        for(var i=0;i<8;i++) {
            let lamp=unnamed.uLights[i];
            let delta=lamp.xyz-p;
            let d2=dot(delta,delta);
            let light=delta*inverseSqrt(d2+0.0001);
            let diffuse=(0.08+max(dot(light,n),0.0))/(1.0+1.6*d2);
            let glint=pow(max(0.0,dot(light,reflected)),18.0+patch*36.0);
            result+=gold*fade*lamp.w*(base*diffuse*0.41+pool*glint*(0.36+wear*0.8)/(1.0+d2*0.26));
        }
    }
    if(material==3.0) {
        let flame=exp(-4.5*dot(uv-0.46,uv-0.46));
        result+=gold*night*(0.09+flame*(0.45+patch*0.54));
    }
    if(material==4.0) { result+=gold*(0.36+night*3.4); }
    let fog=1.0-exp(-unnamed.sceneFog*range);
    return vec4f(mix(result,unnamed.sceneFogColor,fog)*unnamed.sceneStorage,1.0);
}
