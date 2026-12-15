"""1:1 crops and pixel proof of a procedural, contact-only ink stroke."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse,hashlib,json,numpy as np

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('renders',type=Path);p.add_argument('out',type=Path)
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
f=a.renders
r=json.loads((f/'receipt.json').read_text())
assert r['images']==14 and r['oldDefaultSceneAndHeadsExact']==20 and r['oldCueImagesExact']==17
assert r['requests']==r['errors']==0
for n,h in r['hashes'].items():
    assert hashlib.sha256((f/n).read_bytes()).hexdigest()==h
def im(name):return Image.open(f/(name+'.png')).convert('RGB')
def txt(d,pos,s,size=17):d.text(pos,s,font=ImageFont.truetype('DejaVuSans.ttf',size),fill=(232,225,206))

# Physical sweep projects from x512 to x547 on this frame. The fixed
# receiver box contains the entire stroke and no moving palm or bottle.
roi=(505,517,552,532);wet,dry,hover=(np.asarray(im(n).crop(roi)) for n in ('rest','empty-well-control','hover-paper'))
assert np.array_equal(hover,dry),'Paper was marked before the nib landed'
delta=np.any(wet!=dry,axis=2)
ys,xs=np.where(delta)
dark=np.count_nonzero(np.mean(wet.astype('float64'),axis=2)+15<np.mean(dry.astype('float64'),axis=2))
assert len(xs)>80 and dark>60,'Deposited mark not visible at matching final pose'
# Entire canvas: the matching negative may differ only at the paper
# trail, wet tip or open bottle; hand/character/table do not change.
wet,dry=(np.asarray(im(n)) for n in ('rest','empty-well-control'))
full=np.any(wet!=dry,axis=2)
mask=np.zeros(full.shape,dtype=bool)
for x0,y0,x1,y1 in (roi,(551,462,568,477),(672,464,695,481)):mask[y0:y1,x0:x1]=True
assert not np.any(full&~mask)
summary={'receiverROI':roi,'hoverVsDryReceiverExactlyEqual':True,'actualMarkPixels':len(xs),'atLeast15MeanRGBDarker':int(dark),
    'markRect':[int(xs.min()+roi[0]),int(ys.min()+roi[1]),int(xs.max()+roi[0]),int(ys.max()+roi[1])],
    'fullWetDryChangedPixels':int(np.sum(full)),'outsidePaperTipAndWellRGBExactlyEqual':True}
(a.out/'ink-pixel-proof.json').write_text(json.dumps(summary,indent=2)+'\n')

frames=[('dip','01   0.68 s / inside well'),('loaded-air','02   1.18 s / clear of rim'),
    ('first-contact','03   2.06 s / first point'),('mid-contact','04   2.57 s / working contact'),
    ('raised','05   3.28 s / lifted'),('empty-well-control','Control / dry, final pose')]
board=Image.new('RGB',(1010,697),(37,41,42));d=ImageDraw.Draw(board)
txt(d,(25,15),'ELI THORNE / DIP, TOUCH, LIFT',26)
txt(d,(25,50),'1:1 crops from offline Canvas2D. Nonlinguistic ink only. No game or sound.',15)
for i,(name,label) in enumerate(frames):
    x=24+i%3*329;y=88+i//3*210
    txt(d,(x,y),label,16)
    board.paste(im(name).crop((409,373,727,547)),(x,y+24))
# Compares exactly the same pose: this enlargement is outlined as
# a visibility inset, not the no-resize stage material evidence above.
for i,(name,label) in enumerate([('rest','Wet / final paper'),('empty-well-control','Dry / same final pose')]):
    x=24+i*492;y=535
    txt(d,(x,y),label)
    thumb=im(name).crop((492,510,562,539))
    board.paste(thumb.resize((280,116),Image.Resampling.NEAREST),(x,y+25))
    txt(d,(x+296,y+61),'4x nearest',14)
board.save(a.out/'eli-dip-touch-lift-review.jpg',quality=96,subsampling=0)
