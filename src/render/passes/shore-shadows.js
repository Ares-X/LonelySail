import sceneLabels from '../../core/scene-identifiers.js';
import {Matrix4,OrthographicCamera,PerspectiveCamera,Vector3} from 'three';
import {portShadows} from '../scene/port/grade.js';
import {DEPTH_FORMAT,maxTextureSize} from '../context.js';
import {beginPass,endPass,makeTexture,makeTarget,textureView,destroyAfterSubmit,linear} from '../gpu.js';
import {castShoreDepth} from '../props.js';

// V6 caches the key and the first hanging lamp, not every window. Six
// ordinary depth layers let WebGL2 and WebGPU use the same comparison taps.
function shadowMap(label,size,layers) {
  const map=makeTexture({label,size:[size,size,layers],format:DEPTH_FORMAT,view:'2d-array',target:true,
    filter:{...linear,compare:'less-equal'}});
  const views=Array.from({length:layers},(_,layer)=>makeTarget({depth:textureView(map,{layer})}));
  const matrices=new Float32Array(16*layers);
  function cast(camera,look,layer=0,first=0) {
    camera.updateMatrixWorld();
    const vp=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    vp.toArray(matrices,16*layer);
    beginPass(views[layer],{depth:1,label});
    castShoreDepth(look,vp.elements,first);
    endPass();
  }
  return {map,matrices,cast};
}

function projectLamp(shore) {
  const {size,near,far}=portShadows.lamp;
  const lamp=shadowMap(sceneLabels["pier-lantern-shadows"],size,6);
  // Exclude the brass cage around the wick, as in the study.
  const camera=new PerspectiveCamera(90,1,near,far);
  camera.position.fromArray(shore.lights);
  const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  for(const [face,axis] of axes.entries()) {
    camera.up.set(0,axis[1]?0:1,axis[1]);
    camera.lookAt(new Vector3(...axis).add(camera.position));
    lamp.cast(camera,shore,face,shore.localFirst);
  }
  return lamp;
}

let cached;
export function projectShore(shore) {
  if(cached && cached!==shore) {
    destroyAfterSubmit(cached.key.map.texture);
    if(cached.point)destroyAfterSubmit(cached.point.map.texture);
    cached.key=cached.point=null;
    cached=null;
  }
  if(!shore?.caster)return;
  cached=shore;
  const {left,right,top,bottom,near,far,size}=portShadows.key;
  const key=shore.key??=shadowMap(sceneLabels["harbor-street-shadows"],Math.min(size,maxTextureSize),1);
  if(shore.wet>0 && shore.lamp>0 && !shore.point)shore.point=projectLamp(shore);
  // Keep the static quay cached. Up the stairs, wind moves the canopy
  // through the sun view even when the visitor is standing still.
  const source=shore.keyDir;
  const moving=shore.eye[1]>18;
  if(!moving && key.eye?.every((v,i)=>v===shore.eye[i] && key.axis[i]===source[i]))return;
  key.eye=shore.eye;
  key.axis=source.slice();
  const camera=new OrthographicCamera(left,right,top,bottom,near,far);
  const focus=new Vector3(...shore.eye);
  camera.position.fromArray(source).multiplyScalar(48).add(focus);
  camera.lookAt(focus);
  key.cast(camera,shore);
}
