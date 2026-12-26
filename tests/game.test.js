import test from 'node:test';
import assert from 'node:assert/strict';
import {cars, starterCar, restoreGarage} from '../src/cars.js';
import {levels,furthestUnlockedLevel} from '../src/levels.js';
import {createDrive,driveStep,surround,parkingCheck,crossesGate,overlaps} from '../src/driving.js';
import {challengeLevel,achievements,crossingCar,recordChallenge,modes,careerPayout} from '../src/challenges.js';

import {upcomingTurn} from '../src/drive-assist.js';
import {recordPose,ghostPose,saveReplay,loadReplay} from '../src/ghost.js';

const dt=1/120,deck=levels[0],empty={obstacles:[]};
test('every car fits every bay when aligned in the required direction',()=>{
  for(const level of levels)for(const spec of Object.values(cars)){
    const [x,z,angle]=level.bay;
    const car={...createDrive(spec,level),x,z,angle:angle+(level.course&&!level.pullUp?Math.PI:0),staged:true,gate:level.gates?.length??0};
    const check=parkingCheck(car,level);
    assert.ok(check.inside&&check.aligned&&check.centered,spec.name+' in '+level.name);
  }
});
test('clearance sectors are relative to the driver in both directions',()=>{
  const car=createDrive(cars[0],deck);
  const box={x:1.5,z:10,w:.5,d:.5,angle:0};
  assert.ok(surround(car,[box])[2]<.31);
  car.angle=0;
  assert.ok(surround(car,[box])[6]<.31);
  assert.ok(surround(car,[{...box,x:0,z:13}])[0]<.52);
});
test('precision caps speed at about 5 km/h and reverse brakes before switching',()=>{
  const spec=cars[0],car=createDrive(spec,deck);
  const input=new Set(['precision','throttle']);
  for(let i=0;i<360;i++)driveStep(car,spec,input,empty,deck,dt);
  assert.ok(car.speed>1.3&&car.speed<1.42);
  input.delete('throttle');input.add('reverse');
  driveStep(car,spec,input,empty,deck,dt);
  assert.equal(car.gear,'D');
  for(let i=0;i<120;i++)driveStep(car,spec,input,empty,deck,dt);
  assert.equal(car.gear,'R');assert.ok(car.speed<0);
});
test('gates count only in the intended direction',()=>{
  const from={x:0,z:1},to={x:0,z:-1},gate=[0,0,3,Math.PI];
  assert.ok(crossesGate(from,to,gate));assert.ok(!crossesGate(to,from,gate));
});
test('free drive stays open inside the bay, career ends after hold',()=>{
  for(const level of [deck,challengeLevel('free',0)]){
    const spec=cars[0],car=createDrive(spec,level);
    car.z=-2;
    let finished;
    for(let i=0;i<160;i++) finished=driveStep(car,spec,new Set(),empty,level,dt);
    assert.equal(finished,!level.free);
  }
});
test('challenge choices leave campaign and vehicle ownership untouched',()=>{
  const data={coins:240,completed:{},medals:{}};
  for(const mode of Object.keys(modes)){
    assert.ok(challengeLevel(mode,0,0,'2026-12-25').bay);
  }
  for(const day of ['2026-12-25','2026-12-25','2026-12-26'])recordChallenge(data,'daily',0,day,45);
  assert.equal(data.coins,440);assert.equal(furthestUnlockedLevel(data.completed),0);
  assert.notDeepEqual(crossingCar(0,0),crossingCar(0,1));
  assert.equal(restoreGarage({owned:[0],selected:9}).selected,starterCar);
  for(let i=0;i<30;i++){data.completed[i]=200;data.medals[i]=3}
  assert.ok(achievements(data).every(([,earned])=>earned));
});

test('turn prompts agree with the first bends at Harbor Avenue and Terminal West',()=>{
  for(const [idx,direction] of [[2,'Right'],[3,'Left']]){
    const {course,wet}=levels[idx];
    const car=course.samples.find(p=>upcomingTurn(p,course,wet));
    assert.equal(upcomingTurn(car,course,wet).direction,direction);
    assert.equal(upcomingTurn({...car,gear:'R'},course,wet),null);
  }
  for(const {bridge,side,exit} of levels[6].bridgeTurns){
    const turn=levels[6].course.samples.find(p=>p.distance>=exit.distance+5);
    const left=turn.dx*bridge.dz-turn.dz*bridge.dx>0;
    assert.equal(side>0,left);
  }
});

test('target arrow turns clockwise to the right at every heading',()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const car={...createDrive(cars[0],deck),angle,x:0,z:0};
    for(const side of [-1,1]){
      const x=10*Math.sin(angle)-side*Math.cos(angle);
      const z=10*Math.cos(angle)+side*Math.sin(angle);
      const check=parkingCheck(car,{bay:[x,z,angle]});
      assert.ok(Math.abs(check.heading-side*Math.atan(.1))<1e-6);
    }
  }
});

test('only first clears receive full rewards and mastery is paid once',()=>{
  const data={completed:{},medals:{}};
  assert.deepEqual(careerPayout(data,0,80,0,3),{points:165,bonus:60});
  data.completed[0]=165;data.medals[0]=2;
  assert.deepEqual(careerPayout(data,0,80,0,3),{points:6,bonus:60});
  data.medals[0]=3;
  assert.deepEqual(careerPayout(data,0,80,0,3),{points:6,bonus:0});
});

test('personal best playback interpolates recorded poses and ends on time',()=>{
  const frames=[];
  for(let i=0;i<=120;i++)recordPose(frames,{x:i/12,z:5,angle:6+i/120},i/120);
  assert.equal(frames.length,18);
  const track={time:1,car:0,frames};
  assert.deepEqual(ghostPose(track,.1),{x:1,z:5,angle:6.1});
  assert.equal(ghostPose(track,1.01),null);
  assert.equal(ghostPose(track,1).x,10);
  const storage={setItem(){throw Error('session only')}};
  saveReplay(storage,2,track);
  assert.equal(loadReplay(storage,2),track);
  assert.equal(loadReplay(storage,3),undefined);
});

test('career crossings have a clear start, practice points and parking bay',()=>{
  const routes=levels.filter(l=>l.serviceLane!==undefined);
  assert.equal(routes.length,8);
  for(const l of routes){
    const lane={x:0,z:l.serviceLane,w:cars[3].width,d:32,angle:Math.PI/2};
    assert.notDeepEqual(crossingCar(0,0,l.serviceLane),crossingCar(0,2,l.serviceLane));
    for(const spec of Object.values(cars)){
      const car=createDrive(spec,l);
      const [x,z,angle]=l.bay;
      for(const pose of [car,{x,z,angle},...l.practice??[]])
        assert.ok(!overlaps({...car,...pose},lane),l.name+' / '+spec.name);
    }
  }
});

test('wall impacts use the nearest part of a long obstacle and free drive remains undamaged',()=>{
  const wall={x:0,z:0,w:32,d:.4,angle:0};
  for(const free of [true,false]){
    const spec=cars[0],car={...createDrive(spec,deck),x:8,z:spec.length/2+.21,speed:5};
    driveStep(car,spec,new Set(),{obstacles:[wall]},{...deck,free},dt);
    assert.equal(car.damage===0,free);
    if(!free)assert.deepEqual(car.impact,{x:8,z:.2,label:'Barrier'});
  }
});
