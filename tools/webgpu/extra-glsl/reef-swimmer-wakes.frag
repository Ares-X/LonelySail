#version 300 es
precision highp float;
precision highp int;

      in vec2 vWake;uniform vec3 uLight;uniform vec2 uStroke;uniform vec4 uPalm;out vec4 o;
      float salt(vec2 p){
        vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        vec4 a=fract(sin(dot(cell,vec2(23.31,75.11))+vec4(0,23.31,75.11,98.42))*13218.7);
        return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
      }
      float edgeAt(vec2 p,vec2 r){return (length(p/r)-1.)*min(r.x,r.y);}
      void main(){
        float aft=.56-vWake.y;
        float x=abs(vWake.x),side=sign(vWake.x);
        float width=.030+.040*max(0.,aft)+.65*fwidth(x);
        float arm=.10+.41*sqrt(max(0.,aft))+.115*aft;
        float bend=.054*sin(2.3*aft+uStroke.x+.75*side);
        float crestOffset=(x-arm-bend)/width, troughOffset=crestOffset+1.65;
        float crest=exp(-crestOffset*crestOffset), trough=exp(-troughOffset*troughOffset);
        float broken=.49+.51*smoothstep(-.49,.62,sin(3.2*aft-uStroke.x+.8*side)+.55*sin(8.7*aft+1.5*side));
        float linger=exp(-.34*aft)*smoothstep(0.,.29,aft)*broken*uStroke.y;
        vec2 eddy=(vWake-vec2(1.43*uPalm.x,-1.10))*vec2(1.09,.85);
        float r=length(eddy),seam=(r-.26-.30*uPalm.y)/max(.035,fwidth(r));
        float curl=exp(-seam*seam)*uPalm.y*(.20+.80*smoothstep(-.22,.27,-eddy.y))*uStroke.y;
        // White water gathers against the upstream cheek and splits into fines
        // on the open side of the hand. Islands, the animal and waves retain depth.
        vec2 head=vWake-vec2(.065*uPalm.x,.115);
        float skull=edgeAt(head,vec2(.46,.73));
        float shoulder=edgeAt(vWake-vec2(0.,-1.23),vec2(.43,.61));
        vec2 hand=vec2((vWake.x*uPalm.x-1.30),vWake.y+.99);
        hand.y+=.61*hand.x;
        float palm=edgeAt(hand,vec2(.52,.47))+.31*(1.-uPalm.z);
        float edge=min(skull,min(shoulder,palm));
        float drift=.045*uStroke.x;
        float large=salt(vWake*9.+vec2(.2*drift,drift)),grit=salt(vWake*31.-vec2(drift,.1*drift));
        float air=salt(vWake*73.+2.4*large);
        float displace=.070*(large-.5)+.042*(grit-.5);
        float filmOffset=(edge-.025-displace)/(.050+.065*large);
        float film=exp(-filmOffset*filmOffset);
        float lace=film*smoothstep(.49,.72,.56*grit+.24*air+.42*large);
        float line=exp(-38.*abs(edge-.074-displace))*(.23+.56*grit);
        float debris=exp(-5.8*max(0.,edge))*(1.-smoothstep(.42,.95,edge))
                    *smoothstep(.70,.87,.56*grit+.44*air)*smoothstep(.02,.14,edge);
        float contact=.32+.68*smoothstep(.23,.75,salt(vWake*3.9+vec2(.08*drift,1.7))+.11*side);
        float froth=min(.81,(.62*lace+.23*line)*contact+.46*debris)*uStroke.y*uPalm.w;
        float a=linger*(.53*crest+.42*trough)+.24*curl;
        vec3 c=uLight*(linger*(.43*crest+.013*trough)+.17*curl);
        o=vec4(c*(1.-froth)+uLight*(1.13+.76*air)*froth,min(.96,froth+a*(1.-froth)));
      }