"""Optional offline mask proposals for the Amos multi-view trial. Never fetch a model."""
import sys, time, json, hashlib
from pathlib import Path
import numpy as np
from PIL import Image
import torch, transformers
from transformers import Sam2Model,Sam2Processor

root,ref,sheet,dest=map(Path,sys.argv[1:5])
dest.mkdir(exist_ok=True,parents=True)
torch.set_num_threads(5)
torch.manual_seed(777)
if hashlib.sha256((root/'model.safetensors').read_bytes()).hexdigest()!='48c14467e5cf9e51870511feb72c89688e82dd74523142c0538b663e193ac2a7':raise ValueError('unverified SAM weights')
out=dict(model='facebook/sam2.1-hiera-tiny',revision='de431c4043854a71d8101e17995dfe596bf101a5',torch=torch.__version__,transformers=transformers.__version__,device='cpu',runs={})
start=time.perf_counter()
model=Sam2Model.from_pretrained(root,local_files_only=True).eval()
proc=Sam2Processor.from_pretrained(root,local_files_only=True)
out['load_sec']=round(time.perf_counter()-start,3)
@torch.inference_mode()
def segment(image,name,boxes,points,labels):
    start=time.perf_counter()
    ins=proc(images=image,input_boxes=[boxes],input_points=[points],input_labels=[labels],return_tensors='pt')
    output=model(**ins,multimask_output=True)
    masks=proc.post_process_masks(output.pred_masks.cpu(),ins['original_sizes'])[0]
    scores=output.iou_scores[0].cpu().numpy()
    selections=np.stack([masks[i,x].numpy() for i,x in enumerate(scores.argmax(1))]).astype(np.uint8)
    selections.tofile(dest/(name+'.bin'))
    out['runs'][name]=dict(size=list(image.size),pixels=selections.sum((1,2)).tolist(),scores=scores.max(1).round(4).tolist(),seconds=round(time.perf_counter()-start,3),boxes=boxes,points=points,labels=labels)
    print(name,out['runs'][name]['pixels'],out['runs'][name]['seconds'],flush=True)
    (dest/'sam.json').write_text(json.dumps(out,indent=2))

img=Image.open(ref).convert('RGB')
assert img.size==(1672,941)
boxes=[[944,181,1163,420],[874,654,1081,761],[830,568,937,746]]
points=[[[1050,302],[1006,239],[1050,389],[1014,430]],[[993,708],[980,675],[1040,692],[901,662]],[[874,604],[858,679],[914,654],[947,693]]]
labels=[[1,1,1,0]]*3
segment(img,'original',boxes,points,labels)
img=Image.open(sheet).convert('RGB')
assert img.size==(1254,1254)
boxes=[[10,10,618,606],[635,10,1232,608],[19,635,539,1232],[636,636,1233,1234]]
points=[[[324,164],[335,376],[222,495],[56,76]],[[965,201],[943,406],[810,535],[666,83]],[[306,822],[492,929],[231,1071],[77,696]],[[940,783],[980,967],[967,1100],[700,723]]]
segment(img,'sheet',boxes,points,[[1,1,1,0]]*4)
