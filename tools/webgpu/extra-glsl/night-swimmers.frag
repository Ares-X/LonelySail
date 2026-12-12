#version 300 es
precision highp float;
precision highp int;

      in vec2 uv; flat in vec4 tag; out vec4 o;
      void main(){
        float x=uv.x, y=uv.y, a=abs(y);
        if(tag.z<.5){
          float age=tag.y+(1.-x)*.10;
          float wave=sin(21.*age+tag.w*19.);
          float thread=abs(y-.36*wave);
          float thin=exp(-18.*thread*thread);
          float core=exp(-5.*a*a);
          float grains=.5+.5*cos(63.*age+tag.w*23.+y*5.);
          float breath=smoothstep(.02,.74,grains+.25*wave);
          float fade=pow(max(0.,1.-age),1.62);
          float sparks=pow(max(0.,cos(128.*age+tag.w*11.-y*7.)),5.)*breath;
          o=vec4(fade*(core*.095+thin*.84*breath),0.,fade*thin*(.11*breath+.24*sparks),1.); return;
        }
        float edge, trim, flick=sin(tag.w)*.07;
        if(tag.z<1.5){
          // Fish have a tapered peduncle and two distinct lobes of the tail.
          float bellyX=(x-.65)/.35;
          float body=sqrt(max(0.,1.-bellyX*bellyX))*(.28+.21*x);
          float tail=smoothstep(.0,.10,x)*(1.-smoothstep(.10,.32,x));
          float flank=abs(y-flick*(1.-x));
          float caudal=tail*.73*(.5+.5*smoothstep(.03,.21,flank));
          edge=max(body-flank,caudal-flank);
          trim=1.-smoothstep(.0,.19,abs(edge));
        }else{
          // A ray sweeps broad pectoral fins. The thin whip reaches behind it.
          float swept=x-.095*a*a+.036*sin(tag.w+4.*a)*a;
          float wing=pow(max(0.,1.-abs((swept-.62)/.29)),.73);
          float whip=.042*(1.-smoothstep(.29,.47,x));
          float bellyX=(x-.72)/.28;
          float belly=.22*sqrt(max(0.,1.-bellyX*bellyX));
          edge=max(max(wing,belly),whip)-abs(y-flick*(1.-x));
          float horn=min(.031-abs(a-.115),min(x-.81,.98-x));
          edge=max(edge,horn);
          trim=(1.-smoothstep(.0,.13,abs(edge)))*smoothstep(.35,.62,x);
        }
        float fill=smoothstep(-.07,.055,edge), rim=trim*fill;
        float shoulder=smoothstep(.45,.91,x);
        // Disturbed water catches the leading fin edges and the raised spine.
        // Only a little light reaches the membranes between the radial struts.
        float sheen=.27+.73*smoothstep(-.53,.86,sin(11.*x-4.*y+tag.w*.24));
        float spine=exp(-abs(y)*26.)*smoothstep(.24,.58,x)*(1.-smoothstep(.88,.99,x));
        float ribs=pow(max(0.,cos(29.*x+8.*a+tag.w*.17)),9.)*smoothstep(.12,.48,a);
        float anatomy=fill*(spine*.077+ribs*.055);
        o=vec4(fill*(.025+.055*shoulder),fill*(.009+.027*shoulder)+anatomy+rim*.16*sheen,
               anatomy*.35+rim*(.16+.33*shoulder)*sheen,1.)*tag.y;
      }