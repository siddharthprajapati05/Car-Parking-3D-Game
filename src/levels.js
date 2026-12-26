import { trafficCarIds } from './cars.js';
import { buildCourse } from './course-path.js';
import { levelDesigns } from './level-designs.js';

export const baySize = { width: 2.98, length: 6.04 };
export const lotHalfDepth=22;

export const levels = [
  { name:'Metro Garage', place:'Downtown training garage', type:'garage', reward:120, start:[0,10,0], bay:[0,-2,Math.PI], bayWidth:3.6, sky:0x71879a, sun:0xbddcff },
  { name:'Market Plaza', place:'Shopping district • Sunset', type:'mall', reward:145, sky:0xd89a78, sun:0xffc59c },
  { name:'Harbor Avenue', place:'City streets • Rain', type:'city', reward:170, sky:0x526877, sun:0xa1b8d5, wet:true },
  {
    name:'Terminal West', place:'Airport parking • Daytime', type:'airport', reward:200,
    grade:[[-22,1.4],[-12,1.4],[-3,.45],[6,.45],[13,0]], sky:0x93b8d3, sun:0xffefdc,
  },
  {
    name:'Midnight Deck', place:'Underground • Night', type:'night', reward:230,
    grade:[[-22,-1.65],[-13,-1.65],[-6,-.65],[2,-.65],[9,0]], sky:0x243443, sun:0xa6c8ff, wet:true,
  },
];

const districts = [
  { type:'garage', place:'Downtown garage', sky:0x71879a, sun:0xbddcff },
  { type:'mall', place:'Shopping district', sky:0xd89a78, sun:0xffc59c },
  { type:'city', place:'City streets in rain', sky:0x526877, sun:0xa1b8d5, wet:true },
  { type:'airport', place:'Airport parking', sky:0x93b8d3, sun:0xffefdc },
  { type:'night', place:'Underground at night', sky:0x243443, sun:0xa6c8ff, wet:true },
];

const introductoryRoutes = [
  [[-10,15],[-10,-10]],
  [[-10,15],[-10,-7],[9,-7]],
  [[10,15],[10,-10],[-10,-10],[-10,2]],
  [[-10,15],[-10,-13],[10,-13],[10,15]],
  [[-10,5],[-10,-14],[10,-14],[10,14],[-7,14]],
];

const advancedLayouts = [
  [[-11,14],[-11,-16],[0,-16],[0,16],[11,16],[11,-15]],
  [[-11,13],[-11,-16],[1,-15],[0,16],[11,15],[11,-14]],
  [[-11,13],[-11,-16],[-1,-16],[0,16],[11,16],[10,-14]],
  [[-11,15],[-11,-16],[1,-16],[0,15],[11,16],[11,-14]],
  [[-11,6],[-11,-16],[11,-16],[11,16],[-3,16],[-3,-8]],
  [[-11,14],[-11,-15],[11,-15],[11,16],[0,16],[0,-10]],
];

// Trim the approach and parking ends independently to vary route length without losing turns.
const advancedRoutes = [
  [0,1,1,12,9],[2,-1,1,9,7],[4,-1,1,5,8],[1,1,-1,8,6],[3,1,1,7,3],[5,-1,1,11,7],
  [1,-1,-1,7,6],[4,1,-1,5,6],[2,1,1,7,4],[0,-1,-1,5,6],[3,-1,-1,7,4],[1,1,1,8,0],
  [4,-1,-1,5,3],[0,-1,1,5,2],[5,1,-1,3,5],[2,-1,-1,4,2],[3,1,-1,3,2],[5,-1,-1,3,0],
  [1,1,1,2,2],[1,-1,1,2,1],[2,1,-1,2,0],[5,1,1,1,2],[3,-1,1,1,0],[5,-1,1,0,0],
].map(([layout,flipX,flipZ,leadTrim,finishTrim])=>{
  const points=advancedLayouts[layout].map(([x,z])=>[x*flipX,z*flipZ]);
  const trim=(endpoint,neighbor,distance)=>{
    const [x,z]=points[endpoint], [nextX,nextZ]=points[neighbor];
    const ratio=distance/Math.hypot(nextX-x,nextZ-z);
    points[endpoint]=[x+(nextX-x)*ratio,z+(nextZ-z)*ratio];
  };
  trim(0,1,leadTrim);
  trim(points.length-1,points.length-2,finishTrim);
  return points;
});

const routes=[...introductoryRoutes,...advancedRoutes];

const names = [
  'Civic Center','Rooftop Garage','Canal Crossing','Arrivals Loop','Sublevel One',
  'Pillar Lane','Retail Annex','Rainwater Row','South Concourse','Service Basement',
  'North Structure','Plaza Service Lane','Floodlit Waterfront','Terminal Overpass','Lower Switchback',
  'Concrete Chicane','Loading Court','Dockside Chute','Runway Service Road','Basement Descent',
  'Metro Precision','Plaza Gauntlet','Storm Channel','Terminal Final','Midnight Mastery',
];

for(const [index,name] of names.entries()) {
  const district=districts[index%districts.length];
  const tier=Math.floor(index/districts.length);
  const underground=district.type==='garage'||district.type==='night';
  const height=underground?-(.70+tier*.32):(.66+tier*.32);
  const grade=district.type==='airport'||district.type==='night'||tier>=2
    ? [[-22,height],[-13,height],[-6,height*.43],[1,height*.43],[10,0]]
    : undefined;
  levels.push({...district,name,reward:245+index*13,grade});
}

const introductoryCourses = [
  { width:5.6, difficulty:0, radius:8, bayWidth:3.6, coneSpacing:3.2 },
  { width:5.2, difficulty:0, radius:9, bayWidth:3.4, coneSpacing:2.7 },
  { width:4.8, difficulty:.28, radius:8, bayWidth:3.2, coneSpacing:2.1 },
];

const harderLevels=new Set([17,18,19,20,21,24,25]);
Object.assign(levels[6],{type:'roof',place:'Open-air rooftop parking',sky:0xd99579,sun:0xffcfaf,
  grade:[[-22,2],[-9,2],[0,1.7],[11,0],[22,0]]});

const tollLevels=new Set([2,3,5,7,...harderLevels]);
export const tollWait=3;
export const tollArmOffset=3.1;

function fitCourse(points,radius,opening,difficulty,target) {
  let low=.55,high=3;
  let best;
  for(let i=0;i<22;i++) {
    const scale=(low+high)/2;
    const course=buildCourse(points.map(([x,z])=>[x,z*scale]),radius,opening,difficulty);
    if(!best||Math.abs(course.length-target)<Math.abs(best.course.length-target)) best={course,scale};
    if(Math.abs(course.length-target)<.005) break;
    if(course.length<target) low=scale;
    else high=scale;
  }
  return best;
}

for(const [index,points] of routes.entries()) {
  const level=levels[index+1];
  const maneuver=levelDesigns[index+1][2];
  const intro=introductoryCourses[index];
  const harder=harderLevels.has(index+2);
  const opening=(intro?.width??(index<=8?4.20-index*.06125:3.71-(index-8)*.028))-(harder ? .18 : 0);
  const difficulty=(intro?.difficulty??(index<=8?.64+index*.045:1+(index-8)*.025))+(harder ? .24 : 0);
  const radius=intro?.radius??(level.wet?8.9-Math.min(1.65,difficulty)*.66:7.5-Math.min(1.65,difficulty)*.53);
  const target=index>=5?75+(index-5)*5:null;
  const fitted=target?fitCourse(points,radius,opening,difficulty,target):null;
  const course=fitted?.course??buildCourse(points,radius,opening,difficulty);
  if(fitted) level.halfDepth=Math.max(lotHalfDepth,Math.ceil(16*fitted.scale+6));
  const halfDepth=level.halfDepth??lotHalfDepth;
  const start=course.samples[0], end=course.samples.at(-1);
  const startHeading=Math.atan2(start.dx,start.dz);
  const endHeading=Math.atan2(end.dx,end.dz);
  level.course=course;
  level.gates=course.gates;
  const reverse=maneuver==='reverse'||maneuver==='dock'||maneuver==='parallel';
  const parallel=maneuver==='parallel';
  const setup=parallel?{x:end.x-end.dx*7.8,z:end.z-end.dz*7.8}:
    reverse?course.samples.find((point)=>point.distance>=course.length-5.4):end;
  let side=Math.abs(setup.x+end.dz*3)>Math.abs(setup.x-end.dz*3)?-1:1;
  if(parallel) {
    const clearance=(candidate)=>{
      const x=setup.x+end.dz*candidate*3.87-end.dx*8.0;
      const z=setup.z-end.dx*candidate*3.87-end.dz*8.0;
      return Math.min(15-Math.abs(x),halfDepth-1-Math.abs(z),...course.samples.map((point)=>Math.hypot(point.x-x,point.z-z)));
    };
    if(clearance(-side)>clearance(side)) side=-side;
  }
  const shift=maneuver==='parallel'?3.15:maneuver==='angled'?1.25:0;
  const approach=Math.atan2(end.dx,end.dz);
  const bayAngle=approach+(reverse?0:Math.PI)+(maneuver==='angled'?side*.48:0);
  if(reverse||shift) {
    for(let i=level.gates.length-1;i>0;i--) {
      const [x,z]=level.gates[i];
      const sample=course.samples.find((point)=>point.x===x&&point.z===z);
      if(sample.distance>course.length-(parallel?13:reverse?11:6)) level.gates.splice(i,1);
    }
    level.setupDistance=course.length-(parallel?15:reverse?12:6);
  }
  if(tollLevels.has(index+2)) {
    level.tollGate=0;
    const [x,z,width]=level.gates[0];
    const distance=course.samples.find((point)=>point.x===x&&point.z===z).distance;
    const openingWidth=width*2;
    for(const point of course.samples) {
      const along=point.distance-distance;
      const taper=Math.max(0,Math.min(1,(along+6)/3,(12-along)/4));
      point.width+=Math.max(0,openingWidth-point.width)*taper;
    }
    for(const gate of level.gates) {
      const sample=course.samples.find((point)=>point.x===gate[0]&&point.z===gate[1]);
      if(sample.distance<=distance+8) gate[2]=Math.max(gate[2],openingWidth);
    }
  }
  level.start=[start.x,start.z,startHeading-Math.PI];
  level.bay=[setup.x+end.dz*side*shift,setup.z-end.dx*side*shift,bayAngle];
  if(reverse) level.pullUp=[end.x,end.z];
  if(maneuver==='parallel') level.bayLength=7.4;
  level.bayWidth=intro?.bayWidth??(index<=8?2.76-index*.02625:2.55-(index-8)*.012);
  if(harder) level.bayWidth-=.10;
  if(reverse||shift) level.bayWidth=Math.max(level.bayWidth,index<7?3:2.55);
  if(intro) level.coneSpacing=intro.coneSpacing;
  level.replaceTraffic=true;
  // From behind the adjacent cars the aisle stays wide until the very last meters.
  const parkingClearance=intro?2.75+(intro.bayWidth-2.76)/2:2.75;
  level.traffic=reverse||shift?[]:[-1,1].map((side,i)=>[
    end.x+end.dz*side*parkingClearance+end.dx*.3,end.z-end.dx*side*parkingClearance+end.dz*.3,
    endHeading+i*Math.PI,trafficCarIds[(index+i*2)%trafficCarIds.length],
  ]);
  if(maneuver==='parallel') {
    const [x,z]=level.bay;
    level.traffic=[-8,8].map((offset,i)=>[
      x+end.dx*offset+end.dz*side*.72,z+end.dz*offset-end.dx*side*.72,
      approach,trafficCarIds[(index+i)%trafficCarIds.length],
    ]).filter(([x,z])=>Math.abs(x)<13&&Math.abs(z)<halfDepth-3.5);
  }
}

// Keep service lanes away from starts, bridge rails and parking maneuvers.
const serviceLanes=new Map([[4,6.5],[9,-11.6],[12,-12],[14,16],[19,21],[24,-23.5],[28,-23],[29,4]]);
const earlyBridges=new Map([
  [5,[[0,'Opening bridge']]],
  [6,[[0,'Opening bridge'],[2,'Mid-course bridge']]],
]);

function placeBridge(level,[segment,label]) {
  const straight=level.course.straights[segment];
  const startInset=.85;
  const endInset=label==='Final bridge'?3.72:1.05;
  const available=straight.length-startInset-endInset;
  const length=Math.min(17.5,available);
  const slack=available-length;
  const inset=startInset+slack*(label==='Opening bridge'?0:label==='Final bridge'?1:.5);
  const toll=level.gates?.[level.tollGate];
  const width=segment===0&&toll?Math.max(level.course.width+2.95,toll[2]+1.1):level.course.width+2.95;
  return {x:straight.x+straight.dx*inset,z:straight.z+straight.dz*inset,
    dx:straight.dx,dz:straight.dz,length,width,
    height:Math.min(1.42,length*.095),label};
}

function advancedBridges(level) {
  const {straights,samples}=level.course;
  const last=straights.length-1;
  const groups=straights.map(({x,z,dx,dz,length},segment)=>{
    const from=1.65;
    const to=length-(segment===last?(level.pullUp?13:8):1.65);
    const toll=segment===0?level.gates[level.tollGate]:null;
    const width=Math.max(level.course.width+3.55,toll?toll[2]+1.1:0);
    const rail=width/2-.08;
    const label=segment===0?'Opening bridge':segment===last?'Final bridge':'Mid-course bridge';
    const blocked=(start,end)=>samples.some((point)=>{
      const ox=point.x-x,oz=point.z-z;
      const along=ox*dx+oz*dz;
      const side=ox*dz-oz*dx;
      return along>start-1.25&&along<end+1.25&&Math.abs(Math.abs(side)-rail)<1.55;
    });
    const find=(start,end)=>{
      for(let size=Math.min(14,end-start);size>=5.5;size-=.5) {
        for(let inset=start;inset+size<=end+.001;inset+=.5) {
          if(blocked(inset,inset+size)) continue;
          return {x:x+dx*inset,z:z+dz*inset,dx,dz,length:size,width,
            height:Math.min(1.42,size*.105),label};
        }
      }
      return null;
    };
    if(to-from<17||toll) return [find(from,to)].filter(Boolean);
    const middle=(from+to)/2;
    const split=[find(from,middle-1),find(middle+1,to)].filter(Boolean);
    return split.length===2?split:[find(from,to)].filter(Boolean);
  });
  // Use several parts of the course before adding a second bridge to a long straight.
  return [...groups.flatMap((group)=>group.slice(0,1)),...groups.flatMap((group)=>group.slice(1))].slice(0,4);
}

for(const [index,level] of levels.entries()) {
  const [theme,landmark,maneuver,accent,time]=levelDesigns[index];
  Object.assign(level,{theme,landmark,maneuver,accent,time});
  level.serviceLane=serviceLanes.get(index+1);
  if([8,18,28].includes(index+1))level.weather='Heavy rain';
  else if([9,19,24,29].includes(index+1))level.weather='Fog';
  else if(level.type==='mall'||level.type==='roof')level.weather='Sunset';
  else if(level.type==='city')level.weather='Rain';
  if(index===24) level.grade=[[-22,-2.5],[-13,-2.5],[-3,-1.8],[6,-.9],[17,0],[22,0]];
  if(index===17) Object.assign(level,{sky:0x344559,sun:0xb2ceff});
  if(index===27) Object.assign(level,{sky:0x3e5266,sun:0xaeccdf});
  const placements=earlyBridges.get(index+1);
  if(placements) level.bridges=placements.map((placement)=>placeBridge(level,placement));
  if(index>=6) {
    level.bridges=advancedBridges(level);
    const count=index<14?3:index<22?4:5;
    level.breakers=Array.from({length:count},(_,i)=>{
      const distance=level.course.length*(.23+i*.54/(count-1));
      const point=level.course.samples.find((sample)=>sample.distance>=distance);
      return {x:point.x,z:point.z,angle:Math.atan2(point.dx,point.dz),w:point.width-.12,
        d:.70+(count-3)*.10,height:.10+(count-3)*.02};
    });
    level.time=Math.max(time,Math.round(level.course.length*1.35/5)*5);
  }
  if([24,25,29].includes(index+1)) {
    const gate=level.gates.findIndex(([x,z],gateIndex)=>gateIndex>0&&level.course.samples.some((point)=>point.x===x&&point.z===z&&point.distance>15));
    if(gate>=0) level.stop={gate,seconds:1,label:index===24?'Hill stop':'Service crossing'};
  }
  if(level.course&&(level.course.length>=60||index>=25)) {
    level.practice=level.gates.flatMap(([x,z],gate)=>{
      if(gate!==Math.floor(level.gates.length/2)&&!(index===29&&gate===Math.floor(level.gates.length*.75))) return [];
      const sample=level.course.samples.find((point)=>point.x===x&&point.z===z);
      const start=level.course.samples.find((point)=>point.distance>=sample.distance-1.8);
      return [{gate,x:start.x,z:start.z,angle:Math.atan2(start.dx,start.dz),label:index===29?(gate<level.gates.length*.6?'Practice the middle ramp':'Practice the switchback'):undefined}];
    });
    if(index===29) {
      const end=level.course.samples.at(-1);
      level.practice.push({gate:level.gates.length,x:end.x,z:end.z,angle:Math.atan2(end.dx,end.dz),label:'Practice the reverse bay'});
    }
  }
  if(index===6) {
    const {samples}=level.course;
    level.bridgeTurns=level.bridges.map((bridge)=>{
      const exitX=bridge.x+bridge.dx*bridge.length,exitZ=bridge.z+bridge.dz*bridge.length;
      const exit=samples.reduce((closest,point)=>Math.hypot(point.x-exitX,point.z-exitZ)<
        Math.hypot(closest.x-exitX,closest.z-exitZ)?point:closest);
      const turn=samples.find((point)=>point.distance>=exit.distance+5);
      return {bridge,exit,side:Math.sign(turn.dx*bridge.dz-turn.dz*bridge.dx)};
    });
    const {exit}=level.bridgeTurns[0];
    const start=samples.find((point)=>point.distance>=exit.distance-1.9);
    const gate=level.gates.findIndex(([x,z])=>samples.some((point)=>point.x===x&&point.z===z&&point.distance>start.distance));
    const finishGate=level.gates.findIndex(([x,z])=>samples.some((point)=>point.x===x&&point.z===z&&point.distance>=exit.distance+10));
    level.practice.unshift({gate,finishGate,time:30,x:start.x,z:start.z,
      angle:Math.atan2(start.dx,start.dz),label:'Opening bridge drill'});
  }
}

export function surfaceHeight(level,z) {
  const grade=level.grade;
  if(!grade) return 0;
  for(let i=1;i<grade.length;i++) {
    const [end,height]=grade[i];
    if(z<=end) {
      const [start,base]=grade[i-1];
      const t=Math.max(0,(z-start)/(end-start));
      return base+(height-base)*t;
    }
  }
  return grade.at(-1)[1];
}

export function furthestUnlockedLevel(completed) {
  let index=0;
  while(index<levels.length-1&&completed?.[index]>0) index++;
  return index;
}

export function resumeLevel(lastLevel,completed) {
  const unlocked=furthestUnlockedLevel(completed);
  if(!Number.isInteger(lastLevel)||lastLevel<0||lastLevel>unlocked) return unlocked;
  return lastLevel+1===unlocked&&completed?.[lastLevel]>0?unlocked:lastLevel;
}

export function surfaceSlope(level,z,span=.8) {
  return (surfaceHeight(level,z+span)-surfaceHeight(level,z-span))/(2*span);
}

export function bridgeLift(bridge,distance) {
  if(distance<=0||distance>=bridge.length) return 0;
  const fraction=distance/bridge.length;
  const ramp=Math.min(fraction/.31,(1-fraction)/.31,1);
  return bridge.height*ramp*ramp*(3-2*ramp);
}

export function roadHeight(level,x,z) {
  const ground=surfaceHeight(level,z);
  if(!level.bridges) return ground;
  let lift=0;
  for(const bridge of level.bridges) {
    const dx=x-bridge.x,dz=z-bridge.z;
    const side=dx*bridge.dz-dz*bridge.dx;
    if(Math.abs(side)<=bridge.width/2+.06) {
      lift=Math.max(lift,bridgeLift(bridge,dx*bridge.dx+dz*bridge.dz));
    }
  }
  return ground+lift;
}

export function roadSlope(level,x,z,dx,dz,span=.8) {
  return (roadHeight(level,x+dx*span,z+dz*span)-roadHeight(level,x-dx*span,z-dz*span))/(2*span);
}
