import * as T from 'three';

// Each finger owns just its own input, even after sliding off a button.
export function bindPedals(panel,keys,refresh) {
  for(const button of panel.querySelectorAll('[data-input]')) {
    button.oncontextmenu=e=>e.preventDefault();
    button.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      keys.set(e.pointerId,button.dataset.input);
      refresh();
    };
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
      if(keys.delete(e.pointerId))refresh();
    };
  }
}

export function drawMap(canvas,level,drive,traffic) {
  const ctx=canvas.getContext('2d');
  const path=level.course?.samples??[drive];
  const [bx,bz,angle]=level.bay;
  const xs=path.map(p=>p.x),zs=path.map(p=>p.z);
  xs.push(bx,drive.x);zs.push(bz,drive.z);
  if(traffic.length)xs.push(-19,19);
  if(!level.course){xs.push(-16,16);zs.push(-22,22)}
  const x=Math.min(...xs),z=Math.min(...zs),w=Math.max(...xs)-x,h=Math.max(...zs)-z;
  const scale=(canvas.width-42)/Math.max(w,h);
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.scale(scale,scale);ctx.translate(-x-w/2,-z-h/2);
  ctx.lineJoin=ctx.lineCap='round';
  if(level.course){
    ctx.beginPath();
    for(const p of path)ctx.lineTo(p.x,p.z);
    ctx.lineTo(bx,bz);
    ctx.strokeStyle='#637888';ctx.lineWidth=8/scale;ctx.stroke();
    ctx.strokeStyle='#dbe5ef';ctx.lineWidth=2/scale;ctx.stroke();
  }else{
    ctx.lineWidth=3/scale;ctx.strokeStyle='#637888';ctx.strokeRect(-16,-22,32,44);
  }
  for(const [i,[gx,gz]] of (level.gates??[]).entries()) {
    ctx.fillStyle=i<drive.gate?'#59f3ce':'#c6d9e5';
    ctx.beginPath();ctx.arc(gx,gz,4/scale,0,Math.PI*2);ctx.fill();
  }
  const goal=level.gates?.[drive.gate]??(!drive.staged&&level.pullUp);
  if(goal) {
    ctx.beginPath();ctx.arc(goal[0],goal[1],10/scale,0,Math.PI*2);
    ctx.strokeStyle='#ffca63';ctx.lineWidth=5/scale;ctx.stroke();
  }
  ctx.save();ctx.translate(bx,bz);ctx.rotate(-angle);
  ctx.fillStyle='#59f3ce';ctx.fillRect(-1.6,-3,3.2,6);ctx.restore();
  ctx.fillStyle='#ff8277';
  for(const {obstacle:o} of traffic) if(Math.abs(o.x)<16)ctx.fillRect(o.x-o.d/2,o.z-o.w/2,o.d,o.w);
  ctx.translate(drive.x,drive.z);ctx.rotate(Math.PI-drive.angle);ctx.scale(1/scale,1/scale);
  ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(12,12);ctx.lineTo(0,7);ctx.lineTo(-12,12);ctx.closePath();
  ctx.strokeStyle='#0b1821';ctx.lineWidth=6;ctx.stroke();ctx.fillStyle='#fff';ctx.fill();
  ctx.restore();
}

// Three independent rear-facing views. Keep the images on the GPU and reuse
// them between updates so the main camera can run at a higher frame rate.
export function makeMirrors(panel) {
  const layer=new T.Scene();
  const screen=new T.OrthographicCamera(0,1,1,0,0,2);
  screen.position.z=1;
  const plane=new T.PlaneGeometry(1,1);
  const views=[...panel.children].map((frame,i)=>{
    const side=1-i;
    const target=new T.WebGLRenderTarget(side?192:320,96);
    target.texture.repeat.x=-1;
    target.texture.offset.x=1;
    const quad=new T.Mesh(plane,new T.MeshBasicMaterial({map:target.texture,depthTest:false,depthWrite:false}));
    layer.add(quad);
    return {frame,side,target,quad,cam:new T.PerspectiveCamera(side?36:28,1,.08,65)};
  });
  const aim=new T.Vector3();
  let next=0;
  return (renderer,scene,vehicle,spec,now,low)=>{
    if(panel.hidden){next=0;return}
    if(now>=next){
      const shadows=renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate=false;
      const {width,height,left,top}=panel.getBoundingClientRect();
      for(const {frame,side,target,quad,cam} of views){
        const w=frame.clientWidth,h=frame.clientHeight;
        const rect=frame.getBoundingClientRect();
        quad.position.set((rect.left-left+rect.width/2)/width,1-(rect.top-top+rect.height/2)/height,0);
        quad.scale.set(w/width,h/height,1);
        cam.aspect=w/h;cam.updateProjectionMatrix();
        cam.position.set(side*(spec.width/2+.12),spec.roof*(side?.69:.81),side?.65:-spec.length/2-.23);
        aim.set(side*3.65,.15,-8);
        vehicle.root.localToWorld(cam.position);
        vehicle.root.localToWorld(aim);
        cam.lookAt(aim);
        renderer.setRenderTarget(target);
        renderer.render(scene,cam);
      }
      renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate=shadows;
      next=now+(low?100:66);
    }
    renderer.autoClear=false;
    renderer.render(layer,screen);
    renderer.autoClear=true;
  };
}
