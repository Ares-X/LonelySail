"""Measure encoded bytes and pixel round trips. No derived art in the runtime."""
import sys,hashlib,json,io,time,platform,zlib,importlib.metadata as md
from pathlib import Path
import numpy as np
import PIL,oxipng
from PIL import Image, ImageDraw
actor,ref,sheet,dest=map(Path,sys.argv[1:5])
dest.mkdir(exist_ok=True,parents=True)
report={'python':platform.python_version(),'versions':{k:md.version(k) for k in ['pyoxipng','numpy','Pillow']}}
def audit(file):
    original=file.read_bytes()
    img=Image.open(file).convert('RGBA')
    rgb=np.array(img)
    t=time.perf_counter()
    optimized=oxipng.optimize_from_memory(original,level=2)
    dt=time.perf_counter()-t
    decoded=np.array(Image.open(io.BytesIO(optimized)).convert('RGBA'))
    diff=int(np.any(rgb!=decoded,axis=2).sum())
    assert diff==0
    return dict(sha=hashlib.sha256(original).hexdigest(),size=img.size,png=len(original),oxipng=len(optimized),seconds=round(dt,3),changed=diff)
report['source']=audit(ref)
report['sheet']=audit(sheet)
def polygon(w,h,points):
    im=Image.new('1',(w,h))
    ImageDraw.Draw(im).polygon([tuple(p) for p in points],fill=1)
    return np.asarray(im,dtype=bool)
def split(source,masks):
    pix=np.asarray(source.convert('RGBA'))
    if not np.all(np.sum(masks,axis=0)==1):raise ValueError('hole or overlap')
    recovered=np.zeros_like(pix)
    sizes=[]
    for mask in masks:
        y,x=np.nonzero(mask)
        roi=np.s_[y.min():y.max()+1,x.min():x.max()+1]
        tile=pix[roi].copy()
        tile[~mask[roi]]=0
        dst=io.BytesIO()
        Image.fromarray(tile).save(dst,format='PNG')
        sizes.append(dst.tell())
        data=np.asarray(Image.open(io.BytesIO(dst.getvalue())))
        recovered[roi][data[:,:,3]>0]=data[data[:,:,3]>0]
    assert np.array_equal(recovered,pix)
    return dict(pixels=int(pix.size//4),mismatch=int(np.any(pix!=recovered,2).sum()),bytes=sizes)
anchors=json.loads((actor/'anchors.json').read_text())
outline=json.loads((actor/'skull.json').read_text())['outline']
x,y=anchors['origin'];w,h=anchors['size']
im=Image.open(ref)
region=im.crop((x,y,x+w,y+h))
head=polygon(w,h,outline)
head.astype('uint8').tofile(dest/'outline.bin')
report['split']=split(region,[head,~head])
for bad in [[head,head,~head],[head]]:
    try:split(region,bad)
    except ValueError:continue
    raise AssertionError('mask conflict accepted')
s=np.asarray(Image.open(sheet).convert('RGB'),dtype=np.int16)
matte=(np.linalg.norm(s-[33,46,59],axis=2)>23)
matte.astype('uint8').tofile(dest/'matte.bin')
if (dest/'sheet.bin').exists():
    raw=np.fromfile(dest/'original.bin',dtype=np.uint8).reshape(3,941,1672).astype(bool)
    def score(candidate,reference):
        return {'intersection_over_union':round(float((candidate&reference).sum()/(candidate|reference).sum()),4),'outside':int((candidate&~reference).sum()),'missed':int((reference&~candidate).sum())}
    report['sam_head_vs_outline']=score(raw[0,y:y+h,x:x+w],head)
    report['raw_overlap_hand_bowl']=int((raw[1]&raw[2]).sum())
    # Prioritise foreground fingers for the diagnostic only.
    hand=raw[2];bowl=raw[1]&~hand;face=raw[0]&~(hand|bowl)
    report['sam_roundtrip']=split(im,[hand,bowl,face,~(hand|bowl|face)])
    masks=np.fromfile(dest/'sheet.bin',dtype=np.uint8).reshape(4,1254,1254).astype(bool)
    report['sam_vs_matte']=[]
    for i,mask in enumerate(masks):
        j,k=divmod(i,2)
        roi=np.s_[627*j:627*(j+1),627*k:627*(k+1)]
        report['sam_vs_matte'].append(score(mask[roi],matte[roi]))
(dest/'analysis.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
