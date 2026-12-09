import { WebGPURenderer, Scene, PerspectiveCamera, Color, HemisphereLight, DirectionalLight, Box3, Vector3, AnimationMixer, GridHelper } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { parseGLTF, disposeVoyageObject } from '../../src/render/scene/gltf-resource.js';

export async function createViewer(host,url,signal,onStats){
  if(!navigator.gpu)throw Error('此浏览器不支持 WebGPU；仍可查看参考图。');
  const renderer=new WebGPURenderer({antialias:true,alpha:false});
  let asset,controls,observer,mixer,grid,action,disposed=false,initialized=false;
  const scene=new Scene();
  const camera=new PerspectiveCamera(40,1,0.01,1000);
  const sky=new HemisphereLight(0xc8e4ff,0x423b2d,1.8);
  const key=new DirectionalLight(0xffe0ba,3);
  const rim=new DirectionalLight(0xaacbff,1);
  key.position.set(4,8,5);rim.position.set(-5,2,-3);scene.add(sky,key,rim);
  function dispose(){
    if(disposed)return;disposed=true;
    if(initialized)renderer.setAnimationLoop(null);
    observer?.disconnect();controls?.dispose();
    if(mixer){mixer.stopAllAction();mixer.uncacheRoot(asset.scene);}
    if(asset){scene.remove(asset.scene);disposeVoyageObject(asset.scene);}
    if(grid){grid.geometry.dispose();grid.material.dispose();}
    renderer.dispose();renderer.domElement.remove();
  }
  try{
    await renderer.init();initialized=true;
    if(!renderer.backend.isWebGPUBackend)throw Error('WebGPU 初始化失败；不使用 WebGL 回退。');
    if(signal.aborted)throw signal.reason;
    const response=await fetch(url,{signal});
    if(!response.ok)throw Error('模型读取失败 ('+response.status+')');
    asset=await parseGLTF(await response.arrayBuffer());
    if(signal.aborted)throw signal.reason;
    scene.add(asset.scene);asset.scene.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(asset.scene);
    if(bounds.isEmpty())throw Error('模型无可见网格');
    const center=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3()),radius=size.length()/2;
    if(!(radius>0))throw Error('模型尺寸无效');
    const materials=new Map();
    let triangles=0,meshCount=0;
    asset.scene.traverse(node=>{
      if(!node.isMesh)return;
      meshCount++;
      triangles+=(node.geometry.index?.count||node.geometry.attributes.position.count)/3*(node.isInstancedMesh?node.count:1);
      for(const m of Array.isArray(node.material)?node.material:[node.material])materials.set(m,m.wireframe);
    });
    const step=10**Math.floor(Math.log10(radius));
    grid=new GridHelper(step*20,20,0x48565a,0x333f43);
    grid.position.set(center.x,bounds.min.y,center.z);scene.add(grid);
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));host.append(renderer.domElement);
    controls=new OrbitControls(camera,renderer.domElement);controls.target.copy(center);
    controls.enableDamping=true;
    controls.minDistance=radius*.08;controls.maxDistance=radius*30;
    function resize(){const w=Math.max(host.clientWidth,1),h=Math.max(host.clientHeight,1);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
    resize();observer=new ResizeObserver(resize);observer.observe(host);
    camera.near=radius/1000;camera.far=radius*100;camera.updateProjectionMatrix();
    const directions={iso:[1,.65,1],front:[0,0,1],side:[1,0,0],rear:[0,0,-1],top:[0,1,.0001]};
    function cameraView(which){
      const vfov=camera.fov*Math.PI/180,hfov=2*Math.atan(Math.tan(vfov/2)*camera.aspect);
      const distance=radius/Math.sin(Math.min(vfov,hfov)/2)*1.12;
      controls.target.copy(center);camera.position.copy(center).addScaledVector(new Vector3(...directions[which]).normalize(),distance);controls.update();
    }
    function light(which){
      const presets={day:[0xc8e4ff,0x635341,1.8,0xffe0ba,3,0x253238],moon:[0x7797d7,0x252a42,.65,0xb3cbff,1.3,0x101b2b],storm:[0xa5b4c6,0x4a4e52,.9,0xdbe7ef,1.5,0x30393f]};
      const [s,g,ambient,k,intensity,bg]=presets[which];
      sky.color.setHex(s);sky.groundColor.setHex(g);sky.intensity=ambient;key.color.setHex(k);key.intensity=intensity;scene.background=new Color(bg);
    }
    function wire(on){for(const [material,original] of materials){material.wireframe=on||original;material.needsUpdate=true;}}
    mixer=new AnimationMixer(asset.scene);
    function play(index,on){
      if(!on){if(action)action.paused=true;return;}
      const next=mixer.clipAction(asset.animations[index]);if(action!==next){action?.stop();action=next;action.reset();}
      action.paused=false;action.play();
    }
    light('day');cameraView('iso');
    let last=performance.now(),windowStart=last,frames=0;
    renderer.setAnimationLoop(()=>{
      if(disposed)return;
      const now=performance.now();mixer.update(Math.min((now-last)/1000,.1));last=now;
      controls.update();renderer.render(scene,camera);
      frames++;
      if(now-windowStart>=500){
        const fps=frames*1000/(now-windowStart),render=renderer.info.render;
        onStats('WebGPU · '+fps.toFixed(0)+' FPS\n模型三角面 '+Math.round(triangles).toLocaleString()+' · Mesh '+meshCount+'\nDraw calls '+(render.drawCalls??render.calls??'不可用')+'（含网格等预览辅助）');
        frames=0;windowStart=now;
      }
    });
    return {dispose,cameraView,light,wire,play,clips:asset.animations.map((clip,i)=>clip.name||'动画 '+(i+1))};
  }catch(err){dispose();throw err;}
}
