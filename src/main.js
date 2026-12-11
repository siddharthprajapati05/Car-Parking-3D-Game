import * as T from 'three';
import { cars, carIds, paintColors, glowColors, restoreGarage } from './cars.js';
import { baySize, levels, lotHalfDepth, roadHeight, tollWait, furthestUnlockedLevel, resumeLevel } from './levels.js';
import { parkingManeuvers } from './level-designs.js';
import { createDrive, driveStep, clearance, parkingCheck, parkingHold, practiceDrillResult } from './driving.js';
import { makeWorld, makeStudio, studioReflection, disposeWorld, loadConcreteTexture, updateStopSignal, updateTollGate } from './world.js';
import { makeVehicle, makeTraffic, customize, poseVehicle, placeOnRoad, removeVehicle } from './vehicles.js';
import { DriveAudio } from './audio.js';
import { connectPlatform, gameplay } from './platform.js';
import { upcomingTurn, practiceNearImpact, improveRecords } from './drive-assist.js';
import { drawParkingDiagram } from './parking-diagram.js';
import './style.css';

const ui=Object.fromEntries([...document.querySelectorAll('[id]')].map((node)=>[node.id,node]));
const gearLabels=[...document.querySelectorAll('[data-gear]')];
const nav=[...document.querySelectorAll('[data-page]')];
const sensorBars=[...ui.sensor.children];
const controls=new Set();
const keys=new Map();
const audio=new DriveAudio();
const names=['Chase cam','Cockpit','Top-down','Reverse cam'];
const qualities=['Low','Medium','High'];
let defaultQuality=matchMedia('(pointer:coarse)').matches?'Low':'Medium';
const storageKey='parking-panic.simulator.v1';
let data={coins:240,owned:[0],selected:0,completed:{},medals:{},records:{},kits:{},quality:defaultQuality,muted:false,lastLevel:0};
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
const level=()=>levels[levelIndex];
const spec=()=>cars[vehicle?.index??data.selected];
const formatTime=(seconds)=>`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
const goalTime=()=>Math.floor(level().time*.65);
function showLoading(show,message) {
  loading=show; ui.loading.hidden=!show;
  ui.loading.classList.toggle('error',Boolean(message));
  ui.loading.querySelector('p').textContent=message||'Preparing the simulator';
}
function selectPage(name) {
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
  controls.clear(); keys.clear();
}
function setActive(value) {
  active=Boolean(value);
  if(!active) clearControl();
  gameplay(active);
  const label=active?'Pause session':finished?'Retry':'Start driving';
  ui.start.firstElementChild.textContent=label;
  ui.start.title=label;
  ui.start.setAttribute('aria-label',label);
  ui.viewport.classList.toggle('driving',active);
}

function showPracticeOptions(select) {
  const sections=level().practice??[];
  select.replaceChildren(new Option('Practice a section',''),...sections.map((section,i)=>new Option(section.label??`Start near gate ${section.gate+1}`,String(i))));
  select.hidden=sections.length===0;
}

function resetDrive(section) {
  practiceSection=section??null;
  crashPractice=null; turnPreview=null; turnFraming=0;
  drive=createDrive(spec(),level()); countdown=section?.time??level().time; finished=false; setIndicator(0);
  if(section) {
    Object.assign(drive,{x:section.x,z:section.z,angle:section.angle,gate:section.gate});
    if(section.gate>level().tollGate) drive.tollHold=tollWait;
    if(level().stop&&section.gate>level().stop.gate) drive.stopHold=level().stop.seconds;
  }
  headlights=['garage','night'].includes(level().type);
  ui.headlights.setAttribute('aria-pressed',String(headlights));
  ui['scene-tag'].textContent=`LEVEL ${String(levelIndex+1).padStart(2,'0')} · ${practiceSection?(practiceSection.finishGate===undefined?'PRACTICE':'BRIDGE DRILL'):parkingManeuvers[level().maneuver].label.toUpperCase()}`;
  ui.location.textContent=level().name; ui['location-detail'].textContent=level().landmark;
  ui.reward.textContent=practiceSection?'Practice':'+'+level().reward;
  ui['run-goals'].textContent=practiceSection?(practiceSection.finishGate===undefined?'Practice runs award no coins or goals.':'Clear the bridge exit without hitting a rail or cone.'):`Goals · Clean run · Centered finish · Under ${formatTime(goalTime())}`;
  showPracticeOptions(ui['start-practice']);
  ui['result-ui'].hidden=true; distances=[Infinity,Infinity,Infinity];
  accumulator=0; cameraSnap=true; setActive(false); updateHud();
}
function detachScene() {
  removeVehicle(vehicle); vehicle=null;
  if (world) {
    world.traffic?.removeFromParent();
    disposeWorld(world); world=null;
  }
  if(rain) {rain.removeFromParent();rain.geometry.dispose();rain.material.dispose();rain=null;}
  projectionLights?.removeFromParent(); projectionLights=null;
}
function makeRain() {
  const points=new Float32Array(420*6);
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

async function openDrive({reset=true}={}) {
  const version=++loadVersion;
  selectPage('drive'); setActive(false);
  if (scenePage==='drive' && world && vehicle && !reset && !loading) {
    if(drive.contact) resetDrive();
    return;
  }
  showLoading(true);
  try {
    const chosen=data.selected;
    const [car,texture]=await Promise.all([makeVehicle(chosen,{occupied:true}),loadConcreteTexture()]);
    if (version!==loadVersion) {removeVehicle(car);return;}
    detachScene(); vehicle=car;
    const settings=ui.quality.value;
    concreteTexture=texture;
    world=makeWorld(scene,level(),settings,concreteTexture);
    world.traffic=new T.Group(); scene.add(world.traffic);
    const parkedWorld=world;
    await Promise.all(parkedWorld.parked.map(async ([x,z,angle,index])=>{
      const model=await makeTraffic(settings==='Low'?0:index);
      if(version!==loadVersion || world!==parkedWorld) return;
      placeOnRoad(model,level(),x,z,angle);
      if(settings==='Low') model.scale.set(cars[index].width/cars[0].width,1,cars[index].length/cars[0].length);
      parkedWorld.traffic.add(model);
      parkedWorld.obstacles.push({x,z,angle,w:cars[index].width,d:cars[index].length,footprint:cars[index].footprint,vehicle:true});
    }));
    if(version!==loadVersion) return;
    if (level().type==='city' && settings!=='Low') makeRain();
    scene.add(vehicle.root);
    customize(vehicle,data.kits[chosen]);
    projectionLights=lamps();
    scenePage='drive'; cameraMode=0; orbit=0; zoom=1; overheadReturn=null;
    resetDrive(); applyCamera(1); poseVehicle(vehicle,drive,{headlights,indicator,level:level()});
    showLoading(false);
  } catch (error) { failLoad(error,version); }
}
function failLoad(error,version) {
  console.error(error);
  if(version===loadVersion) showLoading(true,'The simulator could not load. Reload the page to retry.');
}

const showroomAngles={front:-.12,rear:Math.PI+.14,rotate:-.22};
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
  levelIndex=index;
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
    const fleet=document.createElement('optgroup'), sport=document.createElement('optgroup');
    fleet.label='Off-road collection'; sport.label='Performance collection';
    carIds.forEach((index)=>{
      const entry=cars[index];
      const option=document.createElement('option');
      option.value=String(index);option.textContent=entry.name;
      (entry.style?sport:fleet).append(option);
    });
    ui['car-picker'].append(fleet,sport);
  }
  ui['car-picker'].value=String(showroomIndex);
  ui.equip.textContent=data.selected===showroomIndex?'Equipped':owned?'Equip vehicle':`Unlock · ${car.cost} coins`;
  ui.equip.disabled=data.selected===showroomIndex || (!owned && data.coins<car.cost);
  const kit=data.kits[showroomIndex]??{};
  const defaults={
    paint:paintColors.indexOf(car.color),wheels:car.defaultWheels??0,tint:car.defaultTint??0,glow:0,
  };
  const colorStyle=(color)=>'#'+color.toString(16).padStart(6,'0');
  const options=[
    ['Body paint','paint',paintColors.map(colorStyle),['Crimson','Pearl','Graphite','Cobalt','Sage','Bronze','Sapphire','Titanium','Racing Green','Desert Sand','Canyon Red','Steel Blue','Copper','Glacier','Storm Gray','Metallic Black','Atlantic Blue','Midnight Plum']],
    ['Alloy wheels','wheels',['Silver','Dark','Gold']],
    ['Window tint','tint',['Clear','Smoke','Limo']],
    ['Underglow','glow',['Off',...glowColors.slice(1).map(colorStyle)],['Off','Ice','Violet','Mint','Red']],
  ];
  ui.swatches.replaceChildren(...options.map(([label,name,values,labels])=>{
    const group=document.createElement('div'); group.className='swatch-row';
    const title=document.createElement('span'); title.textContent=label;
    const row=document.createElement('div');
    values.forEach((value,i)=>{
      const button=document.createElement('button'); button.className='swatch';
      const text=labels?.[i]??value;
      button.title=text; button.setAttribute('aria-label',label+' '+text);
      if(value.startsWith('#')) button.style.background=value;
      else button.textContent=value;
      button.setAttribute('aria-pressed',String((kit[name]??defaults[name])===i));
      button.onclick=()=>{
        if(loading || vehicle.index!==showroomIndex) return;
        const updated={...kit,[name]:i};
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
  ui.timer.textContent=pad(Math.floor(seconds/60))+':'+pad(seconds%60);
  ui.speed.textContent=pad(speed);
  ui.gauge.style.setProperty('--speed',Math.min(speed/45,1)*275+'deg');
  ui.damage.textContent=Math.round(drive.damage)+'%';
  ui['damage-bar'].value=drive.damage;
  if (gearInHud!==drive.gear) {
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
    if(exitTurn) ui['bay-check'].textContent=`Brake · ${exitTurn.side<0?'Left':'Right'} turn at bridge exit`;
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
  crashPractice=collision&&!drill?practiceNearImpact(level(),drive):null;
  ui['practice-crash'].hidden=!crashPractice;
  if(collision) ui['impact-marker'].lastElementChild.textContent=drive.impact.label;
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
    const points=level().reward+Math.floor(countdown*.22)+Math.round((100-drive.damage)*.28);
    const clean=drive.damage===0;
    const accuracy=showParkingAccuracy();
    const {centered}=accuracy;
    const targetTime=goalTime();
    const onTime=level().time-countdown<=targetTime;
    const goals=Number(clean)+Number(centered)+Number(onTime);
    data.coins+=points;
    data.completed??={};
    data.completed[levelIndex]=Math.max(points,data.completed[levelIndex]??0);
    data.medals??={};
    data.medals[levelIndex]=Math.max(goals,data.medals[levelIndex]??0);
    data.records??={};
    data.records[levelIndex]=improveRecords(data.records[levelIndex],level().time-countdown,clean,accuracy);
    persist();
    const nextGoal=!clean?'Finish a clean run':!centered?'Center the car in the bay':!onTime?`Finish in under ${formatTime(targetTime)}`:null;
    ui['next-goal'].hidden=!nextGoal;
    if(nextGoal) ui['next-goal'].textContent=`Next goal · ${nextGoal}`;
    ui['result-detail'].textContent=`+${points} coins · ${goals}/3 goals · ${clean?'Clean run earned':'Clean run missed'} · ${centered?'Centered finish earned':'Centered finish missed'} · ${onTime?'Time goal earned':`Time goal missed (${formatTime(targetTime)})`}`;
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
  if(page!=='drive'||finished) {marker.hidden=true;return;}
  const gate=level().gates?.[drive.gate];
  const pullUp=!gate&&level().pullUp&&!drive.staged;
  const [x,z]=gate??(pullUp?level().pullUp:level().bay);
  marker.firstElementChild.textContent=gate?drive.gate+1:pullUp?'↑':'P';
  marker.lastElementChild.textContent=gate&&drive.gate===practiceSection?.finishGate?'DRILL FINISH':gate?(drive.gate===level().tollGate?'TOLL GATE':drive.gate===level().stop?.gate?level().stop.label.toUpperCase():'CONE GATE'):pullUp?'PULL UP HERE':'TARGET BAY';
  placeMarker(marker,x,z,1.5);
}

function updateGuides() {
  guides.visible=page==='drive'&&cameraMode===3&&!collisionReview();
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
    cameraPosition.set(Math.sin(.66+orbit)*7.3*zoom,2.24*zoom,Math.cos(.66+orbit)*7.3*zoom);
    cameraTarget.set(0,.81,0);
  } else if(review) {
    const {x,z}=drive.impact;
    cameraTarget.set((x+drive.x)/2,.55+roadHeight(level(),x,z),(z+drive.z)/2);
    cameraPosition.set(-3.1,8.6,-5.6).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(cameraTarget);
  } else if(drive) {
    if(cameraMode===0) {
      const defaultAngle=-.27+orbit;
      turnFraming=T.MathUtils.damp(turnFraming,active?(turnPreview?.amount??0):0,4,dt);
      const distance=(8.2+1.65*turnFraming)*zoom;
      cameraPosition.set(Math.sin(defaultAngle)*distance,3.05+(zoom-1)*1.13+turnFraming,-Math.cos(defaultAngle)*distance);
      cameraTarget.set(0,.70,2.81+.5*turnFraming);
    } else if(cameraMode===1) {
      cameraPosition.set(-.347,spec().roof-.12,.01);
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
  if(world.roof) world.roof.visible=!review&&(cameraMode===1||cameraMode===3);
  cameraSnap=false;
}

const gearKeys={Digit1:'P',Digit2:'R',Digit3:'N',Digit4:'D'};
const bindings={KeyW:'throttle',ArrowUp:'throttle',KeyS:'reverse',ArrowDown:'reverse',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'brake'};
function refreshControls() {
  controls.clear();
  for(const action of keys.values()) controls.add(action);
}
function toggleActive() {
  if(page!=='drive'||loading) return;
  if(finished) resetDrive();
  audio.enable(); setActive(!active);
}
function nextCamera() {
  if(page!=='drive'||loading) return;
  const next=(cameraMode+1)%names.length;
  overheadReturn=next===2?{mode:cameraMode,orbit,zoom}:null;
  cameraMode=next; orbit=0; zoom=1; updateHud();
}
function toggleOverhead() {
  if(page!=='drive'||loading||finished) return;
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
  const action=bindings[event.code];
  if(action) {
    if(event.code==='Space'&&!active&&event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if(event.repeat&&!keys.has(event.code)) return;
    if (!active && !finished && action!=='brake') { audio.enable(); setActive(true); }
    if(active) {keys.set(event.code,action);refreshControls();}
  }
  if(event.repeat) return;
  const gear=gearKeys[event.code];
  if(gear&&drive&&!finished) {
    drive.shift=gear;
    if(Math.abs(drive.speed)<.22) {drive.gear=gear;drive.shift=null;drive.speed=0;updateHud();}
  }
  if(event.code==='KeyC') nextCamera();
  if(event.code==='KeyV') toggleOverhead();
  if(event.code==='KeyL') toggleLights();
  if(event.code==='KeyQ') setIndicator(-1);
  if(event.code==='KeyE') setIndicator(1);
  if(event.code==='Escape'&&active) setActive(false);
  if(event.code==='KeyR'&&drive) restartDrive();
});
window.addEventListener('keyup',(event)=>{keys.delete(event.code);refreshControls();});
window.addEventListener('blur',()=>{focused=false;clearControl();});
window.addEventListener('focus',()=>{focused=true;});
document.addEventListener('visibilitychange',()=>{if(document.hidden) clearControl();});
const pointers=new Map();
let dragging=null, pinch=0;
ui.render.addEventListener('pointerdown',(event)=>{
  if (loading||page==='levels') return;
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
function restartDrive() {
  if(loading||!drive) return;
  if(practiceSection?.finishGate!==undefined) {resetDrive(practiceSection);toggleActive();}
  else resetDrive();
}
ui.restart.onclick=restartDrive;
ui.retry.onclick=()=>{resetDrive();toggleActive();};
ui['practice-crash'].onclick=()=>{
  if(crashPractice) {resetDrive(crashPractice);toggleActive();}
};
ui['retry-bridge'].onclick=()=>{
  if(level().bridgeTurns) {resetDrive(level().practice[0]);toggleActive();}
};
for(const select of [ui['start-practice'],ui['practice-section']]) {
  select.onchange=()=>{
    const section=select.value===''?null:level().practice?.[Number(select.value)];
    if(!loading&&section) { resetDrive(section); toggleActive(); }
  };
}
ui['next-level'].onclick=()=>{
  if(levelIndex===levels.length-1) {selectPage('levels');return;}
  startLevel(levelIndex+1);
};
ui.camera.onclick=nextCamera;
ui.headlights.onclick=toggleLights;
ui['left-signal'].onclick=()=>setIndicator(-1);
ui['right-signal'].onclick=()=>setIndicator(1);
nav.forEach((item)=>item.onclick=()=>{
  if(!booted||item.dataset.page===page) return;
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
  const i=carIds.indexOf(showroomIndex);
  showroomIndex=carIds[(i+direction+carIds.length)%carIds.length];
  openGarage(true);
}
ui['car-prev'].onclick=()=>browseGarage(-1);
ui['car-next'].onclick=()=>browseGarage(1);
ui.equip.onclick=()=>{
  if (loading) return;
  if (!data.owned.includes(showroomIndex)) {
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
    if(rain&&data.quality==='Low') {rain.removeFromParent();rain.geometry.dispose();rain.material.dispose();rain=null;}
    if(!rain&&data.quality!=='Low'&&level().type==='city') makeRain();
  }
};

function animate(now) {
  requestAnimationFrame(animate);
  const elapsed=lastFrame ? now-lastFrame : 16.7; lastFrame=now;
  const dt=Math.min(elapsed/1000,.08);
  if(!renderer||!vehicle||loading) return;
  if(!document.hidden&&elapsed<120) {
    average=T.MathUtils.lerp(average,elapsed,.065);
    slowFor=average>23 ? slowFor+dt : Math.max(0,slowFor-dt);
    fastFor=average<18 ? fastFor+dt : 0;
    if(slowFor>2) fallback=true;
    if(fastFor>5) fallback=false;
  }
  const participating=active&&focused&&!document.hidden&&page==='drive';
  if(participating) {
    accumulator+=dt;
    const step=1/120;
    while(accumulator>=step) {
      const parked=driveStep(drive,spec(),controls,world,level(),step);
      const drillResult=practiceDrillResult(drive,practiceSection);
      const won=parked||drillResult==='clear';
      countdown-=step; accumulator-=step;
      if(drive.hit>.3) audio.update(drive,true,controls.has('throttle'),Math.min(...distances));
      if(won||drillResult==='hit'||drive.contact||countdown<=0||drive.damage>=100) {finish(won,drillResult);break;}
    }
  }
  const frameInterval=1000/(fallback?30:60);
  renderBudget+=elapsed;
  if(renderBudget+.35<frameInterval) return;
  renderBudget=Math.max(0,(renderBudget+.35)%frameInterval-.35);
  const renderDt=Math.min(.09,lastRender?(now-lastRender)/1000:dt);
  lastRender=now;
  if(scenePage==='drive') {
    updateTollGate(world,drive.tollHold,renderDt);
    updateStopSignal(world,drive.stopHold);
    poseVehicle(vehicle,drive,{headlights,indicator,level:level(),cockpit:cameraMode===1&&!collisionReview()});
    projectionLights.visible=headlights && ui.quality.value!=='Low';
    if(now-previousHud>95) {
      distances=clearance(drive,world.obstacles,drive.gear==='R'); updateHud();
      previousHud=now;
    }
    audio.update(drive,active&&participating,controls.has('throttle')||controls.has('reverse'),Math.min(...distances));
    updateGuides();
    if(rain) {
      const p=rain.geometry.attributes.position;
      for(let i=0;i<p.count;i+=2) {
        const y=(p.getY(i)-renderDt*15+14)%14;
        p.setY(i,y); p.setY(i+1,y+.43);
      }
      p.needsUpdate=true;
    }
  } else {
    guides.visible=false;
    if(showroomView==='rotate'&&!pointers.size) vehicle.root.rotation.y+=renderDt*.22;
    if(drive) audio.update(drive,false,false,Infinity);
  }
  applyCamera(renderDt);
  camera.updateMatrixWorld();
  updateBayMarker();
  renderer.render(scene,camera);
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
    loadSave(sdk); levelIndex=resumeLevel(data.lastLevel,data.completed); showroomIndex=data.selected;
    ui.quality.value=qualities.includes(data.quality)?data.quality:defaultQuality;
    booted=true; updateSize(); showAudio(); persist();
    openDrive(); requestAnimationFrame(animate);
  } catch(error) { failLoad(error,loadVersion); }
}
boot();
