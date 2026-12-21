@fragment
fn main(@location(0) colour:vec3f,@location(1) shape:vec3f)->@location(0) vec4f {
    if(shape.z>=0.0){
        let a=shape.z*(1.0-smoothstep(0.0,1.0,length(shape.xy)));
        return vec4f(colour*a,a);
    }
    return vec4f(colour*(1.0-abs(shape.x)),0.0);
}
