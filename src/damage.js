import * as T from 'three';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';

let scuff;
function scratchMaterial(){
  if(scuff)return scuff;
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<21;i++){
    const x=8+(i*29)%82,y=28+(i*37)%78;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(115,y-6);
    ctx.lineTo(175+(i*11)%73,y-5-(i%5)*3);
    ctx.strokeStyle='#20232acf';ctx.lineWidth=2+i%5;ctx.stroke();
    ctx.strokeStyle='#ccd0d5cf';ctx.lineWidth=1.3;ctx.stroke();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  scuff=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4});
  return scuff;
}

export function repair(vehicle){
  const damage=vehicle?.damage;
  if(!damage)return;
  damage.paint.geometry.dispose();
  damage.paint.geometry=damage.original;
  for(const mark of damage.marks){mark.removeFromParent();mark.geometry.dispose()}
  vehicle.damage=null;
}

// The paint is a single merged mesh in vehicle coordinates. Only modify a
// private copy so a crash never changes the cached showroom or ghost model.
export function dent(vehicle,drive){
  const paint=vehicle.body.getObjectByName('Paint');
  if(!paint?.isMesh)return;
  if(!vehicle.damage){
    vehicle.damage={paint,original:paint.geometry,marks:[]};
    paint.geometry=paint.geometry.clone();
  }
  const {x,z}=drive.impact;
  const c=Math.cos(drive.angle),s=Math.sin(drive.angle);
  const dx=x-drive.x,dz=z-drive.z;
  const px=c*dx-s*dz,pz=s*dx+c*dz;
  const side=Math.abs(px)/drive.w>Math.abs(pz)/drive.d;
  const normal=new T.Vector3(side?Math.sign(px):0,0,side?0:Math.sign(pz));
  const center=new T.Vector3(
    side?normal.x*drive.w/2:T.MathUtils.clamp(px,-drive.w*.38,drive.w*.38),
    side?.79:.63,
    side?T.MathUtils.clamp(pz,-drive.d*.39,drive.d*.39):normal.z*drive.d/2);
  const point=new T.Vector3(),position=paint.geometry.attributes.position;
  const force=Math.min(1,drive.hit/8);
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i);
    const strength=Math.max(0,1-point.distanceToSquared(center)/.46);
    if(!strength)continue;
    point.addScaledVector(normal,-(.025+.13*force)*strength**2);
    position.setXYZ(i,point.x,point.y,point.z);
  }
  position.needsUpdate=true;
  paint.geometry.computeVertexNormals();
  const yaw=Math.atan2(normal.x,normal.z);
  const local=new T.Mesh(paint.geometry,paint.material);
  const geometry=new DecalGeometry(local,center,new T.Euler(0,yaw,0),new T.Vector3(.57+force*.53,.3+force*.21,.68));
  const mark=new T.Mesh(geometry,scratchMaterial());
  paint.add(mark);
  vehicle.damage.marks.push(mark);
}
