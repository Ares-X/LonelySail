// A lamp scattered once by the fog. Along a view ray that passes the flame at distance `off`, the light gathered from
// a point source falling off as one over the distance squared has a closed form in the angle the ray subtends at the
// flame. low-sea-mist.frag.wgsl takes from it, at the mist's low resolution, the lighthouse's glow and the far field of
// the ship's lantern; lantern-fog.frag.wgsl walks the lantern's near field, inside LAMP_REACH, at full size, where the
// vessel's shadow and the fog's own unevenness show. Each includes this text (tools/wgsl-sources.cjs) and declares
// uEye, uForward and uInvRotationVP in its uniform block, and forwardDepth.

// Radiant intensity at one metre from the ship's lantern.
const LAMP = vec3<f32>(6.5f, 3.9f, 1.7f);
// The rotating beams are drawn separately. Spread only their combined power
// through the isotropic halo: two cones occupy 1 - cos(half-angle) of a sphere.
// Use the same outer angle as the beam on the water in ocean.frag.wgsl.
const BEACON = vec3<f32>(5200f, 4470f, 3430f) * (1f - 0.9975f);
const LAMP_REACH = 22f;

struct LampRay {
    ray: vec3<f32>,
    // Distance along the ray to the first surface, and to the point nearest the flame.
    reach: f32,
    along: f32,
    off: f32,
    // The angles at the flame, from the perpendicular, between which the ray runs within `radius` of it; equal when it misses.
    inside: vec2<f32>,
}

fn lampRay(uv: vec2<f32>, flame: vec3<f32>, radius: f32) -> LampRay {
    let h = unnamed.uInvRotationVP * vec4<f32>(uv * 2f - vec2(1f), 1f, 1f);
    let ray = normalize(h.xyz / vec3(h.w));
    let reach = min(760f, forwardDepth(uv) / max(0.18f, dot(ray, unnamed.uForward)));
    let lamp = flame - unnamed.uEye;
    let along = dot(lamp, ray);
    // The glass, within arm's reach, is the nearest the fog comes to the flame.
    let off = sqrt(max(dot(lamp, lamp) - along * along, 0f) + 0.16f);
    let half = sqrt(max(radius * radius - off * off, 0f));
    let first = clamp(along - half, 0f, reach);
    let last = clamp(along + half, 0f, reach);
    return LampRay(ray, reach, along, off, vec2<f32>(atan((first - along) / off), atan((last - along) / off)));
}

// The light gathered along the whole ray outside `radius`, per unit of intensity and of the fog's scattering
// coefficient `sigma`, dimmed by the fog over the path from the flame to the ray and on to the eye.
fn lampGlow(uv: vec2<f32>, flame: vec3<f32>, radius: f32, sigma: f32) -> f32 {
    let l = lampRay(uv, flame, radius);
    let gathered = (atan((l.reach - l.along) / l.off) + atan(l.along / l.off) - (l.inside.y - l.inside.x)) / l.off;
    return sigma * gathered * exp(-sigma * (l.off + clamp(l.along, 0f, l.reach)));
}
