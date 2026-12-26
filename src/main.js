import * as T from 'three';
import { cars, starterCar, carIds, paintColors, glowColors, restoreGarage } from './cars.js';
import { baySize, levels, lotHalfDepth, roadHeight, tollWait, furthestUnlockedLevel, resumeLevel } from './levels.js';
import { parkingManeuvers } from './level-designs.js';
import { createDrive, driveStep, clearance, parkingCheck, parkingHold, practiceDrillResult } from './driving.js';
import { makeWorld, makeStudio, studioReflection, disposeWorld, loadConcreteTexture, updateStopSignal, updateTollGate } from './world.js';
import {dent,repair} from './damage.js';
import {recordPose,ghostPose,loadReplay,saveReplay} from './ghost.js';
import { makeVehicle, makeTraffic, ghostCar, customize, poseVehicle, placeOnRoad, removeVehicle } from './vehicles.js';
import { DriveAudio } from './audio.js';
import { connectPlatform, gameplay } from './platform.js';
import { upcomingTurn, practiceNearImpact, improveRecords } from './drive-assist.js';
import { drawParkingDiagram } from './parking-diagram.js';
import './style.css';
import {surround} from './driving.js';
import {desktop, mountDesktop, preferences, routeMap, pollController} from './desktop.js';
import {careerPayout, replayReward, modes,challengeLevel,achievements,crossingCar,dayKey,recordChallenge,valetCars} from './challenges.js';
import {bindPedals,drawMap,makeMirrors} from './instruments.js';
import './instruments.css';
mountDesktop();

const ui=Object.fromEntries([...document.querySelectorAll('[id]')].map((node)=>[node.id,node]));
const gearLabels=[...document.querySelectorAll('[data-gear]')];
const nav=[...document.querySelectorAll('[data-page]')];
const sensorBars=[...ui.sensor.children];
const controls=new Set();
const touch=matchMedia('(any-pointer:coarse)').matches||!desktop;
const pedals=[...ui.pedals.querySelectorAll('button')];
const renderMirrors=makeMirrors(ui.mirrors);
let mirrorOverride=null,restartLeft=0;
document.body.classList.toggle('touch',touch);
const fleet=carIds.filter(id=>desktop||!cars[id].apex);
let mode='career',stage=0,day=dayKey(),valetElapsed=0,settingsOnly=false;
let autoView=null,previousButtons=[],padInputs=[],padAxis=0;
let moving=[],sectors=Array(8).fill(Infinity);
const noClock=()=>mode==='free'||mode==='trial';
const guidance=()=>desktop&&preferences.assist&&mode!=='hardcore';
const missionTime=()=>mode==='sprint'?goalTime():level().time;
const selectedCar=()=>mode==='trial'?showroomIndex:mode==='valet'?valetCars[stage]:data.selected;
const keys=new Map();
bindPedals(ui.pedals,keys,refreshControls);
const audio=new DriveAudio();
const names=['Chase cam','Cockpit','Top-down','Reverse cam'];
const qualities=['Low','Medium','High'];
let defaultQuality=matchMedia('(pointer:coarse)').matches?'Low':'Medium';
const storageKey='parking-panic.simulator.v1';
let data={coins:240,owned:[0,starterCar],selected:starterCar,completed:{},medals:{},records:{},kits:{},quality:defaultQuality,muted:false,lastLevel:0};
let storage, platformMuted=false, focused=true;
function loadSave(sdk) {
  try { storage=window.localStorage; } catch { /* Some iframes disable standalone storage. */ }
  if (sdk) {
    try {
      sdk.data.getItem(storageKey);
      storage=sdk.data;
    } catch(error) {
      if (error?.code!=='dataModuleDisabled') console.warn('Platform progress',error);
    }
  }
  try {
    const saved=JSON.parse(storage?.getItem(storageKey)??'null');
    if (saved && Array.isArray(saved.owned) && saved.owned.includes(0) && Number.isFinite(saved.coins)) {
      data={...data,...saved,...restoreGarage(saved)};
    }
  } catch { /* Session state stays active if persistence is unavailable. */ }
}
const persist=()=>{
  try { storage?.setItem(storageKey,JSON.stringify(data)); } catch { /* Session state stays active. */ }
  ui.balance.textContent=data.coins.toLocaleString();
};

let renderer, world, vehicle, concreteTexture, cameraMode=0, zoom=1, orbit=0, indicator=0, headlights=true;
const scene=new T.Scene(), camera=new T.PerspectiveCamera(53,1,.055,160);
const cameraPosition=new T.Vector3(), cameraTarget=new T.Vector3(), smoothedTarget=new T.Vector3();
let drive, countdown=0, gearInHud, previousHud=0, distances=[Infinity,Infinity,Infinity];
let page='drive', scenePage='', levelIndex=levels[data.lastLevel]?data.lastLevel:0, showroomIndex=data.selected;
let active=false, finished=false, loading=true, booted=false, loadVersion=0, cameraSnap=true, rain;
let accumulator=0, lastFrame=0, lastRender=0, renderBudget=0, average=16.7, fallback=false, slowFor=0, fastFor=0;
let projectionLights, practiceSection=null, overheadReturn=null, crashPractice=null, turnPreview=null, turnFraming=0;
const ghostMaterial=new T.MeshBasicMaterial({color:0x65ecff,transparent:true,opacity:.17,depthWrite:false});
let replay=null,ghost=null,recording=null,impactPulse=0;
function clearGhost(){
  ghost?.removeFromParent();
  ghost=null;replay=null;recording=null;
}
function prepareReplay(){
  clearGhost();
  if(mode!=='career'||practiceSection)return;
  recording=[];
  recordPose(recording,drive,0);
  const track=loadReplay(storage,levelIndex);
  if(!track||!cars[track.car])return;
  replay=track;
  ghostCar(track.car,ghostMaterial).then(model=>{
    if(replay!==track||ghost)return;
    ghost=model;scene.add(ghost);
    ui['ghost-badge'].textContent='Ghost · '+track.time.toFixed(1)+' s';
  }).catch(()=>{ /* A missing optional model must not block a run. */ });
}
function moveGhost(){
  if(!ghost)return;
  const hideBadge=!active||!preferences.ghost;
  if(ui['ghost-badge'].hidden!==hideBadge)ui['ghost-badge'].hidden=hideBadge;
  const pose=active&&preferences.ghost&&ghostPose(replay,level().time-countdown);
  const gap=pose?Math.hypot(drive.x-pose.x,drive.z-pose.z):0;
  ghost.visible=gap>.8;
  if(ghost.visible){
    ghostMaterial.opacity=Math.min(.18,(gap-.8)*.06);
    placeOnRoad(ghost,level(),pose.x,pose.z,pose.angle);
  }
}
const markerPosition=new T.Vector3();
const guides=new T.Group();
const guideLines=[];
for (let i=0;i<2;i++) for (const color of [0xe96253,0xffcf65,0x6bf3cb]) {
  const geometry=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(8*3),3));
  const line=new T.Line(geometry,new T.LineBasicMaterial({color,depthTest:false,transparent:true,opacity:.94,toneMapped:false}));
  line.frustumCulled=false; line.renderOrder=5; guides.add(line); guideLines.push(line);
}
guides.visible=false; scene.add(guides);

function updateSize() {
  if (!renderer) return;
  const {clientWidth:w,clientHeight:h}=ui.render;
  if (!w || !h) return;
  const quality=ui.quality.value;
  const pixels=Math.min(devicePixelRatio,quality==='High'?1.6:quality==='Medium'?1.15:.80);
  renderer.setPixelRatio(pixels);
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  camera.fov = w/h < .9 ? 65 : 53;
  camera.updateProjectionMatrix();
}
const level=()=>challengeLevel(mode,levelIndex,stage,day);
const spec=()=>cars[vehicle?.index??data.selected];
const formatTime=(seconds)=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
const goalTime=()=>Math.floor(level().time*.65);
function showLoading(show,message) {
  loading=show; ui.loading.hidden=!show;
  ui.loading.classList.toggle('error',Boolean(message));
  ui.loading.querySelector('p').textContent=message||'Preparing the simulator';
}
function selectPage(name) {
  ui.paused.hidden=true;
  ui['settings-button'].hidden=!desktop||name!=='drive';
  page=name;
  for (const item of nav) {
    if (item.dataset.page===page) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  ui['drive-ui'].hidden=page!=='drive';
  ui['garage-ui'].hidden=page!=='garage';
  ui['levels-ui'].hidden=page!=='levels';
  ui['result-ui'].hidden=true;
  if (page==='levels') renderLevelList();
}
function clearControl() {
  controls.clear(); keys.clear(); padInputs=[]; padAxis=0; controls.axis=0;
  for(const button of pedals)button.classList.remove('pressed');
}
function setActive(value) {
  active=Boolean(value);
  if(!active) clearControl();
  gameplay(active);
  const label=active?'Pause':finished?'Retry':'Start driving';
  ui.start.firstElementChild.textContent=label;
  ui.start.title=label;
  ui.start.setAttribute('aria-label',label);
  ui.viewport.classList.toggle('driving',active);
  document.body.classList.toggle('in-run',active);
  ui.pedals.hidden=!touch||!active;
  ui['ghost-badge'].hidden=true;
  if(!active) {
    ui.mirrors.hidden=true;
    ui['route-map'].hidden=true;
    ui['restart-count'].hidden=true;
  }
  ui['drive-extra'].hidden=!desktop||!active;
  if(desktop&&!active&&audio.ctx){
    audio.mix.gain.setTargetAtTime(0,audio.ctx.currentTime,.05);
    audio.road.gain.setTargetAtTime(0,audio.ctx.currentTime,.05);
    audio.ambience.gain.setTargetAtTime(0,audio.ctx.currentTime,.05);
  }
  ui['mode-picker'].hidden=!desktop||active||mode==='trial';
  if(active&&desktop)ui.start.blur();
  if(desktop&&page==='drive')updateSize();
  if(active) {
    ui.paused.hidden=true;
    if(desktop&&drive?.gear==='R'&&cameraMode!==3)gearChanged();
  }
  ui['settings-button'].hidden=!desktop||page!=='drive'||finished;
}

function showPracticeOptions(select) {
  const sections=level().practice??[];
  select.replaceChildren(new Option('Practice a section',''),...sections.map((section,i)=>new Option(section.label??`Start near gate ${section.gate+1}`,String(i))));
  select.hidden=sections.length===0;
}

function resetDrive(section) {
  restartLeft=0;impactPulse=0;repair(vehicle);
  ui.paused.hidden=true;
  practiceSection=section??null;
  if(autoView) restoreView();
  if(moving.length)updateTraffic(0);
  if(mode==='hardcore'){cameraMode=1;orbit=0;zoom=1}
  sectors.fill(Infinity);
  crashPractice=null; turnPreview=null; turnFraming=0;
  drive=createDrive(spec(),level()); countdown=section?.time??missionTime(); finished=false; setIndicator(0);
  if(section) {
    Object.assign(drive,{x:section.x,z:section.z,angle:section.angle,gate:section.gate});
    if(section.gate>level().tollGate) drive.tollHold=tollWait;
    if(level().stop&&section.gate>level().stop.gate) drive.stopHold=level().stop.seconds;
  }
  prepareReplay();
  headlights=['garage','night'].includes(level().type);
  ui.headlights.setAttribute('aria-pressed',String(headlights));
  ui['scene-tag'].textContent=`LEVEL ${String(levelIndex+1).padStart(2,'0')} · ${practiceSection?(practiceSection.finishGate===undefined?'PRACTICE':'BRIDGE DRILL'):parkingManeuvers[level().maneuver].label.toUpperCase()}`;
  ui.location.textContent=level().name; ui['location-detail'].textContent=[level().landmark,level().weather,level().serviceLane!==undefined?'Cross traffic':''].filter(Boolean).join(' · ');
  const cleared=Boolean(data.completed[levelIndex]);
  ui.reward.textContent=practiceSection?'Practice':'+'+(cleared?replayReward(level()):level().reward);
  document.querySelector('.mission-reward span').textContent=practiceSection?'':cleared?'replay reward':'base reward';
  ui['run-goals'].textContent=practiceSection?(practiceSection.finishGate===undefined?'Practice runs award no coins or goals.':'Clear the bridge exit without hitting a rail or cone.'):`Goals · Clean run · Centered finish · Under ${formatTime(goalTime())}`;
  showPracticeOptions(ui['start-practice']);
  if(desktop) {
    const score=data.challenges?.[mode==='daily'?mode:mode+'-'+(['traffic','valet'].includes(mode)?0:levelIndex)];
    const best=score&&(mode!=='daily'||score.day===day)?' Best '+score.time.toFixed(1)+' s.':'';
    ui['mode-caption'].textContent=mode==='career'?'':modes[mode][1]+best;
    ui['start-practice'].hidden ||= mode!=='career';
    ui['mode'].value=mode;
    ui['drive-badge'].textContent=modes[mode][0]+'  /  '+(mode==='valet'?'Car '+(stage+1)+' of 3':level().name);
    ui['scene-tag'].textContent=mode==='career'?ui['scene-tag'].textContent:modes[mode][0].toUpperCase();
    if(mode!=='career'){
      ui['run-goals'].textContent=mode==='trial'?modes.trial[1]:mode==='valet'?'Customer '+(stage+1)+' of 3 · '+spec().name:mode==='daily'?'UTC · '+day:'';
      ui.reward.textContent=mode==='daily'?'+100':'';
    }
    document.querySelector('.mission-reward').hidden=mode!=='career';
    document.querySelector('.mission h2').textContent=noClock()?spec().name:mode==='career'?'Find your bay':modes[mode][0];
    ui.camera.disabled=mode==='hardcore';
    ui['view-name'].hidden=mode==='hardcore';
    document.querySelector('.sensor').hidden=!guidance();
    ui['bay-arrow'].hidden=mode==='hardcore'||noClock();
  }
  ui['result-ui'].hidden=true; distances=[Infinity,Infinity,Infinity];
  accumulator=0; cameraSnap=true; setActive(false); updateHud();
}
function detachScene() {
  clearGhost();repair(vehicle);
  moving=[]; removeVehicle(vehicle); vehicle=null;
  if (world) {
    world.traffic?.removeFromParent();
    disposeWorld(world); world=null;
  }
  if(rain) {rain.removeFromParent();rain.geometry.dispose();rain.material.dispose();rain=null;}
  projectionLights?.removeFromParent(); projectionLights=null;
}
function makeRain() {
  const amount=level().weather==='Heavy rain'?1250:420;
  const points=new Float32Array((ui.quality.value==='Low'?Math.floor(amount/3):amount)*6);
  const depth=(level().halfDepth??lotHalfDepth)+7;
  for(let i=0;i<points.length;i+=6) {
    points[i]=(Math.random()-.5)*58; points[i+1]=Math.random()*14; points[i+2]=(Math.random()*2-1)*depth;
    points.set([points[i]+.07,points[i+1]+.43,points[i+2]+.043],i+3);
  }
  rain=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(points,3)),
    new T.LineBasicMaterial({color:0xbcd6e8,transparent:true,opacity:.28,depthWrite:false}));
  scene.add(rain);
}
function lamps() {
  const group=new T.Group();
  for(const x of [-.58,.58]) {
    const light=new T.SpotLight(0xc4e6ff,34,19,.32,.74,1.25);
    light.position.set(x,.58,spec().length/2);
    light.target.position.set(x*1.8,.02,13);
    group.add(light,light.target);
  }
  vehicle.root.add(group); return group;
}

async function openDrive({reset=true,restart=false}={}) {
  const version=++loadVersion;
  selectPage('drive'); setActive(false);
  if (scenePage==='drive' && world && vehicle && !reset && !loading) {
    if(finished) resetDrive();
    return;
  }
  showLoading(true);
  try {
    const chosen=selectedCar();
    const [car,texture]=await Promise.all([makeVehicle(chosen,{occupied:true}),loadConcreteTexture()]);
    if (version!==loadVersion) {removeVehicle(car);return;}
    detachScene(); vehicle=car;
    const settings=ui.quality.value;
    concreteTexture=texture;
    world=makeWorld(scene,level(),settings,concreteTexture);
    world.traffic=new T.Group(); scene.add(world.traffic);
    const parkedWorld=world;
    await Promise.all(parkedWorld.parked.map(async ([x,z,angle,index])=>{
      const model=await makeTraffic(index);
      if(version!==loadVersion || world!==parkedWorld) return;
      placeOnRoad(model,level(),x,z,angle);
      parkedWorld.traffic.add(model);
      parkedWorld.obstacles.push({x,z,angle,w:cars[index].width,d:cars[index].length,footprint:cars[index].footprint,vehicle:true});
    }));
    if(version!==loadVersion) return;
    if(mode==='traffic'||level().serviceLane!==undefined){
      const trafficIds=mode==='traffic'?[5,3]:[3];
      for(const [i,id] of trafficIds.entries()){
        const model=await makeTraffic(id);
        if(version!==loadVersion) return;
        const obstacle={...crossingCar(i,0,level().serviceLane),w:cars[id].width,d:cars[id].length,vehicle:true};
        world.traffic.add(model); world.obstacles.push(obstacle);
        moving.push({model,obstacle});
      }
      updateTraffic(0);
    }
    if (level().type==='city') makeRain();
    scene.add(vehicle.root);
    customize(vehicle,data.kits[chosen]);
    projectionLights=lamps();
    scenePage='drive'; mirrorOverride=null; autoView=null; cameraMode=0; orbit=0; zoom=1; overheadReturn=null;
    resetDrive(); applyCamera(1); poseVehicle(vehicle,drive,{headlights,indicator,level:level()});
    showLoading(false);
    if(restart)startCountdown();
  } catch (error) { failLoad(error,version); }
}
function failLoad(error,version) {
  console.error(error);
  if(version===loadVersion) showLoading(true,'The simulator could not load. Reload the page to retry.');
}

const showroomAngles={front:.11,rear:Math.PI+.14,rotate:-.22};
const showroomButtons=[...document.querySelectorAll('[data-showroom]')];
let showroomView='rotate';

function setShowroomView(view) {
  showroomView=view;
  orbit=0;
  if(vehicle&&scenePage==='garage') vehicle.root.rotation.y=showroomAngles[view];
  showroomButtons.forEach((button)=>button.setAttribute('aria-pressed',String(button.dataset.showroom===view)));
}

async function openGarage(change=false) {
  const version=++loadVersion;
  selectPage('garage'); setActive(false);
  if (!change) {showroomIndex=data.selected;showroomView='rotate';}
  mode='career';stage=0;
  showLoading(true);
  try {
    const car=await makeVehicle(showroomIndex);
    if(version!==loadVersion) { removeVehicle(car);return; }
    if(scenePage!=='garage') {
      detachScene(); world=makeStudio(scene); zoom=1; orbit=0; cameraSnap=true;
    } else removeVehicle(vehicle);
    vehicle=car; scene.add(car.root);
    scenePage='garage';
    customize(vehicle,data.kits[showroomIndex]);
    poseVehicle(vehicle,{x:0,z:0,angle:showroomAngles[showroomView],pitch:0,roll:0,bump:0,steer:0,travel:0,gear:'P',brake:false},{headlights:true,indicator:0});
    setShowroomView(showroomView);
    renderGarage();
    showLoading(false);
  } catch(error) { failLoad(error,version); }
}

function startLevel(index) {
  if(!levels[index]||index>furthestUnlockedLevel(data.completed)) return;
  mode='career';stage=0;levelIndex=index;
  data.lastLevel=index;
  persist();
  openDrive();
}

function renderLevelList() {
  const list=ui['level-list'];
  const unlocked=furthestUnlockedLevel(data.completed);
  ui['level-count'].textContent=`${unlocked+1} OF ${levels.length} LEVELS UNLOCKED`;
  const chapters=new Map([[0,'Parking basics'],[6,'Technical routes'],[14,'Advanced courses'],[22,'Expert courses']]);
  const resume=resumeLevel(data.lastLevel,data.completed);
  ui['continue-level'].textContent=`Continue · Level ${resume+1}`;
  ui['continue-level'].onclick=()=>startLevel(resume);
  let current;
  list.replaceChildren(...levels.flatMap((item,index)=>{
    const button=document.createElement('button');
    button.className='level-option';
    const locked=index>unlocked;
    button.disabled=locked;
    if(index===resume) {
      button.setAttribute('aria-current','true');
      current=button;
    }
    const name=document.createElement('b'); name.textContent=`${String(index+1).padStart(2,'0')} · ${item.name}`;
    const detail=document.createElement('span');
    const bridgeLabel=item.bridges?.length>1?`${item.bridges.length} bridges`:item.bridges?.[0].label;
    const feature=[bridgeLabel,item.breakers&&`${item.breakers.length} speed breakers`].filter(Boolean).join(' · ')||`${item.gates?.length} gates`;
    const course=item.course?`${Math.round(item.course.length)} m · ${feature}`:item.place;
    detail.textContent=`${parkingManeuvers[item.maneuver].label} · ${course}${item.tollGate===undefined?'':' · Toll gate'} · ${formatTime(item.time)}`;
    const prize=document.createElement('em');
    prize.textContent=locked?`Clear Level ${index}`:data.completed?.[index]?'Best '+data.completed[index]+' coins'+(data.medals?.[index]?` · ${data.medals[index]}/3 goals`:''):'+'+item.reward+' coins';
    if(desktop){
      button.append(routeMap(item));
      if(locked) prize.textContent='Locked';
      if(data.completed[index]) prize.textContent='★'.repeat(data.medals[index]??0)+'☆'.repeat(3-(data.medals[index]??0));
    }
    button.append(name,detail,prize);
    const record=data.records?.[index];
    if(record&&!locked) {
      const records=document.createElement('span');
      records.className='level-records';
      const time=(seconds)=>`${formatTime(Math.floor(seconds))}.${Math.floor(seconds*10)%10}`;
      const clean=record.clean===null?'No clean run yet':`Clean ${time(record.clean)}`;
      records.textContent=`Best ${time(record.fastest)} · ${clean} · Best park ${record.accuracy.side} cm side / ${record.accuracy.length} cm length / ${record.accuracy.angle}°`;
      button.append(records);
    }
    button.onclick=()=>startLevel(index);
    if(!chapters.has(index)) return [button];
    const heading=document.createElement('h2');
    heading.className='level-chapter';
    heading.textContent=chapters.get(index);
    return [heading,button];
  }));
  if(desktop) {
    const badges=achievements(data);
    ui.badges.firstElementChild.textContent='Achievements   ·   '+badges.filter(a=>a[1]).length+' / '+badges.length;
    ui.badges.lastElementChild.replaceChildren(...badges.map(([name,earned,description])=>{
      const row=document.createElement('p');
      row.textContent=(earned?'✓ ':'○ ')+name+'  ·  '+description;
      row.classList.toggle('earned',earned);return row;
    }));
  }
  list.scrollTop=current.offsetTop>list.clientHeight*.5?current.offsetTop-34:0;
}
function renderGarage() {
  const car=cars[showroomIndex], owned=data.owned.includes(showroomIndex);
  ui['car-type'].textContent=car.type.toUpperCase();
  ui['car-name'].textContent=car.name;
  ui['car-length'].textContent=`${car.length.toFixed(2)} m`;
  ui['car-width'].textContent=`${car.width.toFixed(2)} m`;
  ui['car-weight'].textContent=`${car.mass.toLocaleString()} kg`;
  if(!ui['car-picker'].options.length) {
    const offroad=document.createElement('optgroup'), sport=document.createElement('optgroup');
    const luxury=document.createElement('optgroup');
    luxury.label='Signature collection';
    offroad.label='Off-road collection'; sport.label='Performance collection';
    fleet.forEach((index)=>{
      const entry=cars[index];
      const option=document.createElement('option');
      option.value=String(index);option.textContent=entry.name;
      (entry.luxury?luxury:entry.style?sport:offroad).append(option);
    });
    ui['car-picker'].append(luxury,offroad,sport);
  }
  ui['car-picker'].value=String(showroomIndex);
  ui.equip.textContent=data.selected===showroomIndex?'Equipped':owned?'Equip vehicle':`Unlock · ${car.cost} coins`;
  ui.equip.disabled=data.selected===showroomIndex || (!owned && data.coins<car.cost);
  const kit=data.kits[showroomIndex]??{};
  const badges=achievements(data);
  if(desktop) {
    ui.plate.value=kit.plate??'';
    ui.plate.placeholder=car.luxury?car.name.toUpperCase():'PANIC';
    if(!owned&&car.apex){ui.equip.textContent='Clear Level 30 to unlock';ui.equip.disabled=true}
    else if(!owned&&data.coins<car.cost) ui.equip.textContent=car.cost+' coins · Need '+(car.cost-data.coins)+' more';
    const radius=entry=>entry.base/Math.tan(entry.offroad?.63:entry.style==='monarch'?.55:.59);
    const diff=radius(car)-radius(cars[data.selected]);
    ui.compare.textContent='Turn radius '+radius(car).toFixed(1)+' m'+(showroomIndex===data.selected?'': '  ·  '+Math.abs(diff).toFixed(1)+' m '+(diff<0?'tighter':'wider'));
    ui.fleet.replaceChildren(...fleet.map(id=>{
      const item=document.createElement('button');
      item.setAttribute('aria-pressed',String(id===showroomIndex));
      item.title=cars[id].name;
      const preview=new Image(94,39);
      preview.src=new URL(`previews/${id}.webp`,document.baseURI).href;
      preview.alt='';preview.draggable=false;
      item.append(preview);
      const name=document.createElement('span');name.textContent=cars[id].name;
      const status=document.createElement('small');
      status.textContent=data.selected===id?'Equipped':data.owned.includes(id)?'Owned':cars[id].apex?'Level 30':cars[id].cost+' coins';
      item.append(name,status);item.onclick=()=>{if(!loading){showroomIndex=id;openGarage(true)}};
      return item;
    }));
    ui.fleet.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  const defaults={
    finish:0,seats:car.defaultSeats??0,paint:paintColors.indexOf(car.color),wheels:car.defaultWheels??0,tint:car.defaultTint??0,glow:0,
  };
  const colorStyle=(color)=>'#'+color.toString(16).padStart(6,'0');
  const options=[
    ['Body paint','paint',paintColors.map(colorStyle),['Crimson','Pearl','Graphite','Cobalt','Sage','Bronze','Sapphire','Titanium','Racing Green','Desert Sand','Canyon Red','Steel Blue','Copper','Glacier','Storm Gray','Metallic Black','Atlantic Blue','Midnight Plum','Aurora','Rosso','Oxford Blue','Viridian','Ember']],
    ['Alloy wheels','wheels',['Silver','Dark','Gold']],
    ['Window tint','tint',['Clear','Smoke','Limo']],
    ['Underglow','glow',['Off',...glowColors.slice(1).map(colorStyle)],['Off','Ice','Violet','Mint','Red']],
  ];
  if(desktop) {
    options[1][2].push('Bronze','Ice');
    options.splice(1,0,['Finish','finish',['Gloss','Matte','Metallic']]);
    options.push(['Interior','seats',['Onyx','Tan','Ivory','Wine']]);

  }
  ui.swatches.replaceChildren(...options.map(([label,name,values,labels])=>{
    const group=document.createElement('div'); group.className='swatch-row';
    const title=document.createElement('span'); title.textContent=label;
    const row=document.createElement('div');
    values.forEach((value,i)=>{
      if(name==='paint'&&i===18&&(!desktop||!badges[6][1]))return;
      const button=document.createElement('button'); button.className='swatch';
      const text=labels?.[i]??value;
      button.title=text; button.setAttribute('aria-label',label+' '+text);
      if(value.startsWith('#')) button.style.background=value;
      else button.textContent=value;
      button.setAttribute('aria-pressed',String((kit[name]??defaults[name])===i));
      const unlock=name==='wheels'&&i>=3?i-1:name==='seats'&&i===3?4:0;
      if(unlock&&!badges[unlock][1]){button.disabled=true;button.title=badges[unlock][2]}
      button.onclick=()=>{
        if(loading || vehicle.index!==showroomIndex) return;
        const updated={...data.kits[showroomIndex],[name]:i};
        data.kits[showroomIndex]=updated;
        customize(vehicle,updated); persist(); renderGarage();
      };
      row.append(button);
    });
    group.append(title,row); return group;
  }));
}

function updateHud() {
  if (!drive) return;
  const speed=Math.round(Math.abs(drive.speed)*3.6), seconds=Math.max(0,Math.ceil(countdown));
  const pad=(n)=>String(n).padStart(2,'0');
  ui.timer.textContent=noClock()?'∞':pad(Math.floor(seconds/60))+':'+pad(seconds%60);
  ui.speed.textContent=pad(speed);
  ui.gauge.style.setProperty('--speed',Math.min(speed/45,1)*275+'deg');
  ui.damage.textContent=Math.round(drive.damage)+'%';
  ui['damage-bar'].value=drive.damage;
  if (gearInHud!==drive.gear) {
    if(desktop&&active)gearChanged();
    gearInHud=drive.gear;
    gearLabels.forEach((label)=>{
      const selected=label.dataset.gear===gearInHud;
      label.classList.toggle('selected',selected);
      if(selected) label.setAttribute('aria-current','true');
      else label.removeAttribute('aria-current');
    });
  }
  const routeProgress=ui['route-progress'];
  const gateCount=practiceSection?.finishGate===undefined?level().gates?.length:practiceSection.finishGate-practiceSection.gate+1;
  const gatesCleared=drive.gate-(practiceSection?.finishGate===undefined?0:practiceSection.gate);
  routeProgress.hidden=!gateCount;
  if(gateCount) routeProgress.textContent=`Gates ${Math.min(gateCount,gatesCleared)}/${gateCount}`;
  const nearest=Math.min(...distances);
  const lit=nearest<3 ? Math.min(7,Math.ceil((3.1-nearest)*2.4)) : 0;
  sensorBars.forEach((bar,i)=>bar.className=Math.abs(i-3)*2 < lit ? (nearest<.72?'danger':nearest<1.6?'near':'clear'):'');
  const check=parkingCheck(drive,level());
  turnPreview=upcomingTurn(drive,level().course,level().wet);
  const state=check.toll?'toll':check.stop?'crossing':check.gate?'gate':check.pullUp?'pullUp':
    check.inside&&check.aligned?(check.stopped?'hold':'stop'):check.near?'align':'route';
  ui['bay-arrow'].style.setProperty('--bearing',`${check.heading-Math.PI/2}rad`);
  const drill=practiceSection?.finishGate!==undefined;
  const drillFinish=drill&&drive.gate===practiceSection.finishGate;
  const target=drillFinish?'Drill finish':check.toll?'Toll gate':check.stop?level().stop.label:check.gate?`Gate ${drive.gate+1}/${level().gates.length}`:check.pullUp?'Pull-up markings':'Target bay';
  ui['bay-distance'].textContent=state==='hold'?'✓ Parking check':`${target} · ${Math.round(check.distance)} m`;
  ui['bay-check'].textContent={
    hold:'Hold still to confirm',
    stop:'Stop completely in the bay',
    toll:drive.tollHold>0?`Hold still for ${(tollWait-drive.tollHold).toFixed(1)} s`:`Stop in front of the toll gate for ${tollWait} s`,
    crossing:drive.stopHold>0?`Hold still for ${(level().stop.seconds-drive.stopHold).toFixed(1)} s`:'Stop at the line for one second.',
    gate:drill?'Brake on the ramp and follow the cones through the turn.':'Follow the arrows. Cone contact ends the run.',
    pullUp:'Drive to the pull-up markings before reversing.',
    align:parkingManeuvers[level().maneuver].instruction,
    route:levelIndex===0&&drive.travel<2?'Use W or ↑ to move and Space to brake. Use A and D to steer.':parkingManeuvers[level().maneuver].instruction,
  }[state];
  if(state==='gate'&&turnPreview) ui['bay-check'].textContent=`Brake · ${turnPreview.direction} turn ahead`;
  if(state==='gate'&&level().bridgeTurns) {
    const exitTurn=level().bridgeTurns?.find(({bridge,exit})=>{
      const dx=drive.x-exit.x,dz=drive.z-exit.z;
      const along=dx*bridge.dx+dz*bridge.dz;
      return along>=-5&&along<=2&&Math.abs(dx*bridge.dz-dz*bridge.dx)<bridge.width/2;
    });
    if(exitTurn) ui['bay-check'].textContent=`Brake · ${exitTurn.side>0?'Left':'Right'} turn at bridge exit`;
  }
  const crossing=level().serviceLane;
  if(crossing!==undefined&&state==='gate'&&Math.abs(crossing-drive.z)<10&&
    (crossing-drive.z)*Math.cos(drive.angle)>0){
    ui['bay-check'].textContent='Yield to cross traffic · '+Math.round(Math.abs(crossing-drive.z))+' m';
  }
  if(level().bridgeTurns&&drive.railNotice>0&&drive.railImpact&&!check.toll) {
    const {side,speed}=drive.railImpact;
    ui['bay-check'].textContent=`Hit the ${side} bridge rail at ${speed} km/h. Brake before turning.`;
  }
  const progress=ui['parking-hold'];
  progress.hidden=state!=='hold'&&!(check.toll&&drive.tollHold>0)&&!(check.stop&&drive.stopHold>0);
  progress.setAttribute('aria-label',check.toll||check.stop?'Stop progress':'Parking check progress');
  progress.value=check.toll?drive.tollHold/tollWait:check.stop?drive.stopHold/level().stop.seconds:drive.hold/parkingHold;
  ui['view-name'].lastElementChild.textContent=names[cameraMode].toUpperCase();
  if(desktop) updateDesktopHud(check,state);
  if(touch&&state==='route'&&levelIndex===0&&drive.travel<2&&mode==='career'){
    ui['bay-check'].textContent=active?'Hold GO to move · STOP to brake':'Tap Start driving for touch controls';
  }
  ui['route-map'].hidden=!active||noClock()||mode==='hardcore'||(desktop&&!guidance())||check.near;
  if(!ui['route-map'].hidden)drawMap(ui['route-map'],level(),drive,moving);
  const mirrors=mirrorOverride??cameraMode===1;
  ui['mirror-switch'].setAttribute('aria-pressed',String(mirrors));
  ui.mirrors.hidden=!active||!mirrors;
}

function showParkingAccuracy() {
  const check=parkingCheck(drive,level());
  const {sideOffset,lengthOffset,alignment}=check;
  const accuracy=ui['parking-accuracy'];
  accuracy.textContent=`Parking accuracy · ${Math.round(sideOffset*100)} cm sideways · ${Math.round(lengthOffset*100)} cm lengthwise · ${Math.round(alignment*180/Math.PI)}° off-angle`;
  drawParkingDiagram(ui['parking-diagram'],drive,level(),check,baySize);
  ui['parking-review'].hidden=false;
  return check;
}

function finish(won,drillResult) {
  finished=true; setActive(false); drive.gear='P'; drive.speed=0;
  const contact=drive.contact;
  const drill=practiceSection?.finishGate!==undefined;
  const collision=!won&&Boolean(drive.impact&&(contact||drillResult==='hit'||drive.damage>=100));
  ui['result-ui'].classList.toggle('collision-review',collision);
  ui['impact-marker'].hidden=true;
  ui['parking-review'].hidden=true;
  ui['next-goal'].hidden=true;
  ui.awards.hidden=true;
  if(collision) ui['impact-marker'].lastElementChild.textContent=drive.impact.label;
  if(mode!=='career'){finishChallenge(won);return}
  crashPractice=collision&&!drill?practiceNearImpact(level(),drive):null;
  ui['practice-crash'].hidden=!crashPractice;
  ui['result-title'].textContent=drill?(won?'Bridge turn cleared':drillResult==='hit'?'Bridge drill interrupted':'Time expired'):won?(practiceSection?'Practice complete':'Parked successfully'):contact?(contact==='cone'?'Cone hit':'Vehicle contact'):drive.damage>=100?'Vehicle disabled':'Time expired';
  ui['next-level'].hidden=!won||practiceSection;
  ui['next-level'].firstChild.textContent=levelIndex===levels.length-1?'All levels ':`Play Level ${levelIndex+2} `;
  if(drill) {
    const hit=drive.railImpact;
    ui['result-detail'].textContent=won?`Clean exit in ${(practiceSection.time-countdown).toFixed(1)} s. Press R to run it again.`:
      hit?`You hit the ${hit.side} rail at ${hit.speed} km/h. Brake before turning. Press R to retry.`:
      drillResult==='hit'?`You hit ${drive.contact==='vehicle'?'a vehicle':drive.contact==='cone'?'a cone':'a barrier'}. Press R to retry.`:
      'Reach the finish gate within 30 seconds. Press R to try again.';
    if(won) audio.effect(540,.36,.067);
  } else if(won&&practiceSection) {
    showParkingAccuracy();
    ui['result-detail'].textContent='Restart the full level to earn coins and goals.';
    audio.effect(540,.36,.067);
  } else if(won) {

    const clean=drive.damage===0;
    const accuracy=showParkingAccuracy();
    const {centered}=accuracy;
    const targetTime=goalTime();
    const onTime=level().time-countdown<=targetTime;
    const goals=Number(clean)+Number(centered)+Number(onTime);
    const elapsed=level().time-countdown;
    const isBest=elapsed<(data.records?.[levelIndex]?.fastest??Infinity);
    const before=achievements(data);
    const {points,bonus}=careerPayout(data,levelIndex,countdown,drive.damage,goals);
    data.coins+=points+bonus;
    data.completed??={};
    data.completed[levelIndex]=Math.max(points,data.completed[levelIndex]??0);
    data.medals??={};
    data.medals[levelIndex]=Math.max(goals,data.medals[levelIndex]??0);
    data.records??={};
    data.records[levelIndex]=improveRecords(data.records[levelIndex],level().time-countdown,clean,accuracy);
    if(desktop&&levelIndex===29&&!data.owned.includes(9)) data.owned.push(9);
    persist();
    if(recording&&elapsed<(loadReplay(storage,levelIndex)?.time??Infinity)){
      saveReplay(storage,levelIndex,{time:elapsed,car:vehicle.index,frames:recording});
    }
    const nextGoal=!clean?'Finish a clean run':!centered?'Center the car in the bay':!onTime?`Finish in under ${formatTime(targetTime)}`:null;
    ui['next-goal'].hidden=!nextGoal;
    if(nextGoal) ui['next-goal'].textContent=`Next goal · ${nextGoal}`;
    ui['result-detail'].textContent=`+${points+bonus} coins · ${goals}/3 goals · ${clean?'Clean run earned':'Clean run missed'} · ${centered?'Centered finish earned':'Centered finish missed'} · ${onTime?'Time goal earned':`Time goal missed (${formatTime(targetTime)})`}`;
    if(desktop){
      const earned=achievements(data).filter((a,i)=>a[1]&&!before[i][1]).map(a=>a[0]);
      ui.awards.hidden=false;
      ui.awards.innerHTML=[['Clean run',clean],['Centered',centered],['Under '+formatTime(targetTime),onTime]].map(([label,yes])=>
        '<div class="'+(yes?'earned':'')+'"><b>'+(yes?'★':'☆')+'</b>'+label+'</div>').join('');
      ui['result-detail'].textContent='+'+(points+bonus)+' coins'+(bonus?' · 60 mastery bonus':'')+' · '+elapsed.toFixed(1)+' s'+(isBest?' · Personal best':'')+(earned.length?' · Unlocked '+earned.join(', '):'');
    }
    audio.effect(540,.36,.067);
  } else if(contact) {
    ui['result-detail'].textContent=contact==='cone'?'Cone contact ended this run.':'Vehicle contact ended this run.';
  } else if(drive.damage>=100&&drive.railImpact) {
    const {side,label,speed}=drive.railImpact;
    ui['result-detail'].textContent=`Hit the ${side} rail on the ${label.toLowerCase()} at ${speed} km/h. Slow before the bridge exit.`;
  } else ui['result-detail'].textContent='Try the same bay again or choose another location.';
  ui.retry.textContent=practiceSection?'Restart full level':'Retry';
  ui.retry.className=!won&&!drill?'primary':'subtle';
  ui['retry-bridge'].hidden=!drill&&(won||!level().bridgeTurns);
  ui['retry-bridge'].textContent=drill?'Retry drill':'Practice bridge exit';
  ui['retry-bridge'].className=drill?'primary':'subtle';
  showPracticeOptions(ui['practice-section']);
  ui['result-ui'].hidden=false;
  const defaultAction=!ui['next-level'].hidden?ui['next-level']:drill?ui['retry-bridge']:ui.retry;
  defaultAction.focus();
  updateHud();
}

function collisionReview() {
  const panel=ui['result-ui'];
  return page==='drive'&&!panel.hidden&&panel.classList.contains('collision-review');
}

function placeMarker(marker,x,z,height) {
  markerPosition.set(x,height+roadHeight(level(),x,z),z).project(camera);
  const {x:screenX,y:screenY,z:depth}=markerPosition;
  const visible=depth>-1&&depth<1&&Math.abs(screenX)<.82&&Math.abs(screenY)<.78;
  marker.hidden=!visible;
  if(visible) {
    marker.style.left=(screenX*.5+.5)*100+'%';
    marker.style.top=(.5-screenY*.5)*100+'%';
  }
}

function updateBayMarker() {
  const marker=ui['bay-marker'];
  if(collisionReview()) {
    const {x,z}=drive.impact;
    placeMarker(ui['impact-marker'],x,z,.85);
  }
  if(page!=='drive'||finished||noClock()||mode==='hardcore'||(desktop&&active&&!level().gates?.[drive.gate]&&drive.hold>0)) {marker.hidden=true;return;}
  const gate=level().gates?.[drive.gate];
  const pullUp=!gate&&level().pullUp&&!drive.staged;
  const [x,z]=gate??(pullUp?level().pullUp:level().bay);
  marker.firstElementChild.textContent=gate?drive.gate+1:pullUp?'↑':'P';
  marker.lastElementChild.textContent=gate&&drive.gate===practiceSection?.finishGate?'DRILL FINISH':gate?(drive.gate===level().tollGate?'TOLL GATE':drive.gate===level().stop?.gate?level().stop.label.toUpperCase():'CONE GATE'):pullUp?'PULL UP HERE':'TARGET BAY';
  const compactMirrors=!ui.mirrors.hidden&&ui.render.clientHeight<560;
  placeMarker(marker,x,z,compactMirrors?.55:1.5);
}

function updateGuides() {
  guides.visible=page==='drive'&&(!desktop||guidance())&&cameraMode===3&&!collisionReview();
  if (!guides.visible) return;
  let x=drive.x,z=drive.z,a=drive.angle;
  const track=spec().width*.44, tail=spec().length*.43;
  for(let j=0;j<24;j++) {
    const curvature=-Math.tan(drive.steer)/spec().base;
    a+=curvature*.23; x-=Math.sin(a)*.23; z-=Math.cos(a)*.23;
    for(let s=0;s<2;s++) {
      const p=guideLines[s*3+Math.floor(j/8)].geometry.attributes.position;
      const side=track*(s===0?-1:1);
      const endX=x+Math.cos(a)*side-Math.sin(a)*tail;
      const endZ=z-Math.sin(a)*side-Math.cos(a)*tail;
      p.setXYZ(j%8,endX,.06+roadHeight(level(),endX,endZ),endZ);
      p.needsUpdate=true;
    }
  }
}

function applyCamera(dt) {
  let yaw=drive?.angle??Math.PI;
  const review=collisionReview();
  if(scenePage==='garage') {
    const fit=spec().length/4.8;
    const distance=desktop?Math.max(5.42,10.18/camera.aspect)*zoom*fit:Math.max(6.25,4.9/camera.aspect)*zoom*fit;
    cameraPosition.set(Math.sin(.66+orbit)*distance,(desktop?1.78:2.24)*zoom,Math.cos(.66+orbit)*distance);
    cameraTarget.set(0,spec().roof*.49,0);
  } else if(review) {
    const {x,z}=drive.impact;
    cameraTarget.set((x+drive.x)/2,.55+roadHeight(level(),x,z),(z+drive.z)/2);
    cameraPosition.set(-3.1,8.6,-5.6).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(cameraTarget);
  } else if(drive) {
    if(cameraMode===0) {
      const defaultAngle=(desktop&&active?0:-.27)+orbit;
      turnFraming=T.MathUtils.damp(turnFraming,active?(turnPreview?.amount??0):0,4,dt);
      const distance=((desktop?7.05:8.2)+1.65*turnFraming)*zoom;
      cameraPosition.set(Math.sin(defaultAngle)*distance,3.05+(zoom-1)*1.13+turnFraming,-Math.cos(defaultAngle)*distance);
      cameraTarget.set(0,.70,2.81+.5*turnFraming);
    } else if(cameraMode===1) {
      cameraPosition.set(-.347,spec().roof-(desktop?.202:.12),.01);
      cameraTarget.set(Math.sin(orbit)*5,.72,Math.cos(orbit)*7.0);
    } else if(cameraMode===2) {
      cameraPosition.set(0,14.0*zoom,-.035);
      cameraTarget.set(0,0,.001);
    } else {
      cameraPosition.set(0,.96,-spec().length/2-.13);
      cameraTarget.set(0,.10,-9.8);
    }
    cameraPosition.applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(new T.Vector3(drive.x,0,drive.z));
    cameraTarget.applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(new T.Vector3(drive.x,0,drive.z));
    if(cameraMode===0&&level().course) {
      cameraPosition.x=T.MathUtils.clamp(cameraPosition.x,-15.45,15.45);
      const limit=(level().halfDepth??lotHalfDepth)-.55;
      cameraPosition.z=T.MathUtils.clamp(cameraPosition.z,-limit,limit);
    }
    cameraPosition.y+=roadHeight(level(),cameraPosition.x,cameraPosition.z);
    cameraTarget.y+=roadHeight(level(),cameraTarget.x,cameraTarget.z);
  }
  if (!world) return;
  const blend=cameraSnap?1:1-Math.exp(-dt*(cameraMode===1||cameraMode===3 ? 13 : 6));
  camera.position.lerp(cameraPosition,blend);
  smoothedTarget.lerp(cameraTarget,blend); camera.lookAt(smoothedTarget);
  if(world.roof) world.roof.visible=!review&&(cameraMode===1||cameraMode===3||
    (desktop&&cameraMode===0&&!level().grade&&!level().bridges&&camera.position.y<3.36));
  if(impactPulse>0&&!review&&active){
    camera.position.y+=Math.sin(impactPulse*35)*impactPulse*.085;
    impactPulse=Math.max(0,impactPulse-dt*4);
  }
  cameraSnap=false;
}

const gearKeys={Digit1:'P',Digit2:'R',Digit3:'N',Digit4:'D'};
const bindings={KeyW:'throttle',ArrowUp:'throttle',KeyS:'reverse',ArrowDown:'reverse',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'brake'};
function refreshControls() {
  controls.clear();
  for(const action of keys.values()) controls.add(action);
  for(const action of padInputs) controls.add(action);
  controls.axis=padAxis;
  if(touch)for(const button of pedals)button.classList.toggle('pressed',controls.has(button.dataset.input));
}
function toggleActive() {
  if(page!=='drive'||loading) return;
  if(finished){ui.retry.click();return}
  if(desktop&&active){pauseRun();return}
  audio.enable(); setActive(!active);
}
function nextCamera() {
  if(page!=='drive'||loading||mode==='hardcore') return;
  autoView=null;
  const next=(cameraMode+1)%names.length;
  overheadReturn=next===2?{mode:cameraMode,orbit,zoom}:null;
  cameraMode=next; cameraSnap=true; orbit=0; zoom=1; updateHud();
}
function toggleOverhead() {
  if(page!=='drive'||loading||finished||mode==='hardcore') return;
  autoView=null;
  cameraSnap=true;
  if(cameraMode===2) {
    cameraMode=overheadReturn?.mode??0;
    orbit=overheadReturn?.orbit??0;
    zoom=overheadReturn?.zoom??1;
    overheadReturn=null;
  } else {
    overheadReturn={mode:cameraMode,orbit,zoom};
    cameraMode=2; orbit=0; zoom=1;
  }
  updateHud();
}
function setIndicator(next) {
  indicator=indicator===next ? 0 : next;
  ui['left-signal'].setAttribute('aria-pressed',String(indicator===-1));
  ui['right-signal'].setAttribute('aria-pressed',String(indicator===1));
}
function toggleLights() {
  if(page!=='drive'||loading) return;
  headlights=!headlights; ui.headlights.setAttribute('aria-pressed',String(headlights));
}
window.addEventListener('keydown',(event)=>{
  if (event.altKey||event.metaKey||event.ctrlKey||page!=='drive'||loading||event.target instanceof HTMLSelectElement) return;
  if(desktop&&!ui.paused.hidden){
    if(event.code==='Escape'&&!event.repeat) closePause();
    return;
  }
  const action=desktop&&event.code.startsWith('Shift')?'precision':bindings[event.code];
  if(action) {
    if(event.code==='Space'&&!active&&event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if(event.repeat&&!keys.has(event.code)) return;
    if(action==='precision'&&!active&&!finished){keys.set(event.code,action);return}
    if (!active && !finished && action!=='brake' && action!=='precision') { audio.enable(); setActive(true); }
    if(active) {keys.set(event.code,action);refreshControls();}
  }
  if(event.repeat) return;
  const gear=gearKeys[event.code];
  if(gear&&drive&&!finished) {
    drive.shift=gear;
    if(Math.abs(drive.speed)<.22) {drive.gear=gear;drive.shift=null;drive.speed=0;updateHud();}
  }
  if(event.code==='KeyC') nextCamera();
  if(event.code==='KeyG'&&desktop){
    ui.ghost.checked=!preferences.ghost;ui.ghost.oninput();
  }
  if(event.code==='KeyM')ui['mirror-switch'].click();
  if(event.code==='KeyV') toggleOverhead();
  if(event.code==='KeyL') toggleLights();
  if(event.code==='KeyQ') setIndicator(-1);
  if(event.code==='KeyE') setIndicator(1);
  if(event.code==='Escape'&&active) desktop?pauseRun():setActive(false);
  if(event.code==='KeyR'&&drive) restartDrive();
});
window.addEventListener('keyup',(event)=>{keys.delete(event.code);refreshControls();});
window.addEventListener('blur',()=>{focused=false;clearControl();});
window.addEventListener('focus',()=>{focused=true;});
document.addEventListener('visibilitychange',()=>{if(document.hidden) clearControl();});
const pointers=new Map();
let dragging=null, pinch=0;
ui.render.addEventListener('pointerdown',(event)=>{
  if (loading||page==='levels'||!ui.paused.hidden) return;
  pointers.set(event.pointerId,[event.clientX,event.clientY]);
  if(pointers.size===1) dragging={id:event.pointerId,x:event.clientX};
  else dragging=null;
  ui.render.setPointerCapture(event.pointerId);
});
ui.render.addEventListener('pointermove',(event)=>{
  if(!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId,[event.clientX,event.clientY]);
  if(pointers.size===2) {
    const [a,b]=pointers.values();
    const distance=Math.hypot(a[0]-b[0],a[1]-b[1]);
    if(pinch>1&&distance>1) zoom=T.MathUtils.clamp(zoom*pinch/distance,.68,1.49);
    pinch=distance;
    return;
  }
  if(dragging?.id!==event.pointerId) return;
  orbit+= (dragging.x-event.clientX)*.009;
  if(scenePage==='drive') orbit=T.MathUtils.clamp(orbit,-.80,.87);
  dragging.x=event.clientX;
});
for(const type of ['pointerup','pointercancel','lostpointercapture']) ui.render.addEventListener(type,(event)=>{
  pointers.delete(event.pointerId); pinch=0;
  const first=pointers.entries().next().value;
  dragging=first ? {id:first[0],x:first[1][0]} : null;
});
ui.render.addEventListener('wheel',(event)=>{
  event.preventDefault(); zoom=T.MathUtils.clamp(zoom+Math.sign(event.deltaY)*.09,.68,1.49);
},{passive:false});
ui.start.onclick=toggleActive;
function startCountdown(){
  restartLeft=1.5;
  audio.enable();setActive(true);updateHud();
}
function restartDrive(section=practiceSection) {
  if(loading||!drive||page!=='drive')return;
  if(mode==='valet'&&stage){stage=0;valetElapsed=0;openDrive({restart:true});return}
  resetDrive(section);
  startCountdown();
}
ui.restart.onclick=()=>restartDrive();
ui.retry.onclick=()=>restartDrive(null);
ui['practice-crash'].onclick=()=>{
  if(crashPractice) {resetDrive(crashPractice);toggleActive();}
};
ui['retry-bridge'].onclick=()=>{
  if(level().bridgeTurns)restartDrive(level().practice[0]);
};
for(const select of [ui['start-practice'],ui['practice-section']]) {
  select.onchange=()=>{
    const section=select.value===''?null:level().practice?.[Number(select.value)];
    if(!loading&&section) { resetDrive(section); toggleActive(); }
  };
}
ui['next-level'].onclick=()=>{
  if(mode!=='career'){
    if(mode==='valet'&&stage<2&&!drive.contact&&drive.hold>=parkingHold){
      valetElapsed+=missionTime()-countdown;stage++;openDrive();
    }else chooseMode('career');
    return;
  }
  if(levelIndex===levels.length-1) {selectPage('levels');return;}
  startLevel(levelIndex+1);
};
ui.camera.onclick=nextCamera;
ui['mirror-switch'].onclick=()=>{
  if(!loading&&drive){mirrorOverride=!(mirrorOverride??cameraMode===1);updateHud()}
};
ui.headlights.onclick=toggleLights;
ui['left-signal'].onclick=()=>setIndicator(-1);
ui['right-signal'].onclick=()=>setIndicator(1);
nav.forEach((item)=>item.onclick=()=>{
  if(!booted||item.dataset.page===page||!ui.paused.hidden||loading) return;
  if(item.dataset.page==='garage') openGarage();
  else if(item.dataset.page==='drive') openDrive({reset:scenePage!=='drive'});
  else {setActive(false); selectPage('levels');}
});
for(const button of showroomButtons) button.onclick=()=>{
  if(!loading&&scenePage==='garage') setShowroomView(button.dataset.showroom);
};
ui['car-picker'].onchange=()=>{
  const index=Number(ui['car-picker'].value);
  if(!loading&&cars[index]) {showroomIndex=index;openGarage(true);}
};
function browseGarage(direction) {
  if(loading) return;
  const i=fleet.indexOf(showroomIndex);
  showroomIndex=fleet[(i+direction+fleet.length)%fleet.length];
  openGarage(true);
}
ui['car-prev'].onclick=()=>browseGarage(-1);
ui['car-next'].onclick=()=>browseGarage(1);
ui.equip.onclick=()=>{
  if (loading) return;
  if (!data.owned.includes(showroomIndex)) {
    if(cars[showroomIndex].apex) return;
    const cost=cars[showroomIndex].cost;
    if (data.coins<cost) return;
    data.coins-=cost; data.owned.push(showroomIndex);
  }
  data.selected=showroomIndex; persist(); renderGarage();
};
function showAudio() {
  audio.muted=platformMuted||data.muted;
  ui.audio.disabled=platformMuted;
  ui.audio.setAttribute('aria-pressed',String(audio.muted));
  ui.audio.querySelector('use').setAttribute('href',audio.muted?'#i-mute':'#i-volume');
}
ui.audio.onclick=()=>{data.muted=!data.muted; showAudio(); audio.enable(); persist();};
ui.quality.onchange=()=>{
  if(!booted) return;
  data.quality=ui.quality.value; persist(); updateSize();
  fallback=false; slowFor=0; fastFor=0;
  if(!loading&&scenePage==='drive'&&page==='drive'&&drive) {
    const oldWorld=world;
    // Rebuild quality-dependent resources while keeping the current session state.
    const obstacles=oldWorld.obstacles;
    oldWorld.traffic.removeFromParent();
    disposeWorld(oldWorld);
    world=makeWorld(scene,level(),data.quality,concreteTexture);
    world.traffic=oldWorld.traffic;scene.add(world.traffic);world.obstacles=obstacles;
    if(rain) {rain.removeFromParent();rain.geometry.dispose();rain.material.dispose();rain=null;}
    if(level().type==='city') makeRain();
  }
};

function animate(now) {
  requestAnimationFrame(animate);
  const elapsed=lastFrame ? now-lastFrame : 16.7; lastFrame=now;
  const dt=Math.min(elapsed/1000,.08);
  if(!renderer||!vehicle||loading) return;
  if(desktop&&page==='levels'&&now-lastRender<100)return;
  if(desktop&&focused&&page==='drive')readPad();
  if(!document.hidden&&elapsed<120) {
    average=T.MathUtils.lerp(average,elapsed,.065);
    slowFor=average>23 ? slowFor+dt : Math.max(0,slowFor-dt);
    fastFor=average<18 ? fastFor+dt : 0;
    if(slowFor>2) fallback=true;
    if(fastFor>5) fallback=false;
  }
  const participating=active&&focused&&!document.hidden&&page==='drive';
  const hideCount=!active||restartLeft<=0;
  if(ui['restart-count'].hidden!==hideCount)ui['restart-count'].hidden=hideCount;
  if(participating&&restartLeft>0){
    ui['restart-count'].textContent=Math.ceil(restartLeft*2);
    restartLeft=Math.max(0,restartLeft-dt);
  }else if(participating) {
    accumulator+=dt;
    const step=1/120;
    while(accumulator>=step) {
      if(moving.length)updateTraffic((practiceSection?.time??missionTime())-countdown);
      let parked=driveStep(drive,spec(),controls,world,level(),step);
      if(mode==='perfect'&&!parkingCheck(drive,level()).centered){parked=false;drive.hold=0}
      const drillResult=practiceDrillResult(drive,practiceSection);
      const won=parked||drillResult==='clear';
      if(!noClock()) countdown-=step;
      accumulator-=step;
      if(recording)recordPose(recording,drive,level().time-countdown);
      if(drive.hit>0&&drive.impact){
        if(drive.contact!=='cone')dent(vehicle,drive);
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)impactPulse=Math.min(1,drive.hit/7);
      }
      if(drive.hit>.3) audio.update(drive,true,controls.has('throttle'),Math.min(...distances));
      if(won||(mode==='hardcore'&&drive.damage>0)||drillResult==='hit'||drive.contact||countdown<=0||drive.damage>=100) {finish(won,drillResult);break;}
    }
  }
  const frameInterval=1000/(fallback?30:60);
  renderBudget+=elapsed;
  if(renderBudget+.35<frameInterval) return;
  renderBudget=Math.max(0,(renderBudget+.35)%frameInterval-.35);
  const renderDt=Math.min(.09,lastRender?(now-lastRender)/1000:dt);
  lastRender=now;
  if(scenePage==='drive') {
    moveGhost();
    updateTollGate(world,drive.tollHold,renderDt);
    updateStopSignal(world,drive.stopHold);
    poseVehicle(vehicle,drive,{headlights,indicator,level:level(),cockpit:cameraMode===1&&!collisionReview()});
    projectionLights.visible=headlights && ui.quality.value!=='Low';
    if(now-previousHud>95) {
      if(desktop) {
        sectors=guidance()&&active?surround(drive,world.obstacles):Array(8).fill(Infinity);
        distances=sectors;
      } else distances=clearance(drive,world.obstacles,drive.gear==='R');
      updateHud();
      previousHud=now;
    }
    if(desktop)audio.environment(spec(),level(),indicator,participating);
    audio.update(drive,active&&participating,controls.has('throttle')||controls.has('reverse'),Math.min(...distances));
    updateGuides();
    if(rain) {
      const p=rain.geometry.attributes.position;
      const fall=renderDt*(level().weather==='Heavy rain'?22:15);
      for(let i=0;i<p.count;i+=2) {
        const y=(p.getY(i)-fall+14)%14;
        p.setY(i,y); p.setY(i+1,y+.43);
      }
      p.needsUpdate=true;
    }
  } else {
    guides.visible=false;
    if(showroomView==='rotate'&&!pointers.size) vehicle.root.rotation.y+=renderDt*.22;
    if(drive){if(desktop)audio.environment(spec(),level(),0,false);audio.update(drive,false,false,Infinity)}
  }
  applyCamera(renderDt);
  camera.updateMatrixWorld();
  updateBayMarker();
  renderer.render(scene,camera);
  renderMirrors(renderer,scene,vehicle,spec(),now,fallback||ui.quality.value==='Low');
}

async function boot() {
  try {
    renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.02;
    scene.userData.studioEnvironment=studioReflection(renderer).texture;
    ui.render.append(renderer.domElement);
    new ResizeObserver(updateSize).observe(ui.render);
    const sdk=await connectPlatform().catch((error)=>console.warn('Platform initialization',error));
    const device=sdk?.user?.systemInfo?.device?.type;
    if (device) {
      defaultQuality=device==='desktop'?'Medium':'Low';
      data.quality=defaultQuality;
    }
    if (sdk) {
      const mute=(settings)=>{platformMuted=Boolean(settings?.muteAudio);showAudio();};
      mute(sdk.game.settings);
      sdk.game.addSettingsChangeListener?.(mute);
    }
    loadSave(sdk);
    Object.assign(preferences,data.preferences);
    if(desktop){
      audio.settings=preferences;
      if(data.completed[29]&&!data.owned.includes(9)) data.owned.push(9);
      setupDesktop();
    }
    levelIndex=resumeLevel(data.lastLevel,data.completed); showroomIndex=data.selected;
    ui.quality.value=qualities.includes(data.quality)?data.quality:defaultQuality;
    booted=true; updateSize(); showAudio(); persist();
    openDrive(); requestAnimationFrame(animate);
  } catch(error) { failLoad(error,loadVersion); }
}
boot();

function updateTraffic(time){
  moving.forEach(({model,obstacle},i)=>{
    Object.assign(obstacle,crossingCar(i,time,level().serviceLane));
    placeOnRoad(model,level(),obstacle.x,obstacle.z,obstacle.angle);
  });
}

function updateDesktopHud(check,state){
  const near=guidance()&&check.near&&!check.pullUp&&!noClock();
  ui.alignment.hidden=!near;
  if(near){
    drawParkingDiagram(ui['live-diagram'],drive,level(),check,baySize);
    const lateral=check.lateral*(level().course&&!level().pullUp?-1:1);
    const depth=check.longitudinal*(level().course&&!level().pullUp?-1:1);
    const cm=n=>Math.round(Math.abs(n)*100)+' cm';
    ui.correction.textContent=check.alignment>Math.PI/24?'Straighten '+Math.round(check.alignment*180/Math.PI)+'°':
      !check.aligned?'Face the other way':Math.abs(lateral)>.16?cm(lateral)+(lateral>0?' right':' left'):
      Math.abs(depth)>.45?cm(depth)+(depth>0?' back':' forward'):'Centered';
    if(!check.stopped&&check.inside) ui['bay-check'].textContent='Brake to park';
  }
  // The objective applies even with the optional sensor diagram turned off.
  if(mode==='perfect'&&check.near&&!check.pullUp&&!check.centered) {
    ui['bay-check'].textContent='Center the car before stopping';
    ui['bay-distance'].textContent=near?ui.correction.textContent:'Within 16 cm sideways · 45 cm lengthwise · 7.5°';
    ui['parking-hold'].hidden=true;
  }
  if(drive.gear==='R'&&state==='route'&&!noClock()) ui['bay-check'].textContent='Reversing · Space to brake';
  if(noClock()){
    ui['bay-check'].textContent=mode==='trial'?'Test drive · Esc to return':'Explore at your own pace';
    ui['bay-distance'].textContent=spec().name;
  } else if(mode==='traffic') {
    if(!check.near) ui['bay-check'].textContent='Yield to crossing traffic';
  } else if(mode==='hardcore') {
    if(!check.toll&&!check.stop)ui['bay-check'].textContent='Cockpit only · Keep the car undamaged';
    ui['bay-distance'].textContent=parkingManeuvers[level().maneuver].label;
  } else if(state==='route'&&drive.gear!=='R'&&level()===levels[0]&&drive.travel<2) {
    ui['bay-check'].textContent='Hold W to move · Space to brake';
  }
  ui.directional.hidden=!guidance();
  const closest=Math.min(...sectors);
  ui.nearest.textContent=closest===Infinity?'Clear':closest.toFixed(1)+' m';
  Array.from(ui.radar.querySelectorAll('i')).forEach((node,i)=>{
    node.style.background=sectors[i]<.52?'#ff776e':sectors[i]<1.35?'#ffc664':sectors[i]<3?'#5fe9db':'#385261';
  });
  ui.steering.textContent=(controls.has('precision')?'PRECISION   ·   ':'')+
    (Math.abs(drive.steer)<.015?'Straight':Math.round(Math.abs(drive.steer)*180/Math.PI)+'° '+(drive.steer>0?'left':'right'));
}
function restoreView(){
  if(!autoView)return;
  ({cameraMode,orbit,zoom}=autoView);autoView=null;cameraSnap=true;
}
function gearChanged(){
  audio.shift?.();
  if(!desktop||mode==='hardcore'||!preferences.autoReverse)return;
  if(drive.gear==='R'&&cameraMode!==3){
    autoView={cameraMode,orbit,zoom};cameraMode=3;orbit=0;zoom=1;cameraSnap=true;
  }else if(drive.gear!=='R')restoreView();
}
function pauseRun(settings=false){
  if(loading||page!=='drive'||finished)return;
  settingsOnly=settings;
  setActive(false);
  ui.paused.hidden=false;
  ui['pause-title'].textContent=settings?'Settings':'Paused';
  ui['pause-name'].textContent=modes[mode][0]+' · '+level().name;
  ui.resume.textContent=settings?'Done':'Resume';
  ui['reset-run'].hidden=settings;
  ui['exit-run'].hidden=settings;
  ui['exit-run'].textContent=mode==='trial'?'Return to garage':'End run';
  ui.resume.focus();
}
function closePause(){
  ui.paused.hidden=true;
  if(!settingsOnly){audio.enable();setActive(true)}
  else ui.start.focus();
}
function chooseMode(next){
  stage=0;valetElapsed=0;day=dayKey();mode=next;
  openDrive();
}
function setupDesktop(){
  ui.mode.onchange=()=>{if(!loading)chooseMode(ui.mode.value);ui.mode.blur()};
  ui['test-drive'].onclick=()=>{if(!loading)chooseMode('trial')};
  ui.plate.oninput=()=>{
    ui.plate.value=ui.plate.value.toUpperCase().replace(/[^A-Z0-9 -]/g,'');
    const kit=data.kits[showroomIndex]??={};
    kit.plate=ui.plate.value;
    customize(vehicle,kit);persist();
  };
  ui.resume.onclick=closePause;
  ui['settings-button'].onclick=()=>pauseRun(true);
  ui['exit-run'].onclick=()=>{ui.paused.hidden=true;if(mode==='trial')openGarage(true);else chooseMode('career')};
  ui['reset-run'].onclick=()=>restartDrive();
  for(const key of Object.keys(preferences)){
    const node=ui[key];
    const prop=node.type==='checkbox'?'checked':'valueAsNumber';
    node[prop]=preferences[key];
    node.oninput=()=>{
      preferences[key]=node[prop];data.preferences=preferences;persist();
      if(!preferences.autoReverse)restoreView();
      document.querySelector('.sensor').hidden=!guidance();
    };
  }
  ui.quality.addEventListener('change',()=>ui.quality.blur());
  window.addEventListener('blur',()=>{if(active)pauseRun()});
}
function readPad(){
  let pad;
  try {pad=navigator.getGamepads?.().find(p=>p?.mapping==='standard')}
  catch { /* Some embedded pages restrict controller access. */ }
  if(!pad&&!previousButtons.length)return;
  const result=pollController(pad,previousButtons,[
    ()=>{if(!ui.paused.hidden)closePause();else if(finished)ui.retry.click();else if(!active)toggleActive()},
    nextCamera,()=>{if(!ui.paused.hidden)closePause();else toggleActive()},toggleOverhead,
  ]);
  previousButtons=pad?result.next:[];
  padInputs=result.inputs;padAxis=result.axis;
  refreshControls();
}
function finishChallenge(won){
  const elapsed=missionTime()-countdown;
  const total=valetElapsed+elapsed;
  const more=mode==='valet'&&stage<2;
  const score=won&&!more?recordChallenge(data,mode,['daily','valet','traffic'].includes(mode)?0:levelIndex,day,total):null;
  if(score)persist();
  ui['result-title'].textContent=won?(more?'Customer served':'Challenge complete'):drive.contact?'Contact made':countdown<=0?'Time expired':'Challenge failed';
  ui['result-detail'].textContent=won?modes[mode][0]+' · '+total.toFixed(1)+' s'+(score?.best?' · Personal best':'')+
    (score?.firstDaily?' · +100 coins':''):mode==='hardcore'?'Keep the car undamaged.':drive.contact?'Avoid cars and cones.':'Try the route again.';
  if(won){showParkingAccuracy();audio.effect(620,.45,.08)}
  ui['next-level'].hidden=false;
  ui['next-level'].firstChild.textContent=won&&more?'Next customer ':'Career ';
  ui.retry.textContent=mode==='valet'?'Restart shift':'Retry';
  ui.retry.className=won?'subtle':'primary';
  for(const id of ['practice-section','practice-crash','retry-bridge'])ui[id].hidden=true;
  ui['result-ui'].hidden=false;
  (won?ui['next-level']:ui.retry).focus();
  updateHud();
}
