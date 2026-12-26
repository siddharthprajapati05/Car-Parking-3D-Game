import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'meshoptimizer';
import {cars,carIds,starterCar,luxuryIds,paintColors,restoreGarage} from '../src/cars.js';
import {createDrive,driveStep} from '../src/driving.js';
import {levels} from '../src/levels.js';

test('older saves receive the free sports car without changing selection or upgrades',()=>{
  const save={owned:[0,5],selected:5,kits:{5:{wheels:2,paint:18,plate:'NEW'}}};
  const result=restoreGarage(save);
  assert.deepEqual(new Set(result.owned),new Set([0,5,starterCar]));
  assert.equal(result.selected,save.selected);
  assert.deepEqual(result.kits,save.kits);
  assert.deepEqual(restoreGarage(result),result);
  assert.equal(paintColors[18],0x48ffe2);
  assert.equal(cars[starterCar].cost,0);
});

test('each garage entry has a usable preview, body, lights, steering and wheels',async()=>{
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  assert.equal(new Set(carIds).size,Object.keys(cars).length);
  for(const id of carIds){
    const spec=cars[id];
    assert.ok(paintColors.includes(spec.color),spec.name);
    const preview=await readFile(new URL('../public/previews/'+id+'.webp',import.meta.url));
    assert.equal(preview.toString('ascii',8,12),'WEBP');
    const file=await readFile(new URL('../public/models/'+id+'.glb',import.meta.url));
    const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
    const body=scene.getObjectByName('SprungBody');
    assert.ok(body.getObjectByName('Paint')?.isMesh,spec.name);
    assert.ok(body.getObjectByName('SteeringWheel'),spec.name);
    const materials=new Set();
    scene.traverse(node=>{
      if(!node.isMesh)return;
      materials.add(node.material.name);
      assert.ok(node.geometry.attributes.position.array.every(Number.isFinite),spec.name);
    });
    for(const name of ['Glass','Alloy','Headlight','BrakeLight','ReverseLight','LeftIndicator','RightIndicator'])
      assert.ok(materials.has(name),spec.name+' / '+name);
    for(const suffix of ['FL','FR','RL','RR']){
      const wheel=scene.getObjectByName('Wheel_'+suffix);
      assert.equal(wheel.children[0].name.startsWith('Rolling'),true);
      assert.ok(Math.abs(wheel.position.y-spec.wheel)<.001);
      if(spec.track){
        const axle=suffix[0]==='F'?0:1;
        assert.ok(Math.abs(2*Math.abs(wheel.position.x)-spec.track[axle])<.001);
        assert.ok(Math.abs(wheel.position.z-(spec.length/2-spec.frontOverhang-axle*spec.base))<.001);
      }
    }
  }
});

test('signature cars respond to steering, braking and reverse',()=>{
  for(const id of luxuryIds){
    const spec=cars[id],car=createDrive(spec,levels[0]);
    for(const input of [['throttle','left'],['brake'],['reverse']]){
      const controls=new Set(input);
      for(let i=0;i<120;i++)driveStep(car,spec,controls,{obstacles:[]},levels[0],1/120);
      assert.ok(car.wheelTravel.every(Number.isFinite));
      if(input.includes('left'))assert.ok(car.x<0&&car.speed>0);
      if(input.includes('brake'))assert.equal(car.speed,0);
      if(input.includes('reverse'))assert.ok(car.gear==='R'&&car.speed<0);
    }
  }
});
