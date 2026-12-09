#version 300 es
precision highp float;
precision highp int;

      layout(location=0) in vec3 p; layout(location=1) in vec3 n;
      layout(location=2) in vec3 col; layout(location=3) in float material;
      uniform mat4 uVP,uModel; uniform vec2 uStroke,uSpineWater;uniform vec3 uLiftArm;uniform vec4 uHandWater;
      out vec3 vP,vN,vC,vLocal;flat out float vMat;
      void main(){
        vec3 skin=p,normal=n;
        float waterFit=uSpineWater.x*smoothstep(.0,1.38,-p.z)+uSpineWater.y*smoothstep(.0,.60,p.z);
        if(material==2. || material>=4.){
          float side=sign(p.x),paddle=sin(uStroke.x*.68+1.65*side);
          float presented=step(.5,side*uLiftArm.z);
          float hand=presented*uLiftArm.y,elbow=presented*uLiftArm.x;
          float reach=smoothstep(.48,1.72,abs(p.x));
          float sweep=reach*(.42+.09*paddle)*(1.-hand);
          skin.x-=side*sweep;
          skin.y+=reach*(-.48+.09*paddle)*(1.-hand)-.045*(1.-elbow);
          skin.z+=reach*(.48*paddle*(1.-hand)+.09*cos(uStroke.x*.49)*hand);
          skin.x-=side*.26*reach;skin.z+=.24*reach;
          vec2 heights=side>0.?uHandWater.xy:uHandWater.zw;
          waterFit=mix(waterFit,mix(heights.x,heights.y,smoothstep(1.12,1.97,abs(p.x))),smoothstep(.45,1.14,abs(p.x)));
          if(material==5.){
            float tip=smoothstep(1.46,1.98,abs(p.x));
            skin.y+=tip*.034*cos(uStroke.x*.56+3.1*p.z);
            float distal=max(0.,abs(p.x)-1.17);
            skin.z-=.54*distal;skin.x-=side*.28*distal;
          }
        }else{
          if(material==3.)skin.x+=sign(p.x)*.021*(.5+.5*sin(uStroke.x*.49))*sin(6.3*p.y);
          float head=smoothstep(-.57,.05,p.z);
          float turn=head*uStroke.y,cs=cos(turn),sn=sin(turn);
          mat2 twist=mat2(cs,-sn,sn,cs);
          skin.xz=twist*(skin.xz+vec2(0.,.26))-vec2(0.,.26);
          normal.xz=twist*normal.xz;
          skin.y+=head*(.052+.034*abs(uStroke.y));
        }
        vLocal=p;vP=(uModel*vec4(skin,1.)).xyz;vP.y+=waterFit;
        vN=mat3(uModel)*normal;vC=col;vMat=material;
        gl_Position=uVP*vec4(vP,1.);
      }