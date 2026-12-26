import { roadHeight, roadSlope } from './levels.js';
import { wheelSteering } from './driving.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { cars, paintColors, glowColors } from './cars.js';
import { makeDriver } from './driver.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map();
function model(index) {
  if (!models.has(index)) {
    models.set(index,loader.loadAsync(new URL(`models/${index}.glb`,document.baseURI).href)
      .then(({scene})=>{
        scene.getObjectByName('CollisionHull')?.removeFromParent();
        return scene;
      }).catch((error)=>{ models.delete(index); throw error; }));
  }
  return models.get(index);
}
const glowMap = (() => {
  const size=48, bytes=new Uint8Array(size*size*4);
  for (let i=0;i<size*size;i++) {
    const d=Math.hypot((i%size)/(size-1)*2-1,Math.floor(i/size)/(size-1)*2-1);
    bytes.set([255,255,255,Math.max(0,1-d)**1.7*195],i*4);
  }
  const map=new T.DataTexture(bytes,size,size);
  map.needsUpdate=true; return map;
})();
const carbonWeave=(()=>{
  const size=64, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const direction=(Math.floor(x/8)+Math.floor(y/8)+Math.floor((x+y)/16))%2;
    const fiber=direction?x:y;
    const shade=194+direction*17+Math.cos(2*Math.PI*fiber/4)*14;
    pixels.set([shade,shade,shade,255],(y*size+x)*4);
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.colorSpace=T.SRGBColorSpace;
  texture.needsUpdate=true;
  return texture;
})();
const glowGeometry=new T.PlaneGeometry(3.4,5.7);
const patchGeometry=new T.PlaneGeometry(.91,1.24);
const plateGeometry=new T.PlaneGeometry(.424,.10);
const shadowGeometry=new T.PlaneGeometry(2.95,5.87);
const contactMap=(()=>{
  const pixels=new Uint8Array(64*64*4);
  for(let i=0;i<64*64;i++){
    const u=(i%64-31.5)/32,v=(Math.floor(i/64)-31.5)/32;
    const strength=1-T.MathUtils.smoothstep((u**4+v**4)**.25,.36,1);
    pixels.set([255,255,255,Math.round(250*strength)],i*4);
  }
  const map=new T.DataTexture(pixels,64,64);map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
})();
const shadowMaterial=new T.MeshBasicMaterial({map:contactMap,color:0x03060a,transparent:true,opacity:.89,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});

export async function makeVehicle(index,{occupied=false}={}) {
  const source=await model(index);
  const root=source.clone(true), materials={};
  root.traverse((mesh)=>{
    if (!mesh.isMesh) return;
    const original=mesh.material;
    if (!materials[original.name]) {
      materials[original.name]=original.clone();
      if(original.name==='Glass'){
        materials.Glass.depthWrite=false;
        materials.Glass.roughness=.125;
        materials.Glass.metalness=.54;
        materials.Glass.envMapIntensity=.64;
      }
      if(original.name==='Carbon fibre') materials[original.name].map=carbonWeave;
      if(original.name==='Paint') {
        materials.Paint.dispose();
        materials.Paint=new T.MeshPhysicalMaterial({name:'Paint',color:original.color,
          metalness:.56,roughness:cars[index].offroad?.255:.185,clearcoat:cars[index].offroad?.68:.93,clearcoatRoughness:.15});
      }
    }
    mesh.material=materials[original.name];
    mesh.castShadow=original.name!=='Glass';
  });
  const body=root.getObjectByName('SprungBody');
  const steering=root.getObjectByName('SteeringWheel');
  const driver=occupied&&steering?makeDriver(cars[index],steering):null;
  if(driver) body.add(driver.root);
  const wheels=['FL','FR','RL','RR'].map((key)=>root.getObjectByName(`Wheel_${key}`));
  const glow=new T.Mesh(glowGeometry,new T.MeshBasicMaterial({map:glowMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  glow.rotation.x=-Math.PI/2; glow.position.y=.025; root.add(glow);
  const contact = new T.Mesh(shadowGeometry,shadowMaterial);
  contact.position.y=.006; contact.rotation.x=-Math.PI/2; contact.scale.y=cars[index].length/4.47; root.add(contact);
  for(const wheel of wheels) {
    const patch=new T.Mesh(patchGeometry,shadowMaterial);
    patch.position.set(wheel.position.x,.01,wheel.position.z);
    patch.rotation.x=-Math.PI/2; root.add(patch);
  }
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=90;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const plate=new T.Mesh(plateGeometry,new T.MeshBasicMaterial({map}));
  plate.rotation.y=Math.PI;
  const car=cars[index];
  plate.position.set(0,car.offroad?car.wheel+.355:.48,-car.length/2-.036);
  body.add(plate);
  return {root,body,wheels,materials,glow,steering,driver,index,plate};
}

export function customize(vehicle, kit={}) {
  const {materials,glow,index}=vehicle;
  const spec=cars[index];
  const wheels=kit.wheels??spec.defaultWheels??0, tint=kit.tint??spec.defaultTint??0;
  materials.Paint.color.setHex(paintColors[kit.paint]??spec.color);
  const finish=kit.finish??0;
  materials.Paint.metalness=[.53,.14,.76][finish]??.43;
  materials.Paint.roughness=[.175,.65,.145][finish]??.235;
  materials.Paint.clearcoat=finish===1?.05:1;
  materials.Paint.clearcoatRoughness=finish===1?.42:.085;
  const seats=materials['Seat upholstery']??materials['Cognac leather']??materials.Leather;
  if(seats) seats.color.setHex([0x242931,0x965334,0xc3b9a1,0x873336][kit.seats??spec.defaultSeats??0]);
  const texture=vehicle.plate.material.map;
  const ctx=texture.image.getContext('2d');
  ctx.fillStyle=spec.luxury?'#11171c':'#e6edf4';ctx.fillRect(0,0,384,90);
  ctx.fillStyle=spec.luxury?'#fff6de':'#13202a';ctx.font='bold 75px monospace';ctx.textAlign='center';
  ctx.fillText(kit.plate||(spec.luxury?spec.name.toUpperCase():'PANIC'),192,71,354);
  texture.needsUpdate=true;
  materials.Alloy.color.setHex([0xc3ccd1,spec.defaultWheels?0x474e59:0x323741,0xd2ad73,0x986043,0xd9efff][wheels]??0xb7bfc6);
  for (const pivot of vehicle.wheels) {
    let spokeIndex=0;
    for (const part of pivot.children[0].children) {
      if (!/^Spoke/.test(part.name)) continue;
      part.visible=wheels===3?spokeIndex%3!==0:wheels!==2 || spokeIndex%2===0;
      part.scale.z=wheels===4?.65:wheels===3?1.6:wheels===1&&!spec.defaultWheels ? 1.55 : wheels===2 ? 1.85 : 1;
      spokeIndex++;
    }
  }
  vehicle.glassOpacity=[.60,.79,.92][tint]??.40;
  materials.Glass.opacity=vehicle.glassOpacity;
  materials.Glass.color.setHex([0x374956,0x223041,0x101520][tint]??0x657c8a);
  glow.visible=Boolean(kit.glow); glow.material.color.setHex(glowColors[kit.glow]??0);
}

export function placeOnRoad(root,level,x,z,angle) {
  if(!level?.grade&&!level?.bridges) {
    root.position.set(x,0,z);
    root.rotation.set(0,angle,0,'YXZ');
    return;
  }
  const sine=Math.sin(angle), cosine=Math.cos(angle);
  const pitch=-Math.atan(roadSlope(level,x,z,sine,cosine));
  const roll=Math.atan(roadSlope(level,x,z,cosine,-sine));
  root.position.set(x,roadHeight(level,x,z),z);
  root.rotation.set(pitch,angle,roll,'YXZ');
}

export function poseVehicle(vehicle,driving,options) {
  const {root,body,wheels,materials,steering,driver}=vehicle;
  placeOnRoad(root,options.level,driving.x,driving.z,driving.angle);
  body.position.y=driving.bump;
  body.rotation.set(driving.pitch,0,driving.roll);
  if(steering) steering.rotation.z=-driving.steer*2.5;
  driver?.pose(driving.steer,options.cockpit);
  if(vehicle.glassOpacity!==undefined) materials.Glass.opacity=options.cockpit ? .16 : vehicle.glassOpacity;
  const spec=cars[vehicle.index];
  wheels.forEach((wheel,i)=>{
    wheel.rotation.y=wheelSteering(spec,driving.steer,i);
    wheel.position.y=spec.wheel+(driving.axleRise?.[i<2?0:1]??0);
    wheel.children[0].rotation.x=(driving.wheelTravel?.[i]??driving.travel)/spec.wheel;
  });
  const flash=Math.floor(performance.now()/390)%2===0;
  materials.Headlight.emissiveIntensity=options.headlights?3.25:.04;
  materials.BrakeLight.emissiveIntensity=driving.brake?3.7:.52;
  materials.ReverseLight.emissiveIntensity=driving.gear==='R'?2.8:.04;
  materials.LeftIndicator.emissiveIntensity=flash && options.indicator===-1?3.3:.085;
  materials.RightIndicator.emissiveIntensity=flash && options.indicator===1?3.3:.085;
}
export function removeVehicle(vehicle) {
  if (!vehicle) return;
  vehicle.root.removeFromParent();
  Object.values(vehicle.materials).forEach((material)=>material.dispose());
  vehicle.glow.material.dispose();
  vehicle.plate.material.map.dispose(); vehicle.plate.material.dispose();
  vehicle.driver?.dispose();
}

export async function makeTraffic(index) {
  const source=await model('traffic-'+index);
  const root=source.clone(true);
  root.traverse(part=>{if(part.isMesh)part.castShadow=part.material.name!=='Glass'});
  return root;
}

export async function ghostCar(index,material){
  const root=(await model(index)).clone(true);
  root.traverse(part=>{
    if(!part.isMesh)return;
    part.visible=['Paint','Glass','Alloy','Tire','Tyre','Rubber','Headlight','BrakeLight'].includes(part.material.name);
    part.material=material;
    part.castShadow=false;
  });
  root.visible=false;
  return root;
}
