from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json
root=Path('output/evidence/268')
font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf',21)
big=ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf',24)
tags=['before','after']; times=['noon','dusk','overcast']
for prefix,name in [('','camp'),('sea-','sea'),('cargo-','cargo')]:
 if not (root/('after-'+prefix+'overcast.jpg')).exists(): continue
 out=Image.new('RGB',(1440,3*445),(12,27,35));draw=ImageDraw.Draw(out)
 for row,t in enumerate(times):
  for col,tag in enumerate(tags):
   img=Image.open(root/(tag+'-'+prefix+t+'.jpg'))
   x=720*col;y=row*445
   out.paste(img.resize((720,405),Image.Resampling.LANCZOS),(x,y+40))
   draw.text((x+15,y+6),f'{tag.upper()}     {t}     {name}',font=font,fill='#ecf2f5')
 out.save(root/(name+'.jpg'),quality=96)
Y=lambda c:sum(a*b for a,b in zip(c,[.2126,.7152,.0722]))
def srgb(x):return round(255*(12.92*x if x<.0031308 else 1.055*x**(1/2.4)-.055))
out=Image.new('RGB',(1320,1104),'#101f28');draw=ImageDraw.Draw(out)
def label(x,y,s,style=font,color='#dfeaec'):draw.text((x,y),s,fill=color,font=style)
label(24,20,'18% GREY     /     Linear Y before exposure     /     sRGB swatches',big)
for col,tag in enumerate(tags):
 a=json.loads((root/(tag+'.json')).read_text()); b=json.loads((root/(tag+'-cargo.json')).read_text())
 x=col*650+24
 label(x,70,tag.upper(),big,'#ffd8a6')
 for j,title in enumerate(['UP','SUNWARD','BACKLIT']):label(x+143+j*165,73,title)
 for i,t in enumerate(times):
  u=a[t]['inputs'];v=a[t]['values'];cargo=b[t]['values']['cargoMa']
  for k in ['uSunDir','uSunCol','uAmbTop']:assert u['sky'][k]==u['ocean'][k]
  y=119+324*i
  label(x,y,t.upper()+'     '+('17:48' if i==1 else '12:00'),big,'#abced8')
  for r,(key,colors) in enumerate([('Sea / sky',[v['seaSkyHorizontal']]),('Island',v['isl']),('Vessel',v['boat']),('Camp',v['propColourUv']),('Fire ring',v['propMapped']),('Cargo',cargo)]):
   cy=y+40+r*43
   label(x,cy+4,key)
   for j,c in enumerate(colors):
    cx=x+143+j*165
    draw.rectangle((cx,cy,cx+58,cy+33),tuple(map(srgb,c)),outline='#87949a')
    label(cx+66,cy+4,'%.4f'%Y(c))
  print(tag,t, 'lee camp/boat',Y(v['propColourUv'][2])/Y(v['boat'][2]), 'lee cargo/boat',Y(cargo[2])/Y(v['boat'][2]),'camp worst %',max(abs(Y(c)/Y(d)-1)*100 for c,d in zip(v['propColourUv'],v['boat'])))
out.save(root/'cards.png')
