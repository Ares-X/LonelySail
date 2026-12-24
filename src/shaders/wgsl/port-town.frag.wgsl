diagnostic(off, derivative_uniformity);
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
    uLamp: f32,
    uHaze: f32,
    uTime: f32,
    uDeckY: f32,
    uMirror: f32,
    uInhabitants: f32,
    uContactAt: vec3<f32>,
    uFeet: array<vec4<f32>, 4>,
    uLights: array<vec4<f32>, 12>,
    uCasts: vec2<f32>,
    uKeyVP: mat4x4<f32>,
    uLampVP: array<mat4x4<f32>, 6>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uBoardMirror_image: texture_2d<f32>;
@group(1) @binding(2) var uBoardMirror_sampler: sampler;
@group(1) @binding(3) var uFootprint_image: texture_2d<f32>;
@group(1) @binding(4) var uFootprint_sampler: sampler;

@group(1) @binding(5) var uWood_image: texture_2d_array<f32>;
@group(1) @binding(6) var uWood_sampler: sampler;
@group(1) @binding(7) var uKeyDepth_image: texture_depth_2d_array;
@group(1) @binding(8) var uKeyDepth_sampler: sampler_comparison;
@group(1) @binding(9) var uLampDepth_image: texture_depth_2d_array;
@group(1) @binding(10) var uLampDepth_sampler: sampler_comparison;
@group(1) @binding(11) var uCoastSurface_image: texture_2d_array<f32>;
@group(1) @binding(12) var uCoastSurface_sampler: sampler;
@group(1) @binding(13) var uHall_image: texture_2d_array<f32>;
@group(1) @binding(14) var uHall_sampler: sampler;

fn keyVisibility(p:vec3f,n:vec3f)->f32 {
    if(unnamed.uCasts.x<.5){return 1.0;}
    let q=(unnamed.uKeyVP*vec4f(p+.018*n,1)).xyz*.5+.5;
    let edge=max(abs(q.x-.5),abs(q.y-.5));
    if(edge>.5 || q.z<=0.0 || q.z>=1.0){return 1.0;}
    var sum=0.0;
    for(var y=-1;y<=1;y++){
        for(var x=-1;x<=1;x++){
            let uv=q.xy+vec2f(f32(x),f32(y))*(1.62/f32(textureDimensions(uKeyDepth_image).x));
            sum+=textureSampleCompareLevel(uKeyDepth_image,uKeyDepth_sampler,uv,0,q.z-.00016);
        }
    }
    return mix(sum/9.0,1.0,smoothstep(.40,.50,edge));
}

fn lampVisibility(p:vec3f,n:vec3f)->f32 {
    if(unnamed.uCasts.y<.5){return 1.0;}
    let offset=p+.016*n;
    let d=offset-unnamed.uLights[0].xyz;
    let a=abs(d);
    if(max(a.x,max(a.y,a.z))<.48 || dot(d,d)>60.84){return 1.0;}
    var face=select(4,5,d.z<0.0);
    if(a.x>=max(a.y,a.z)){face=select(0,1,d.x<0.0);}
    else if(a.y>=a.z){face=select(2,3,d.y<0.0);}
    let h=unnamed.uLampVP[face]*vec4f(offset,1);
    let q=h.xyz/h.w*.5+.5;
    var sum=0.0;
    for(var y=-1;y<=1;y+=2){
        for(var x=-1;x<=1;x+=2){
            let uv=q.xy+vec2f(f32(x),f32(y))*(1.25/f32(textureDimensions(uLampDepth_image).x));
            sum+=textureSampleCompareLevel(uLampDepth_image,uLampDepth_sampler,uv,face,q.z-.00085);
        }
    }
    return mix(.09+.91*sum*.25,1.0,smoothstep(6.4,7.8,length(d)));
}

// Three's derivative tangent frame follows each member, including mirrored end grain.
fn timberNormal(n:vec3f,p:vec3f,uv:vec2f,map:vec3f,strength:f32)->vec3f {
    let a=cross(dpdy(p),n);
    let b=cross(n,dpdx(p));
    let t=a*dpdx(uv).x+b*dpdy(uv).x;
    let s=a*dpdx(uv).y+b*dpdy(uv).y;
    let scale=inverseSqrt(max(1e-18,max(dot(t,t),dot(s,s))));
    return normalize((t*map.x+s*map.y)*(strength*scale)+n*map.z);
}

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


// V6 wet-deck.js. Preserve the sawn coordinates through batching; filter
// subpixel fibres without letting them modulate the specular normal.
fn detailWeight(uv:vec2f)->f32 {
    let span=fwidth(uv);
    return 1.0-smoothstep(.22,.86,max(span.x,span.y));
}
fn fibreNoise(uv:vec2f)->f32 {return mix(.5,stain(uv),detailWeight(uv));}
fn turbulence(p:vec2f)->f32 {
    return .52*stain(p)+.27*stain(p*2.26)+.14*stain(p*4.6)+.07*stain(p*8.5);
}
fn rainRing(p:vec2f,t:f32)->f32 {
    let grid=mat2x2f(.8,.6,-.6,.8)*p*3.6;
    let cell=floor(grid);
    let id=hashCell(cell);
    let age=fract(t*(.78+.57*id)+hashCell(cell+19.0));
    let centre=.23+.54*vec2f(hashCell(cell+7.0),hashCell(cell-4.0));
    let d=length(fract(grid)-centre);
    let band=1.0-smoothstep(.004,.038,abs(d-.204*age));
    return band*detailWeight(grid*7.0)*smoothstep(0.0,.09,age)*(1.0-age);
}
fn wetDeck(light:vec3f,p:vec3f,n:vec3f,eye:vec3f,range:f32,cut:vec4f,screen:vec3f,albedo:f32,rough:f32,visibility:f32)->vec3f {
    var colour=light;
    let top=smoothstep(.4,.8,n.y);
    let wet=unnamed.sceneWet;
    let l=cut.x;
    let s=cut.y;
    let seed=cut.w;
    let end=min(l,-cut.z-l);
    let key=seed+step(-cut.z*.5,l)*.394;
    let along=l+seed*17.0;
    let fibre=s+.068*sin(along*3.0)+.115*stain(vec2f(along*1.45,seed));
    let grain=fibreNoise(vec2f(along*2.6,fibre*4.2+seed*31.0));
    let pores=fibreNoise(vec2f(along*9.8,fibre*22.0));
    let flake=smoothstep(.27,.77,.68*pores+.32*grain);
    let margin=min((1.0-abs(s))*.127,end);
    let wear=1.0-smoothstep(.002,.012+.033*flake,margin);
    let span=clamp(fwidth(margin),.001,.081);
    let seam=(1.0-smoothstep(0.0,.01+span*.58,margin))*.01/(.01+.58*span);
    let split=abs(s-.54*sin(37.0*key)-.029*sin(end*26.0)-.048*grain);
    let crack=detailWeight(vec2f(l,s)*7.0)*(1.0-smoothstep(.006,.038,split))*(1.0-smoothstep(.02,.18+.47*fract(29.0*key),end));
    let pin=vec2f(end-.086-.018*sin(key*37.0+sign(s)),(abs(s)-.53-.069*sin(31.0*key))*.125);
    let radius=length(pin);
    let nail=1.0-smoothstep(.009,.014,radius);
    let rust=1.0-smoothstep(.01,.036+.011*grain,radius);
    let metal=detailWeight(pin*53.0)*(1.0-smoothstep(.002,.006,abs(radius-.009)))*smoothstep(-.004,.007,pin.y);
    // Worn arrises are thinner than a pixel across the quay. Do not outline every board there.
    let weathered=wear*(.28+.62*flake)*.02/(.012+span);
    colour*=mix(vec3f(1),vec3f(.6,.34,.24),rust)*(.89+.16*grain+.06*pores);
    colour+=top*(weathered*(colour*.75+vec3f(.018,.014,.009))+.12*metal);

    let relief=smoothstep(.044,.195,albedo)-.5;
    let blot=turbulence(mat2x2f(.96,.28,-.28,.96)*p.xz*vec2f(1.31,2.07));
    let wash=fibreNoise(vec2f(along*1.95,1.53*fibre+seed*29.0));
    let run=fibreNoise(vec2f(along*6.6+fibre*.73,fibre*9.1+seed*72.0));
    let height=unnamed.uDeckY+select(0.0,.075,p.z< -55.32);
    // Shallow water gathers in the cupped centre. Coherent streaks follow
    // each board, with sub-pixel breaks fading along the line of sight.
    let streak=fibreNoise(vec2f(along*12.0+grain*1.7,seed*19.0+fibre*3.1));
    let film=.61*blot+.22*wash+.17*grain-(p.y-height)*14.0;
    let far=smoothstep(16.0,42.0,range);
    let pool=mix(smoothstep(.31,.66,film+.16*relief+.24*(run-.5)+.17*(streak-.5)),.42,.7*far);
    let ring=rainRing(p.xz,unnamed.uTime)*smoothstep(.6,1.0,wet)*smoothstep(.25,.8,pool);
    let slope=n.xz*(.91-.37*pool);
    let uv=screen.xy/screen.z*.5+.5+slope*vec2f(.11,.33)
           +vec2f(.009*(wash-.5),.046*(wash-.5)+.028*(blot-.5)+.019*ring+.029*(run-.5)+.018*relief+.027*(streak-.5));
    var ref=vec3f(0);
    if(unnamed.uMirror>0.0) {
        ref=textureSampleLevel(uBoardMirror_image,uBoardMirror_sampler,uv,2.41-1.63*pool+.9*(rough-.58)).rgb/unnamed.sceneStorage;
        // Old boards drink the grey of the sky. Lamps and lit windows still carry.
        ref*=mix(.4,1.3,smoothstep(.07,.45,max(ref.r,max(ref.g,ref.b))));
    }
    let f=pow(max(0.0,1.0-abs(eye.y)),2.0);
    let r=wet*(.075+.98*f)*(.027+pool*1.21);
    let broken=.11+1.27*smoothstep(.22,.8,.34*wash+.24*grain+.2*run+.22*streak+.34*relief)+.77*ring;
    var amber=0.0;
    let acrossView=vec2f(eye.z,-eye.x)/max(length(eye.xz),.0001);
    for(var i=0;i<12;i++) {
        let lamp=unnamed.uLights[i];
        let delta=lamp.xyz-p;
        let halfV=normalize(eye+normalize(delta));
        let across=dot(halfV.xz,acrossView)+.031*(wash-.5)+.014*relief-.26*slope.x;
        let lobe=1.0+390.0*across*across+5.2*dot(halfV.xz,halfV.xz);
        amber+=lamp.w*select(1.0,visibility,i==0)/(lobe*lobe*(2.0+dot(delta,delta)));
    }
    let glint=vec3f(1,.32,.066)*amber*(21.8*broken)*unnamed.uLamp+vec3f(.045,.064,.081)*(f*.42*pool+.32*ring);
    let sky=vec3f(.02,.031,.043)*f*(pool*.4+.026+.5*weathered);
    colour=colour*(1.0-wet*(.62-.12*pool))+top*(r*ref+wet*((.13+pool)*glint+sky));
    colour*=mix(.52,1.0,top)*(1.0-.84*crack)*(1.0-.82*seam*top)*(1.0-.84*nail);
    let rim=1.0-smoothstep(.002,.009+span,abs(margin-.014));
    let lip=pow(max(0.0,1.0-abs(dot(eye,n))),3.0);
    let catchLight=rim*(.009/(.009+span))*smoothstep(.27,.78,grain+.26*relief);
    return colour+top*wet*(.09+lip)*vec3f(.046,.075,.11)*(weathered+2.35*catchLight);
}

// V6 glazing.js. Keep the light, interior shelves and the shopkeeper on
// different planes, seen through the condensate on the outside of the pane.
fn glazing(p:vec3f,n:vec3f,v:vec3f,surface:vec4f)->vec3f {
    let size=surface.zw-vec2f(10,0);
    let facing=max(.12,dot(n,v));
    let slope=vec2f(dot(vec3f(n.z,0,-n.x),v),v.y)/facing;
    let xy=surface.xy;
    let metre=xy*size;
    let seed=floor(dot(p,n)*5.0);
    let salt=fibreNoise(metre*vec2f(47,2.5));
    let wet=unnamed.sceneWet;
    let drop=fibreNoise(metre*vec2f(121,12)+vec2f(0,.93*unnamed.uTime*wet));
    // Metres from the centre of the opening, on planes farther into the room.
    let centre=(xy-.5)*size-vec2f(.02*(salt-.5),.012*drop);
    let sill=centre-slope*.2;
    let table=centre-slope*.8;
    let shelf=centre-slope*1.35;
    let wall=centre-slope*2.1;
    let broad=size.x>3.0;
    let lamp=vec2f(select(.32*size.x*sin(seed*27.0),.2*size.x,broad),.17*size.y);
    let r=dot(table-lamp,table-lamp);
    let near=dot(shelf-lamp,shelf-lamp);
    let far=dot(wall-lamp,wall-lamp);
    // Planked back wall, falling off into the corners of the room.
    let plank=hashCell(vec2f(floor(wall.x*5.5),seed));
    var flame=(.035+.6/(1.0+3.3*far))*(.5+.42*plank)*(1.0-.5*smoothstep(.42,.5,abs(fract(wall.x*5.5)-.5)));
    flame*=1.0-.75*smoothstep(.02,-.02,abs(wall.y-.52*size.y+.12)-.07);
    // Two shelves of crocks. Those beside the lamp catch it on one side.
    for(var i=0;i<2;i++) {
        let y=shelf.y-size.y*(-.2+.3*f32(i));
        let u=shelf.x*6.1+f32(i)*3.7;
        let id=hashCell(vec2f(floor(u),seed+f32(i)*7.0));
        let across=abs(fract(u)-.5);
        let tall=.05+.17*id;
        let body=(1.0-smoothstep(.3+.12*id,.35+.12*id,across))*step(0.0,y)*step(y,tall);
        let neck=(1.0-smoothstep(.1,.15,across))*step(tall-.01,y)*step(y,tall+.05);
        let crock=max(body,neck)*step(.2,id);
        let glaze=(.04+.34*id*id/(1.0+4.0*near))*(.45+.9*fract(u));
        flame=mix(flame,glaze,crock);
        flame=mix(flame,.035+.11/(1.0+5.0*near),(1.0-smoothstep(.014,.024,abs(y+.016))));
    }
    // Someone sits between the lamp and the glass in a few of the rooms.
    let guest=hashCell(vec2f(seed,41));
    if(broad || guest>.56) {
        for(var i=0;i<select(1,3,broad);i++) {
            let place=select(size.x*(guest-.78),size.x*(.33-.27*f32(i))+.11*f32(i*i),broad);
            let q=table-vec2f(place,-.5*size.y+.3);
            let head=length((q-vec2f(.02*sin(unnamed.uTime*.31+f32(i)*2.0),.21))*vec2f(1,.86))-.098;
            let coat=length((q+vec2f(0,.13))*vec2f(.8,.7))-.19;
            let edge=min(head,coat);
            flame=mix(.02+.1*smoothstep(-.03,0.0,edge)/(1.0+3.0*r),flame,smoothstep(-.012,.012,edge));
        }
    }
    flame+=.2/(1.0+11.0*r)+3.6*exp(-85.0*r);
    // Bottles and a candle-end on the sill, close behind the glass.
    let t=sill.x*5.2+seed;
    let jars=hashCell(vec2f(floor(t),seed));
    let base=sill.y+.5*size.y;
    let jar=(1.0-smoothstep(.2,.27,abs(fract(t)-.5)))*step(base,.07+.16*jars);
    let neck=(1.0-smoothstep(.07,.11,abs(fract(t)-.5)))*step(base,.14+.18*jars);
    flame*=mix(1.0,.11,max(jar,neck)*step(.42,jars));
    // Thin curtains, drawn back unevenly.
    let drawn=.09+.17*hashCell(vec2f(seed,3))+.04*sin(metre.y*4.0+seed);
    let cloth=select(1.0-smoothstep(drawn-.02,drawn+.015,min(xy.x,1.0-xy.x)),0.0,broad || size.y>2.0);
    flame=mix(flame,(.1+.2/(1.0+3.0*r))*(.55+.45*sin(metre.x*62.0+2.0*sin(metre.y*3.0))),cloth*.86);
    let frame=min(xy,1.0-xy);
    let grime=smoothstep(.0,.075,min(frame.x,frame.y)+.054*(drop-.5));
    let glass=(.44+.56*grime)*(.74+.33*salt+.11*drop);
    let sky=(1.0-facing)*(1.0-facing)+.07;
    // Different hearths catch at different stages of twilight. Seed from
    // the wall plane, never the camera or the individual pane.
    let hearth=hashCell(vec2f(seed,round(size.x*4.0)));
    let glow=smoothstep(.01+.28*hearth,.8,unnamed.uLamp)*(.95+.95*hearth+.25*wet);
    return mix(vec3f(1,.27,.055),vec3f(1,.43,.135),smoothstep(.1,.9,flame))*flame*glass*glow+
           // By day the old uneven panes hold a pale piece of the sky, brighter toward the top.
           vec3f(.036,.072,.1)*sky*(.42+salt*.7+wet*.34*drop)+
           vec3f(.09,.105,.113)*(1.0-smoothstep(0.0,.3,unnamed.uLamp))*step(size.y,2.0)*glass*smoothstep(-.15,.75,xy.y+.32*(hashCell(vec2f(floor(xy.x*4.0),seed))-.5)+.12*sin(metre.x*7.0+metre.y*3.0));
}


// V6 timber.js. Wear follows each member's grain and the actual sawn edges.
struct Timber {
    diffuse: vec3f,
    rough: f32,
    sheen: vec3f,
}
fn oldTimber(colour:vec3f,pos:vec3f,n:vec3f,v:vec3f,span:f32,cut:vec4f,seed:f32,rough:f32,teal:f32)->Timber {
    let wet=unnamed.sceneWet;
    let p=pos.xy+pos.z*vec2f(.655,.037);
    let dims=vec2f(cut.z-20.0,-cut.w-1.0);
    let gap=max(vec2f(0),dims-abs(cut.xy));
    let end=gap.x;
    let edge=gap.y;
    let shaped=step(.003,dims.y);
    var fibre=cut.xy+seed*vec2f(19,5);
    fibre.y+=.006*stain(fibre*vec2f(5,9))+.004*sin(7.0*fibre.x);
    // Grain and chipped edges are finer than a pixel from the bay. Settle them to their mean
    // there, or each step of the boat picks out a different scatter of bright fibres.
    let near=1.0-smoothstep(.025,.075,span);
    let grain=mix(.5,fibreNoise(fibre*vec2f(5,162)),near);
    let ripple=mix(.5,fibreNoise(fibre*vec2f(27,336)),near);
    let salt=mix(.5,turbulence(fibre*vec2f(2.8,19)),near);
    let flake=smoothstep(.36,.72,.38*grain+.23*ripple+.39*salt);
    let seam=near*(1.0-smoothstep(.001,.008,min(edge,end)));
    // The lit upper edge of a clapboard or shake is thinner than a pixel from the bay. Let it
    // sink into the wall there instead of flickering in and out.
    let speck=step(dims.y,.06)*smoothstep(.45,.8,n.y)*smoothstep(.5,1.6,span/max(.004,2.0*dims.y));
    let lip=near*(1.0-smoothstep(0.0,.014+.026*flake,min(edge,end)))*shaped;
    let drops=stain(p*vec2f(23,1.4));
    let damp=smoothstep(.26,.78,.65*turbulence(p*1.97)+.35*drops);
    let scars=smoothstep(.56,.71,salt*.53+ripple*.21+grain*.26)*shaped;
    // Each member was cut, tarred or replaced in its own year, so not all of them show salt.
    let years=.25+1.05*hashCell(vec2f(floor(seed*97.0),23));
    let bare=years*max(.8*scars,smoothstep(.484,.678,.32*salt+.14*ripple+.13*grain+.13*lip+.19*damp+.048*teal)*shaped);
    let runoff=smoothstep(.63,.86,drops*.62+stain(p*vec2f(5,.7))*.38);
    let pin=vec2f(end-.107-.021*sin(seed*19.0),abs(cut.y)-dims.y*.48);
    let hardware=near*smoothstep(.28,.52,dims.x)*smoothstep(.045,.075,dims.y)*(1.0-smoothstep(.16,.22,dims.y));
    let pinhole=(1.0-smoothstep(.006,.012,length(pin)))*hardware;
    let oxide=(1.0-smoothstep(.012,.068,length(pin*vec2f(1.8,.87))))*hardware;
    let split=abs(cut.y+.53*dims.y*sin(seed*141.0)+.006*grain+.004*sin(17.0*end));
    let crack=(1.0-smoothstep(.001,.004,split))*(1.0-smoothstep(.05,.45,end))*hardware;
    let base=smoothstep(-.1,.56,pos.y-unnamed.uDeckY+.22*drops);
    var c=colour*mix(vec3f(1.2),vec3f(.95,1.24,1.32),teal);
    // Salt lifts the fibres on exposed faces. Keep cool painted boards
    // intact between chips rather than laying orange scratches over them.
    let silver=smoothstep(.22,.79,.59*damp+.41*salt);
    let exposed=mix(vec3f(.135,.1,.075),vec3f(.225,.217,.2),silver);
    c=mix(c,exposed*(.71+.51*grain),bare*mix(.59,.32,teal));
    c*=mix(.43,1.0,base)*(.87+.28*grain-.26*runoff*wet);
    c*=mix(vec3f(1),vec3f(.6,.32,.2),oxide)*(1.0-.7*max(crack,pinhole))*(1.0-.48*seam*shaped);
    let up=smoothstep(.23,.78,n.y);
    let moss=smoothstep(.53,.79,.74*damp+.26*salt)*max(up,1.0-base);
    c*=mix(vec3f(1),vec3f(.36,.57,.26),.79*moss);
    let rim=pow(clamp(1.0-dot(n,v),0.0,1.0),3.0);
    let sheen=.21+.79*smoothstep(.23,.81,damp*.62+grain*.38);
    let sky=smoothstep(-.12,.55,reflect(-v,n).y);
    // A whole wet facade should not outline every board. Broad patches of
    // flaking paint expose silver edges, with most glints on upward faces.
    let chips=years*smoothstep(.35,.74,.41*flake+.36*damp+.23*stain(fibre*vec2f(18,11)));
    let rub=lip*chips*(.28+.72*max(up,rim));
    c*=(1.0+rub*.52)*(1.0-wet*.57*up*rim)*(1.0-.97*speck);
    let bevel=rub*vec3f(.024,.017,.011)+wet*vec3f(.12,.19,.235)*rub*smoothstep(.45,.82,ripple)*(.12+.88*up);
    let streak=wet*mix(vec3f(.056,.093,.138),vec3f(.062,.072,.082),up)*sheen*((rim+.24*up)*sky+.16*rub+.09*runoff+.14*rub*smoothstep(.66,.88,ripple));
    return Timber(c,clamp(rough+.14-wet*(.13+.15*damp)+.11*bare,.365,.98),bevel+streak);
}

@fragment
fn main(@location(0) p: vec3<f32>, @location(1) normal: vec3<f32>,
        @location(2) surface: vec4<f32>, @location(3) colour: vec3<f32>,
        @location(4) ray: vec3<f32>, @location(5) screen: vec3<f32>,
        @location(6) woodUV: vec2f) -> @location(0) vec4<f32> {
    let board=surface.z<0.0;
    if(unnamed.uMirror<0.0 && (board || p.y<unnamed.uDeckY+.035)) {discard;}
    var n=normalize(normal);
    let timber=surface.w<0.0;
    var albedo=vec3f(1);
    var rough=.75;
    // Material IDs arrive through perspective interpolation. An exact
    // float comparison drops random texels from the porter's moving crate.
    let material=round(surface.z);
    let wood=timber || board || ((material==6.0 || material==9.0) && surface.x>.5);
    if(wood) {
        // The browser uploads unflipped, unorm layers. Only diffuse is sRGB.
        let st=vec2f(woodUV.x,1.0-woodUV.y);
        let rgb=textureSample(uWood_image,uWood_sampler,st,0).rgb;
        albedo=select(pow((rgb+.055)/1.055,vec3f(2.4)),rgb/12.92,rgb<=vec3f(.04045));
        let bump=textureSample(uWood_image,uWood_sampler,st,1).rgb*2.0-1.0;
        n=timberNormal(n,p,woodUV,bump,select(.56,.36-.115*unnamed.sceneWet,board)*(1.0-.85*smoothstep(.025,.075,length(fwidth(p)))));
        rough=textureSample(uWood_image,uWood_sampler,st,2).g*select(1.07-.053*unnamed.sceneWet,.99-.1*unnamed.sceneWet,board);
    }
    let v=normalize(ray);
    let range=length(ray);
    let night=unnamed.uNight;
    let lit=unnamed.uLamp;
    let wet=unnamed.sceneWet;
    let plane=select(vec2f(p.x+p.z,p.y),p.xz,abs(n.y)>0.65);
    let patch=stain(plane*1.9);
    let wear=stain(plane*8.0);
    let uv=surface.xy;
    let span=length(fwidth(p));
    let aa=length(fwidth(uv));
    let detail=1.0-smoothstep(0.02,0.12,aa);
    // Paint covers the brown of the scan and keeps only its grain.
    let teal=step(colour.r*1.62,colour.g)*step(colour.b,colour.g*1.2);
    if(wood) {albedo=mix(albedo,vec3f(dot(albedo,vec3f(.28,.6,.12))),teal);}
    var base=colour*select(vec3f(.63+.4*patch+.18*wear),albedo,wood);
    let hall=material>=60.0;
    var shakeLight=0.0;
    if(hall) {
        let layer=i32(material)-60;
        // The source roof is fourteen metres long. Preserve readable
        // shakes after shortening the ridge to fit the waterfront lots.
        let shingle=surface.w>.5;
        let st=select(uv,uv*vec2f(.208,.314),shingle);
        let rgb=textureSample(uHall_image,uHall_sampler,st,layer).rgb;
        let map=textureSample(uHall_image,uHall_sampler,st,layer+1).rgb*2.0-1.0;
        let orm=textureSample(uHall_image,uHall_sampler,st,layer+2).rgb;
        n=timberNormal(n,p,st,map,.7);
        rough=clamp(orm.g-wet*(.21+.14*patch),.26,.96);
        base=colour*pow((rgb+.055)/1.055,vec3f(2.4))*(.45+.55*orm.r);
        base*=mix(vec3f(1.08),vec3f(.57,.67,.73),wet*(.48+.52*patch));
        if(shingle) {
            let courses=st*vec2f(8,6);
            // Let the narrow seams and lifted edges merge into the
            // mipmapped texture as the pitch turns away from the eye.
            let resolved=detailWeight(courses*vec2f(.46,.81));
            let tile=mix(.5,hashCell(floor(courses+vec2f(fract(.5*floor(courses.y)),0))),resolved);
            let edge=fract(courses.y+.16*(tile-.5)+.13*(patch-.5));
            let shade=mix(.93,.33+.67*smoothstep(.0,.23,edge),resolved);
            let growth=textureSample(uCoastSurface_image,uCoastSurface_sampler,st*.84,2).rgb;
            let moss=smoothstep(.54,.77,patch*.45+.4*stain(st*1.6)+.15*wear+.69*(growth.g-growth.r));
            base*=mix(vec3f((.56+.78*tile)*shade),growth*vec3f(.95,1.27,.72),moss);
            rough=clamp(rough+.18*(tile-.24)+.29*moss,.32,.98);
            let lip=mix(.12,smoothstep(.48,.94,edge)*shade,resolved);
            let rivulet=smoothstep(.32,.72,.52*patch+.48*fibreNoise(courses*vec2f(.32,.86)));
            shakeLight=(.04+.49*lip)*(.19+.81*tile)*(.17+1.8*rivulet)*(1.0-.94*moss);
        }
    }
    // On unsawn surfaces W controls the strength of existing stain and grain.
    // The same stains that break up the quay run down a headstone in the rain.
    let gritty=(material==0.0 || material==8.0) && surface.w>0.0;
    if(gritty) {
        let grain=mat2x2f(.96,.28,-.28,.96)*plane;
        let speck=fibreNoise(grain*32.0)+.47*fibreNoise(grain*79.0)-.735;
        let runoff=stain(plane*vec2f(19,1.8));
        let stainMask=smoothstep(.32,.76,.47*patch+.25*wear+.28*runoff);
        base*=1.0+surface.w*(speck*.79-.28*stainMask*(.69+.31*wet));
        let lichen=smoothstep(.63,.84,.46*stainMask+.39*wear+.14*speck);
        base*=mix(vec3f(1),vec3f(.59,.78,.36),surface.w*lichen);
    }
    var sheen=vec3f(0);
    if(timber) {
        let aged=oldTimber(base,p,n,v,span,surface,woodUV.x-surface.x/3.7,rough,teal);
        base=aged.diffuse;
        rough=aged.rough;
        sheen=aged.sheen;
    }
    if(!timber && !board && material==2.0) {
        // Treads are already individual stones. Only continuous walls and
        // paving need mortar. Offset each course and feather it in the distance.
        let patina=.55*stain(plane*.78)+.32*patch+.13*wear;
        var stone=.53+.29*patina;
        if(surface.w==0.0) {
            let q=plane+.063*vec2f(wear-.5,patch-.5)+.028*vec2f(patch-.5,wear-.5);
            let row=q.y*3.23;
            let shift=hashCell(vec2f(floor(row),17));
            let cell=vec2f(q.x*(1.28+.65*shift)+4.0*shift,row);
            let rim=abs(fract(cell)-.5);
            let edge=smoothstep(.425,.5,max(rim.x,rim.y)+.047*(wear-.5));
            let flint=fibreNoise(plane*32.0);
            let exposed=smoothstep(.38,.48,rim.y)*step(.5,fract(cell.y));
            stone+=detail*(.35*(hashCell(floor(cell))-.5)-.25*edge+.11*exposed+.15*(flint-.5));
        }
        // The harbour is built of the same rock as the island. Wrap the
        // flecks over tread noses and grow moss in persistent damp patches.
        let rockUV=(p.xy+p.z*vec2f(.63,.8))*.39;
        let rock=textureSample(uCoastSurface_image,uCoastSurface_sampler,rockUV,0).rgb;
        let bump=textureSample(uCoastSurface_image,uCoastSurface_sampler,rockUV,3).rgb*2.0-1.0;
        let moss=textureSample(uCoastSurface_image,uCoastSurface_sampler,plane*.32,2).rgb;
        let lichen=smoothstep(.54,.78,patina+.18*(wear-.5)+.7*(moss.g-moss.r));
        base*=stone*mix(.24+1.42*rock,moss*vec3f(1.25,1.45,1.0),lichen);
        base*=1.0-wet*(.24+.32*patina);
        // Splash and rising damp blacken the foot of a wall. Below the quay it is weed.
        if(surface.w==0.0 && abs(n.y)<.4) {
            let foot=p.y-unnamed.uDeckY-.5*patch-.24*wear;
            let damp=(1.0-smoothstep(.05,.85,foot))*smoothstep(-.6,-.1,p.y-unnamed.uDeckY+.6);
            let weed=1.0-smoothstep(-2.1,-1.0,foot);
            let streaks=smoothstep(.56,.86,stain(plane*vec2f(6.2,.42)))*(.4+.6*patina);
            base*=mix(vec3f(1),vec3f(.4,.44,.36),.8*damp)*mix(vec3f(1),mix(vec3f(.74,.72,.44),vec3f(.40,.58,.22),smoothstep(.35,.65,.6*patch+.4*wear)),weed)*(1.0-.4*streaks);
        }
        // Feet and wheels have worn the paving flat. Lamplight along it would comb the strata into fur.
        n=timberNormal(n,p,rockUV,bump,mix(.51,.13,smoothstep(.8,.97,n.y))*detail);
    }
    let skylight=mix(unnamed.uGround,unnamed.uSky,0.48+0.49*n.y);
    // Open air above the lane catches blue skylight. Lower walls return
    // a softer bounce at sunset, without brightening downward-facing eaves.
    let openAir=smoothstep(-.55,.86,n.y);
    let horizon=1.0-smoothstep(.0,.32,abs(unnamed.uSunDir.y));
    let ambient=skylight*.318+vec3f(.082,.142,.227)*night*(1.0-wet)
               // Sunlit paving and the open bay light the fronts that stand in their own shade.
               +vec3f(.4,.405,.4)*(1.0-night)*(1.0-wet*.3)*(1.0-abs(n.y))
               +openAir*(vec3f(.045,.079,.121)*wet+vec3f(.144,.101,.083)*horizon*(1.0-wet));
    let sun=unnamed.uSun*max(0.0,dot(n,unnamed.uSunDir));
    let moon=unnamed.uMoon*max(0.0,dot(n,unnamed.uMoonDir));
    // The rain key grazes the roofs. Sheltered boards pick up the cool
    // sky through wetDeck; direct fill there would wash out the mirror.
    let fill=select(1.0,.56-.34*wet,board);
    // Rain-darkened wood loses its warm dry cast between the lamps.
    if(wood) {
        let value=dot(base,vec3f(.26,.62,.12));
        let salt=select(.33,.56,board)*(.72+.52*patch)*(1.0-.66*wet);
        let bare=smoothstep(.0,.29,(colour.r-colour.g)/max(.001,colour.r));
        base=mix(base,value*select(vec3f(1.03,1.0,.94),vec3f(.96,1.0,.9),board),salt*bare);
        // Sun-bleached when it has been dry, and darker the longer it rains.
        base*=mix(vec3f(1.75-.65*night-.6*teal*(1.0-night)),vec3f(.7,.83,.92),wet);
    }
    // Wet canvas and rain-soaked masonry stay darker than the window light.
    if(material==5.0 && surface.w>0.0) {
        // Three strands, tracking the arc length of each coil or line.
        let turn=uv.x*surface.w+3.0*uv.y;
        let strand=.5+.5*cos(6.2831853*turn);
        let ridges=(strand-.5)*(1.0-smoothstep(.22,.6,fwidth(turn)));
        let fibre=fibreNoise(vec2f(turn*2.0,uv.y*53.0));
        base*=(.51+.66*ridges+.36*fibre)*(1.0-wet*(.24+.36*patch));
        rough=.94;
    } else if(material==5.0 || material==7.0) {
        let soak=smoothstep(.24,.76,.65*patch+.35*stain(plane*vec2f(13,2)));
        let weave=fibreNoise(uv*vec2f(90,54));
        base*=mix(vec3f(1),vec3f(.29,.34,.39),wet*(.73+.27*soak))*(.8+.2*weave-.16*soak);
    }
    if(material==1.0){
        let tarnish=smoothstep(.49,.76,.67*wear+.33*stain(plane*26.0));
        base=mix(base,vec3f(.16,.057,.019),tarnish*.48);
        rough=.32+.51*tarnish;
    }
    let key=keyVisibility(p,n);
    let visibility=lampVisibility(p,n);
    var result=base*(ambient*(.72+.28*key)+.318*(sun+moon)*key)*fill*(1.0-.29*wet);
    let gold=mix(vec3f(.79,.37,.15),vec3f(1.03,.43,.135),wet);
    let hard=material==1.0;
    let pool=select((.04+wet)*smoothstep(.52,.94,n.y)*(.36+.67*patch),0.0,board || timber || gritty || hall || material==5.0);
    let fresnel=pow(1.0-clamp(dot(n,v),0.0,1.0),4.0);
    result+=pool*(.54+.46*key)*(.019+.058*fresnel)*(ambient+unnamed.uSky*0.17);
    if(hard) {
        result+=unnamed.uSky*(.011+.21*fresnel)*(.27+.73*wet)*(1.0-rough);
    }
    // Slabs at the water-side apron share the boardwalk reflection plane.
    if(material==2.0 && n.y>.92 && abs(p.y-unnamed.uDeckY)<.05 && wet>0.0 && unnamed.uMirror>0.0) {
        let pooled=smoothstep(.39,.73,.74*stain(p.xz*.89)+.19*patch+.07*wear);
        let ring=rainRing(p.xz,unnamed.uTime)*smoothstep(.6,1.0,wet)*pooled;
        let ripples=vec2f(.008*(wear-.5),.031*(patch-.5)+.014*ring);
        let reflected=textureSampleLevel(uBoardMirror_image,uBoardMirror_sampler,screen.xy/screen.z*.5+.5+ripples,2.65-1.51*pooled);
        result+=wet*(.05+.64*fresnel)*pooled*(reflected.rgb/unnamed.sceneStorage+.038*ring);
    }
    if(lit>0.0 && range<110.0) {
        let fade=lit*(1.0-smoothstep(70.0,110.0,range));
        let broken=normalize(n+vec3f(patch-0.5,0.0,wear-0.5)*pool*0.26);
        let reflected=reflect(-v,broken);
        for(var i=0;i<12;i++) {
            let lamp=unnamed.uLights[i];
            let delta=lamp.xyz-p;
            let d2=dot(delta,delta);
            let light=delta*inverseSqrt(d2+0.0001);
            let diffuse=(.065+max(dot(light,n),0.0))/(1.0+1.34*d2);
            // Wet stone catches the lantern down the outer lip of each tread.
            if(material==2.0 && n.y>.55 && wet>0.0) {
                let halfDir=normalize(light+v);
                let glisten=wet*.35*pow(max(0.0,dot(n,halfDir)),25.0);
                result+=gold*fade*lamp.w*glisten/(1.0+d2*.72);
            }
            let glint=pow(max(0.0,dot(light,reflected)),mix(106.0,14.0,rough))*select(1.0,.13,material==2.0);
            result+=gold*fade*lamp.w*select(1.0,visibility,i==0)*(base*diffuse*select(.52,1.45,wood)+(pool+select(0.0,.092*(1.0-rough),timber)+select(0.0,.31*(1.0-rough),hard))*glint*(0.36+wear*0.8)/(1.0+d2*0.26));
        }
    }
    if(timber) {
        // Let narrow worn edges disappear into the shade under the eaves.
        result+=sheen*mix(.26+.74*key,1.0,wet)*(.31+.69*detail);
    }
    else if(material==9.0 && wood) {
        // A thin wet rim on the curved gunwale catches open sky beyond the wall.
        result+=unnamed.uSky*wet*(.018+.16*fresnel)*smoothstep(-.18,.66,n.y);
    }
    else if(hall) {
        let roof=surface.w>.5;
        let sky=smoothstep(-.12,.63,reflect(-v,n).y);
        // Water runs off the pitch. Reserve the sky reflection for wet
        // ridges and individual lifted lips, never a pool across the roof.
        let film=wet*(1.0-.81*rough)*sky*(.45+.55*key);
        let rim=select(.014,shakeLight,roof);
        result+=film*vec3f(.15,.25,.34)*(.36+.64*fresnel)*rim;
    }
    else if(surface.z>10.0) { result=result*.42+glazing(p,n,v,surface)*mix(vec3f(1),vec3f(1.08,.81,.58),night*wet); }
    else if(material==3.0) {
        // Unlit panes are dark from outside, day or night.
        let flame=exp(-4.5*dot(uv-0.46,uv-0.46));
        result=result*.3+gold*lit*(0.09+flame*(0.45+patch*0.54));
    }
    else if(material==4.0) {
        // Clear glass reveals the wick through the centre. Keep the sky
        // reflection on the curved edges, even when the burner is out.
        let face=abs(dot(v,n));
        let reflected=reflect(-v,n);
        let highlight=pow(max(0.0, dot(reflected,vec3f(.6,0,-.8))),130.0);
        if(face>.64+.37*smoothstep(0.0,.24,lit) && highlight<.42){discard;}
        result=mix(result*(1.0-.84*lit),unnamed.uSky,.035+.12*fresnel)+vec3f(.106,.129,.14)*(highlight+pow(1.0-face,2.0));
        result+=unnamed.uSun*.54*pow(max(0.0,dot(reflected,unnamed.uSunDir)),32.0);
        // Soot under the cap, a bright wick at centre, cooler glass at the sides.
        let height=uv.y-.45;
        let core=exp(-26.0*height*height)*pow(face,14.0);
        let wick=1.0+.024*sin(unnamed.uTime*4.7+p.x*1.3)+.013*sin(unnamed.uTime*11.1);
        let film=.72+.37*wear+.16*fibreNoise(uv*vec2f(82,13));
        result+=lit*wick*film*(vec3f(1.72,.29,.019)*(.16+.55*face)*(.91-2.33*height*height)
                        +vec3f(10.2,4.6,1.34)*core);
    }
    if(board) {
        result=wetDeck(result,p,n,v,range,surface,screen,albedo.r,rough,visibility);
    }
    let contact=unnamed.uContactAt;
    if(contact.y>0.0 && (board || material==2.0) && abs(p.y-contact.y)<.16 && n.y>.4) {
        let footprint=(p.xz-contact.xz+vec2f(12,7))/24.0;
        if(all(abs(footprint-.5)<vec2f(.499))) {
            result*=1.0-.87*textureSampleLevel(uFootprint_image,uFootprint_sampler,footprint,0).r;
        }
    }
    if(unnamed.uInhabitants>0.0 && n.y>.4 && material!=6.0 && abs(p.y-unnamed.uDeckY)<.24) {
        for(var i=0;i<4;i++) {
            let delta=(p-unnamed.uFeet[i].xyz)*vec3f(2.65,1,3.36);
            result*=1.0-.64*exp(-dot(delta,delta));
        }
    }
    // Match the island's fog colour at distance, keeping the V6 near falloff.
    let haze=range*unnamed.uHaze*(1.0+.14*smoothstep(24.0,56.0,range));
    // The lantern-lit mist is local. Beyond the quay use marine visibility
    // rather than extrapolating the squared falloff to the entire headland.
    // The island behind has none of it, so from the bay the town would stand out as a pale ghost.
    let localHaze=haze/(1.0+.7*haze)*(1.0-smoothstep(110.0,210.0,range));
    let shelter=1.0-.73*night*wet*(1.0-smoothstep(23.0,64.0,range));
    let fog=1.0-exp(-shelter*(unnamed.sceneFog*range+localHaze*localHaze*(night*wet+.09*wet+.11*horizon)));
    return vec4f(mix(result,unnamed.sceneFogColor,fog)*unnamed.sceneStorage,1.0);
}
