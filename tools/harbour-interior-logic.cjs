'use strict';

// A public, asset-free QA arm; not a substitute for the approved 2D compositor or its media checks.
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

function installLogicFixture() {
  const qa=window.sailQA;
  if (qa?.watchroomMode!=='2d') return;
  const W=960,H=540;
  let layer, p;
  const box=(x,y,w,h,colour)=>{p.fillStyle=colour;p.fillRect(x,y,w,h);};
  const outline=(x,y,w,h,colour)=>{p.strokeStyle=colour;p.strokeRect(x,y,w,h);};
  const label=(text,x,y,colour='#e7d5b0')=>{p.fillStyle=colour;p.fillText(text,x,y);};
  function painted(snapshot,{canvas}) {
    if (snapshot?.mode!=='2d' || snapshot.sceneKey!=='rain-watchroom') {
      layer?.remove();
      layer=p=null;
      return false;
    }
    if (!layer) {
      const next=canvas.ownerDocument.createElement('canvas');
      next.width=W;next.height=H;
      p=next.getContext('2d',{alpha:false});
      if (!p) return false;
      next.setAttribute('aria-hidden','true');
      next.setAttribute('data-harbour-interior-2d','');
      next.setAttribute('data-harbour-interior-fixture','logic-only');
      next.style.cssText='position:fixed;inset:0;width:100%;height:100%;object-fit:contain;image-rendering:pixelated;pointer-events:none;background:#10171b';
      canvas.after(next);
      layer=next;
    }
    const {phase,walkLocal,door}=snapshot;
    const indoors=phase==='inside';
    layer.dataset.phase=phase;
    layer.dataset.doorOpenness=String(door.openness);
    box(0,0,W,H,'#1a2a30');
    box(250,182,460,292,indoors?'#605044':'#364449');
    outline(250,182,460,292,'#768786');
    box(345,436,270,74,'#465453');
    if (indoors) {
      box(426,258,136,61,'#ac835f');
      outline(426,258,136,61,'#eed7ab');
      box(450,268,24,13,'#dbbc7f');
    }
    p.strokeStyle='#d59b61'; p.lineWidth=5;
    p.beginPath();p.moveTo(431,436);
    p.lineTo(431+98*Math.cos(door.openness*1.6),436-98*Math.sin(door.openness*1.6));
    p.stroke();
    const x=Math.round(480+74*walkLocal.x), y=Math.round(436-65*walkLocal.z);
    box(x-8,y-8,16,16,'#f5cf84');
    p.font='17px monospace';
    label('LOGIC ONLY / 2D QA FIXTURE',28,39);
    label(indoors?'INSIDE  /  DESK':'SHORE  /  DOOR',28,67,'#aebfbb');
    label('Door '+Math.round(door.openness*100)+'%  /  x '+walkLocal.x.toFixed(2)+'  /  z '+walkLocal.z.toFixed(2),28,94,'#aebfbb');
    return true;
  }
  qa.setHarbourInteriorPresentation(painted,{fixture:'logic-only'});
}

function embedLogicFixture(html) {
  const end=html.lastIndexOf('</body>');
  if (end<0) throw Error('Expected an offline game HTML body');
  const loader='<script>document.addEventListener("DOMContentLoaded",'+
    installLogicFixture.toString()+',{once:true});</script>\n';
  return html.slice(0,end)+loader+html.slice(end);
}

function main(args) {
  const option=args.length===1&&/^--out=(.+\.html)$/.exec(args[0]);
  if (!option) throw Error('Usage: node tools/harbour-interior-logic.cjs --out=<new.html>');
  const output=path.resolve(option[1]);
  const {qaGamePath}=require('./qa-build.cjs');
  const html=embedLogicFixture(fs.readFileSync(qaGamePath(),'utf8'));
  fs.writeFileSync(output,html,{flag:'wx'});
  console.log(pathToFileURL(output).href+'?practice=harbour-interior&scene=08&seed=154&harbourInterior=2d');
}
if (require.main===module) try {main(process.argv.slice(2));}
catch(error){console.error(error.message);process.exitCode=1;}
module.exports={embedLogicFixture};
