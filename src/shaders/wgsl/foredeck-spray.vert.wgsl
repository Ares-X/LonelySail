// Position foredeck water as a rippling sheet, followed by separate droplets and mist.
// Hand-maintained WGSL. Preserve the ABI, numeric grouping, and device-portability patches.
struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uWaistRise: f32,
    uVP: mat4x4<f32>,
    uInvBoat: mat4x4<f32>,
    uKeyDir: vec3<f32>,
    uEye: vec3<f32>,
    uOrigin: vec4<f32>,
    uSide: vec4<f32>,
    uFore: vec4<f32>,
    uShape: vec4<f32>,
    uHit: vec4<f32>,
    uVelocity: vec3<f32>,
    uAir: vec3<f32>,
    uRight: vec3<f32>,
    uUp: vec3<f32>,
    uSlip: vec2<f32>,
    uWaterY: vec2<f32>,
    uPlatform: vec4<f32>,
    uAftTaper: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(6) @interpolate(flat) keyTransmission: f32,
    @location(5) @interpolate(flat) dropHighlight: vec2<f32>,
    @location(0) dropUV: vec2<f32>,
    @location(4) @interpolate(flat) kind: i32,
    @location(3) flight: f32,
    @location(2) opacity: f32,
    @builtin(position) gl_Position: vec4<f32>,
    @location(1) worldPosition: vec3<f32>,
}

@group(0) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1)
var uSkyReflection_sampler: sampler;
@group(0) @binding(0)
var uSkyReflection_image: texture_2d<f32>;
var<private> vKeyPass: f32;
var<private> vDropLight: vec2<f32>;
var<private> meshVertex: i32;
var<private> vUV: vec2<f32>;
var<private> vKind: i32;
var<private> vFlight: f32;
var<private> vOpacity: f32;
var<private> clipVertex: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vWorld: vec3<f32>;

fn waistRiseAt(z: f32) -> f32 {
    return ((unnamed.uWaistRise * smoothstep(-6.55f, -3.8f, z)) * (1f - smoothstep(7.4f, 10f, z)));
}

fn rand(k: f32) -> f32 {
    let seededSample = (k + unnamed.uOrigin.w);
    return fract((sin(((seededSample - (floor((seededSample / 1371.89f)) * 1371.89f)) * 28.31f)) * 4712.53f));
}

fn skyProbeUV(d: vec3<f32>) -> vec2<f32> {
    var poleLongitude: f32;
    if (dot(d.xz, d.xz) > 0.00000001f) {
        poleLongitude = atan2(d.x, d.z);
    } else {
        poleLongitude = 0f;
    }
    let az = poleLongitude;
    return vec2<f32>(((az / 6.2831855f) + 0.5f), (asin(clamp(d.y, 0f, 1f)) / 1.5707963f));
}

fn deckTransmission(rel: vec3<f32>, key: vec3<f32>, lod: f32) -> f32 {
    let reach = max(0f, (unnamed.uCloudBase - rel.y)) / max(key.y, 0.032f);
    let hit = rel + (key * reach);
    let probeUV = skyProbeUV((normalize(hit)));
    let probeTexel = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, probeUV, lod);
    return probeTexel.w;
}

fn positionForedeckWater() {
    var side: f32;
    var along: f32;
    var layer: f32;
    var variation: f32;

    var contactHeight: f32;
    var verticalVariation: f32;
    var acrossVariation: f32;
    var alongVariation: f32;
    var foldVariation: f32;
    var cloudSize: f32;

    var quadLongFactor: f32;

    let deckKeyTransmission = deckTransmission((unnamed.uOrigin.xyz - unnamed.uEye), unnamed.uKeyDir, 1.6f);
    vKeyPass = mix(0.14f, 1f, deckKeyTransmission);
    vDropLight = vec2<f32>(0f, 0f);
    let particleIndex = meshVertex / 6i;
    let vertexNumber = meshVertex;
    let corner = vertexNumber - (i32(floor((f32(vertexNumber) / f32(6i)))) * 6i);
    let uv = vec2<f32>(select(0f, 1f, (((corner == 1i) || (corner == 2i)) || (corner == 4i))), select(0f, 1f, (((corner == 2i) || (corner == 4i)) || (corner == 5i))));
    let sheet = particleIndex < 308i;
    let particleSeed = f32(particleIndex) + unnamed.uOrigin.w;
    // The first two point lattices are attached sheets. Later groups form the spray.
    if sheet {
        let gridParticle = particleIndex;
        let panelCell = gridParticle - (i32(floor((f32(gridParticle) / f32(154i)))) * 154i);
        side = select(1f, -1f, (particleIndex < 154i));
        let sideCell = panelCell;
        along = ((f32((sideCell - (i32(floor((f32(sideCell) / f32(22i)))) * 22i))) + uv.x) / 22f);
        layer = ((f32((panelCell / 22i)) + uv.y) / 7f);
        variation = 0.5f;
        vUV = vec2<f32>(along, layer);
        vKind = 0i;
    } else {
        let family = floor(f32(particleIndex - 308i) / 5f) + unnamed.uOrigin.w;
        let familySide = rand((family * 2.7f));
        side = select(1f, -1f, (familySide < 0.5f));
        let familyAlong = rand((family * 3.3f));
        let particleJitterAlong = rand((particleSeed * 1.17f));
        along = clamp((familyAlong + (0.22f * (particleJitterAlong - 0.5f))), 0f, 1f);
        let familyLayer = rand((family * 0.91f));
        let particleJitterLayer = rand((particleSeed * 0.87f));
        layer = clamp((familyLayer + (0.41f * (particleJitterLayer - 0.5f))), 0f, 1f);
        variation = rand((particleSeed * 1.7f));
        vUV = ((uv * 2f) - vec2(1f));
        let airborneParticleOffset = (particleIndex - 308i);
        vKind = select(1i, 2i, ((airborneParticleOffset - (i32(floor((f32(airborneParticleOffset) / f32(5i)))) * 5i)) == 0i));
    }
    let age = unnamed.uHit.x;
    let bias = side * unnamed.uHit.z;
    let power = unnamed.uHit.y * (1f - (0.72f * max(-(bias), 0f)));
    let delay = ((0.085f * along) + (0.085f * max(-(bias), 0f))) + ((0.17f + (0.065f * power)) * (1f - layer));
    let flightTime = max(0f, (age - delay));
    let launchStation = min((unnamed.uFore.w + (0.018f * unnamed.uShape.x)), (0.475f * unnamed.uShape.x)) - ((along * unnamed.uShape.x) * 0.17f);
    let halfBeam = (0.5f * unnamed.uShape.y) * pow(max(0.001f, (1f - (((2f * launchStation) / unnamed.uShape.x) * ((2f * launchStation) / unnamed.uShape.x)))), 0.62f);
    let launchAcross = side * (unnamed.uShape.w + (halfBeam * (0.93f + (0.07f * layer))));
    var worldPosition = (unnamed.uOrigin.xyz + (unnamed.uSide.xyz * (launchAcross - unnamed.uSide.w))) + (unnamed.uFore.xyz * (launchStation - unnamed.uFore.w));
    let initialHeight = worldPosition.y;
    if (side > 0f) {
        contactHeight = unnamed.uWaterY.y;
    } else {
        contactHeight = unnamed.uWaterY.x;
    }
    worldPosition.y = mix(initialHeight, contactHeight, 0.85f);
    worldPosition = (worldPosition + (unnamed.uVelocity * delay));
    let corrugation = (sin(((((13f * along) + (side * 2f)) + unnamed.uOrigin.w) + (1.4f * sin(((along * 7f) + side))))) * 0.075f) + (sin(((26f * along) - unnamed.uOrigin.w)) * 0.028f);
    var jet = ((2.25f + (2.3f * sqrt(power))) + (0.22f * min(unnamed.uHit.w, 6f))) * ((0.83f + (0.19f * sin((along * 3.14f)))) + corrugation);
    let contactLayer = layer;
    if sheet {
        verticalVariation = 1f;
    } else {
        verticalVariation = (0.78f + (0.46f * variation));
    }
    jet = (jet * (mix(0.63f, 1f, contactLayer) * verticalVariation));
    let outwardBasis = unnamed.uSide;
    let launchSide = side;
    let launchPower = power;
    if sheet {
        acrossVariation = 1f;
    } else {
        let sprayJitter = rand((particleSeed * 0.35f));
        acrossVariation = (0.45f + (1.3f * sprayJitter));
    }
    let acrossScale = acrossVariation;
    let forwardBasis = unnamed.uFore;
    let forePower = power;
    let foreStation = along;
    if sheet {
        alongVariation = 1f;
    } else {
        alongVariation = (0.6f + (0.9f * variation));
    }
    let horizontal = (((-(outwardBasis.xyz) * launchSide) * (0.23f + (0.42f * sqrt(launchPower)))) * acrossScale) - ((forwardBasis.xyz * ((0.4f + (0.92f * forePower)) + (0.56f * foreStation))) * alongVariation);
    let drag = select(0.68f, 1.45f, (vKind == 2i));
    let carry = (1f - exp((-(drag) * flightTime))) / drag;
    var entryV = (unnamed.uVelocity + horizontal) + vec3<f32>(0f, jet, 0f);
    let stationZ = (2f * launchStation) / unnamed.uShape.x;
    let entrySlope = (((1.24f * unnamed.uShape.y) / unnamed.uShape.x) * stationZ) * pow(max(0.001f, (1f - (stationZ * stationZ))), -0.38f);
    let normal = normalize(((unnamed.uSide.xz * side) + (unnamed.uFore.xz * entrySlope)));
    // Keep tangential drift while cancelling inward motion through the inclined hull.
    let slipVelocity = (entryV.xz + ((unnamed.uSlip - (normal * min(0f, dot(unnamed.uSlip, normal)))) * 0.68f));
    entryV[0u] = slipVelocity.x;
    entryV[2u] = slipVelocity.y;
    let foldSide = side;
    let foldBasis = unnamed.uSide;
    let foldPower = power;
    if sheet {
        foldVariation = 1f;
    } else {
        foldVariation = (0.3f + (1.3f * variation));
    }
    let fold = ((foldBasis.xyz * -(foldSide)) * (0.92f + (0.95f * foldPower))) * foldVariation;
    worldPosition = (worldPosition + ((((entryV - unnamed.uAir) * carry) + (unnamed.uAir * flightTime)) + (((fold + vec3<f32>(0f, -4.3f, 0f)) * flightTime) * flightTime)));
    let verticalSpeed = (((entryV[1u] - unnamed.uAir.y) * exp((-(drag) * flightTime))) + unnamed.uAir.y) - (8.6f * flightTime);
    vFlight = flightTime;
    vOpacity = (smoothstep(0f, 0.055f, (age - delay)) * (1f - smoothstep((0.42f + (0.08f * power)), (1.03f + (0.13f * power)), flightTime)));
    vOpacity = (vOpacity * (mix(0.46f, 1f, smoothstep(0.05f, 1f, power)) * (1f - (0.57f * max(-(bias), 0f)))));
    // Only the root stays connected. Once caught by the wind, neighbouring
    // layers have different flight times and must no longer span triangles.
    if sheet {
        vOpacity *= 1f - smoothstep(.055f, .17f, flightTime);
    }
    let newWaterPosition = worldPosition;
    var boatLocal = (unnamed.uInvBoat * vec4<f32>(newWaterPosition.x, newWaterPosition.y, newWaterPosition.z, 1f)).xyz;
    let station = (2f * boatLocal[2u]) / unnamed.uShape.x;
    var deck = ((0.62f + ((0.36f * max(station, 0f)) * max(station, 0f))) + ((0.08f * max(-(station), 0f)) * max(-(station), 0f))) * unnamed.uShape.z;
    let deckWaistRise = waistRiseAt(boatLocal[2u]);
    deck = (deck + deckWaistRise);
    let hullBeam = unnamed.uShape.y;
    if (station > 0f) {
        cloudSize = pow(max(0f, (1f - (station * station))), 0.62f);
    } else {
        cloudSize = sqrt(max(0f, (1f - ((unnamed.uAftTaper * station) * station))));
    }
    let rail = (0.5f * hullBeam) * cloudSize;
    let onHullStation = (abs(station) < 1f);
    let insideHullRail = onHullStation && (abs((abs(boatLocal[0u]) - unnamed.uShape.w)) < rail);
    var overDeck = insideHullRail;
    let withinPlatformBeam = (abs(boatLocal[0u]) < unnamed.uPlatform.x);
    let insidePlatformWidthAndBow = withinPlatformBeam && (boatLocal[2u] > unnamed.uPlatform.z);
    let withinPlatformFront = insidePlatformWidthAndBow;
    let abovePlatform = withinPlatformFront && (boatLocal[2u] < unnamed.uPlatform.w);
    // Catamaran platforms collect the same sheet in the space between their hulls.
    if abovePlatform {
        deck = unnamed.uPlatform.y;
        overDeck = true;
    }
    var radius = (0.0035f + ((0.009f * variation) * variation)) * (0.82f + (0.2f * power));
    if (vKind == 2i) {
        radius = ((0.022f + (0.047f * variation)) * (0.8f + (0.32f * power)));
    }
    let penetration = (deck + 0.035f) - boatLocal[1u];
    if ((overDeck && (penetration > 0f)) && (verticalSpeed < 0f)) {
        boatLocal[1u] = (deck + 0.018f);
        boatLocal[2u] = (boatLocal[2u] - min(0.2f, (penetration * 0.47f)));
        if !(sheet) {
            let impactFootprint = (boatLocal.xz + (((vUV * radius) * vec2<f32>(1.35f, 2.3f)) * (1f + min(0.9f, (penetration * 3f)))));
            boatLocal[0u] = impactFootprint.x;
            boatLocal[2u] = impactFootprint.y;
        }
        let boatInverse = unnamed.uInvBoat;
        worldPosition = (transpose(mat3x3<f32>(boatInverse[0].xyz, boatInverse[1].xyz, boatInverse[2].xyz)) * (boatLocal - unnamed.uInvBoat[3].xyz));
        vOpacity = (vOpacity * (0.77f * (1f - smoothstep(0.01f, 0.22f, penetration))));
    } else {
        if overDeck {
            vOpacity = (vOpacity * smoothstep(-0.03f, select(0.08f, radius, (vKind == 2i)), (boatLocal[1u] - deck)));
        }
        if !(sheet) {
            let velocity = (((entryV - unnamed.uAir) * exp((-(drag) * flightTime))) + unnamed.uAir) + ((fold + vec3<f32>(0f, -4.3f, 0f)) * (2f * flightTime));
            let axis = normalize((vec2<f32>(dot(velocity, unnamed.uRight), dot(velocity, unnamed.uUp)) + vec2<f32>(0.001f, 0.002f)));
            if (vKind == 2i) {
                quadLongFactor = 1.45f;
            } else {
                quadLongFactor = (1.1f + min(length(velocity) * .075f, .85f));
            }
            let stretch = quadLongFactor;
            let quad = (vec2<f32>(-(axis[1u]), axis[0u]) * vUV.x) + ((axis * vUV.y) * stretch);
            let projectedKey = vec2<f32>(dot(unnamed.uKeyDir, unnamed.uRight), dot(unnamed.uKeyDir, unnamed.uUp));
            vDropLight = (vec2<f32>(dot(projectedKey, vec2<f32>(-(axis[1u]), axis[0u])), (dot(projectedKey, axis) / stretch)) * 0.41f);
            worldPosition = (worldPosition + (((unnamed.uRight * quad[0u]) + (unnamed.uUp * quad[1u])) * radius));
        }
    }
    let particleCenter = worldPosition;
    clipVertex.gl_Position = (unnamed.uVP * vec4<f32>(particleCenter.x, particleCenter.y, particleCenter.z, 1f));
    vWorld = worldPosition;
    if !(sheet) {
        vOpacity = (vOpacity * smoothstep(.52f, 1.7f, clipVertex.gl_Position.w));
    }
    return;
}

@vertex
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    meshVertex = i32(gl_VertexIndex);
    positionForedeckWater();
    clipVertex.gl_Position.y = -(clipVertex.gl_Position.y);
    clipVertex.gl_Position.z = (clipVertex.gl_Position.z + clipVertex.gl_Position.w) * 0.5;
    return VertexOutput(vKeyPass, vDropLight, vUV, vKind, vFlight, vOpacity, clipVertex.gl_Position, vWorld);
}
