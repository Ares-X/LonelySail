#version 300 es
precision highp float;
precision highp int;

      in vec3 vWater,vWaterN;flat in vec3 vCenter;flat in vec4 vLife;flat in float vRadius;
      uniform vec3 uEye,uAmbient,uSunlight; uniform vec2 uVis;out vec4 o;
      float armDistance2(vec3 ro,vec3 rd,vec3 a,vec3 b){
        vec3 axis=b-a,w=a-ro;
        vec3 across=axis-rd*dot(rd,axis), off=w-rd*dot(rd,w);
        float t=clamp(-dot(off,across)/max(.0001,dot(across,across)),0.,1.);
        vec3 delta=off+across*t;
        return dot(delta,delta);
      }
      void main(){
        vec3 eye=uEye-vWater;float range=length(eye);eye/=range;
        float trans=(1.-smoothstep(19.,42.,range))*vLife.w*uVis.y*(.40+.60*max(eye.y,0.));
        if(trans<.002)discard;
        vec3 waterN=normalize(vWaterN);
        vec3 rd=refract(-eye,normalize(mix(vec3(0,1,0),waterN,.73)),.750);
        vec3 ro=(vWater-vCenter)/vRadius;
        float phase=vLife.x, seed=vLife.y, pulse=vLife.z, width=1.-.25*pulse, height=.47+.27*pulse;
        // Tilt the drifting bell and arms into the same current. The field is in animal space.
        float lean=.46+.35*sin(1.8*seed+.16*vLife.x),yaw=seed*2.4;
        mat2 turn=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw));
        ro.xz=turn*ro.xz;rd.xz=turn*rd.xz;ro.x+=lean*ro.y;rd.x+=lean*rd.y;rd=normalize(rd);
        vec3 scaled=vec3(1./width,1./height,1./width), a=rd*scaled, b=ro*scaled;
        float A=dot(a,a), B=dot(a,b), disc=B*B-A*(dot(b,b)-1.);
        float pixel=min(.14,.40*max(length(dFdx(ro)),length(dFdy(ro))));
        float veil=0., lip=0., canals=0., stomach=0.;
        if(disc>0.){
          float root=sqrt(disc);
          for(int i=0;i<2;i++){
            float t=(-B+(i==0?-root:root))/A;
            vec3 p=ro+t*rd;
            float angle=atan(p.z,p.x),radial=clamp(length(p.xz)/width,0.,1.);
            float lobes=cos(8.*angle+seed+.27*sin(3.*angle));
            float margin=-.023+.057*lobes+.026*sin(2.*angle-phase);
            float lower=smoothstep(margin-.018,margin+.022,p.y);
            if(t<0. || lower<=0.)continue;
            // Backlit mesoglea thickens where the ray grazes the curved bell.
            vec3 normal=normalize(p*scaled*scaled);
            float facing=abs(dot(normal,rd)), wall=.12/max(.24,facing);
            float optical=(1.-exp(-wall))*(.82+.18*lobes*radial);
            float radialFlow=phase-.9*radial-.26*lobes;
            float canalAngle=8.*angle+seed+.24*sin(2.*angle+seed)+.24*sin(4.*radial-angle);
            float stem=.5+.5*cos(canalAngle), fork=.5+.5*cos(2.*canalAngle-.45*lobes);
            float channel=mix(pow(stem,18.),pow(fork,12.),smoothstep(.48,.91,radial));
            float flare=exp(-6.*(p.y-margin))*(.48+.52*lobes*lobes);
            float visible=lower*(i==0?1.:.56);
            veil+=visible*optical;
            lip+=visible*flare*(.45+.55*facing);
            canals+=visible*channel*smoothstep(.16,.43,radial)*(.47+.26*sin(radialFlow))*(.68+.32*flare);
          }
          // The four horseshoe-shaped gonads sit inside the bell. They glow
          // through the outer wall even where the surrounding water is dark.
          vec2 core=(ro+rd*((height*.43-ro.y)/rd.y)).xz/width;
          float quarter=1.5707963, angle=mod(atan(core.y,core.x)+seed+.5*quarter,quarter)-.5*quarter;
          vec2 q=length(core)*vec2(cos(angle),sin(angle))-vec2(.26,0.);
          float ring=length(q/vec2(.140,.115));
          stomach=exp(-6.5*(ring-1.)*(ring-1.))*smoothstep(-.14,-.030,q.x);
          stomach+=.19*exp(-7.*dot(core,core));
        }
        vec2 foot=(ro+rd*((-.80-ro.y)/rd.y)).xz;
        float arms=0.,filaments=0.;
        if(dot(foot,foot)<5.2){
          for(int i=0;i<8;i++){
            bool oral=i>=4;float index=float(i%4);
            float angle=seed+1.5707963*index+(oral?.44:0.);
            vec2 axis=vec2(cos(angle),sin(angle)),across=vec2(-axis.y,axis.x);
            float len=(oral?1.40:1.88)*(.87+.23*sin(seed+2.43*index));
            float radius=oral?.21:.90;
            vec3 prev=vec3(axis.x*radius*width,-.035,axis.y*radius*width);
            vec3 tail=prev+vec3(.66,-len,0.);
            // Most sight rays miss the whole arm. Its largest lateral excursion
            // from this chord is less than one bell radius, including the tip.
            if(armDistance2(ro,rd,prev,tail)>.90)continue;
            for(int j=1;j<=6;j++){
              float d=float(j)/6.,lag=phase-(oral?3.8:4.6)*d;
              float opening=1.-.25*pow(.5+.5*cos(lag),3.);
              float sweep=.66*d*d+.21*d*sin(4.*d+seed);
              vec2 endXZ=axis*(radius*opening+d*(oral?.15:.23)*sin(lag+angle));
              endXZ+=vec2(sweep,.18*d*d*cos(lag*.60+seed));
              endXZ+=across*d*(oral?.22:.34)*sin(lag+index+.95*d);
              vec3 end=vec3(endXZ.x,-d*len*(1.+.065*cos(lag)),endXZ.y);
              // Oral arms fold as broad, soft ribbons; the fine marginal
              // tentacles follow the same pulse a little later and trail off.
              float widthAt=oral?(.10+.061*sin(lag+8.*d+angle))*(1.-.60*d):.027*(1.-.52*d);
              float radius2=widthAt*widthAt+pixel*pixel;
              float signal=exp(-armDistance2(ro,rd,prev,end)/radius2)*widthAt*inversesqrt(radius2)*(1.-.55*d);
              if(oral)arms=max(arms,signal*(.59+.29*cos(lag+7.*d)));
              else filaments=max(filaments,signal);
              prev=end;
            }
          }
        }
        float tissue=veil+.22*lip+.19*canals+.45*stomach+.57*arms+.22*filaments;
        if(tissue*trans<.002)discard;
        float glow=(.66+.34*pulse)*(.80*veil+.18*lip+.33*canals+.41*stomach+.46*arms+.26*filaments);
        vec3 pigment=mix(vec3(.064,.57,.52),vec3(.27,.39,.65),.5+.5*sin(seed*5.));
        vec3 interior=mix(pigment,vec3(.45,.67,.60),.50);
        vec3 reflected=(uAmbient*.64+.22*uSunlight)*vec3(.48,.69,.66)*tissue;
        float alpha=min(.58,tissue*.63)*trans;
        vec3 light=reflected+uVis.x*(pigment*(1.43*glow+.08*tissue)+interior*.20*stomach);
        o=vec4(light*trans,alpha);
      }