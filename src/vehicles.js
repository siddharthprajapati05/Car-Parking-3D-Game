import { roadHeight, roadSlope } from './levels.js';
import { wheelSteering } from './driving.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { cars, paintColors, glowColors } from './cars.js';
import { makeDriver } from './driver.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const models = new Map(), trafficModels = new Map();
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
const shadowGeometry=new T.PlaneGeometry(2.5,5.1);
const shadowMaterial=new T.MeshBasicMaterial({map:glowMap,color:0x070b10,transparent:true,opacity:.89,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});

export async function makeVehicle(index,{occupied=false}={}) {
  const source=await model(index);
  const root=source.clone(true), materials={};
  root.traverse((mesh)=>{
    if (!mesh.isMesh) return;
    const original=mesh.material;
    if (!materials[original.name]) {
      materials[original.name]=original.clone();
      if(original.name==='Glass') materials.Glass.depthWrite=false;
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
  return {root,body,wheels,materials,glow,steering,driver,index};
}

export function customize(vehicle, kit={}) {
  const {materials,glow,index}=vehicle;
  const spec=cars[index];
  const wheels=kit.wheels??spec.defaultWheels??0, tint=kit.tint??spec.defaultTint??0;
  materials.Paint.color.setHex(paintColors[kit.paint]??spec.color);
  materials.Alloy.color.setHex([0xb7bfc6,spec.defaultWheels?0x20262d:0x323741,0xd2ad73][wheels]??0xb7bfc6);
  for (const pivot of vehicle.wheels) {
    let spokeIndex=0;
    for (const part of pivot.children[0].children) {
      if (!/^Spoke/.test(part.name)) continue;
      part.visible=wheels!==2 || spokeIndex%2===0;
      part.scale.z=wheels===1&&!spec.defaultWheels ? 1.55 : wheels===2 ? 1.85 : 1;
      spokeIndex++;
    }
  }
  materials.Glass.opacity=[.40,.57,.76][tint]??.40;
  materials.Glass.color.setHex([0x657c8a,0x394959,0x1e2635][tint]??0x657c8a);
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
  const spec=cars[vehicle.index];
  wheels.forEach((wheel,i)=>{
    wheel.rotation.y=wheelSteering(spec,driving.steer,i);
    if(spec.footprint) wheel.position.y=spec.wheel+(driving.axleRise?.[i<2?0:1]??0);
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
  vehicle.driver?.dispose();
}

export async function makeTraffic(index) {
  if (!trafficModels.has(index)) {
    trafficModels.set(index,Promise.all([model(index),MeshoptSimplifier.ready]).then(([source])=>{
      source.updateMatrixWorld(true);
      const buckets=new Map(), root=new T.Group(), distant=new T.Group();
      source.traverse((part)=>{
        if(!part.isMesh) return;
        const geometry=part.geometry.clone().applyMatrix4(part.matrixWorld);
        for (const key of Object.keys(geometry.attributes)) if (!['position','normal'].includes(key)) geometry.deleteAttribute(key);
        const key=part.material;
        if (!buckets.has(key)) buckets.set(key,[]);
        buckets.get(key).push(geometry);
      });
      for (const [material,parts] of buckets) {
        const geometry=mergeGeometries(parts);
        parts.forEach((part)=>part.dispose());
        if (!geometry) continue;
        const mesh=new T.Mesh(geometry,material);
        mesh.castShadow=material.name!=='Glass'; root.add(mesh);
        if (MeshoptSimplifier.supported && geometry.index?.count > 150) {
          const indices = Uint32Array.from(geometry.index.array);
          const [reduced] = MeshoptSimplifier.simplify(indices, geometry.attributes.position.array, 3,
            Math.floor(indices.length*.30/3)*3, .024, ['Permissive']);
          const low = new T.BufferGeometry();
          low.setAttribute('position',geometry.attributes.position);
          low.setAttribute('normal',geometry.attributes.normal);
          low.setIndex(new T.BufferAttribute(reduced,1));
          low.computeBoundingSphere();
          distant.add(new T.Mesh(low, material));
        } else distant.add(new T.Mesh(geometry, material));
      }
      const lod=new T.LOD();
      lod.addLevel(root,0);
      lod.addLevel(distant,17,.12);
      return lod;
    }).catch((error)=>{trafficModels.delete(index);throw error;}));
  }
  return (await trafficModels.get(index)).clone(true);
}
