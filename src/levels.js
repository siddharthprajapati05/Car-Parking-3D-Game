import { trafficCarIds } from './cars.js';
import { buildCourse } from './course-path.js';

export const baySize = { width: 2.98, length: 6.04 };

export const levels = [
  { name:'Metro Garage', place:'Downtown • Level 02', type:'garage', reward:120, start:[0,10,0], bay:[4,-5,Math.PI/2], sky:0x71879a, sun:0xbddcff },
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

// The location list stays fixed while each course gets its own route through the lot.
const routes = [
  [[-10,15],[-10,-10]],
  [[-10,15],[-10,-7],[9,-7]],
  [[10,15],[10,-10],[-10,-10],[-10,2]],
  [[-10,15],[-10,-13],[10,-13],[10,15]],
  [[-10,5],[-10,-14],[10,-14],[10,14],[-7,14]],
  [[-9,17],[-9,0],[2,-6],[9,-15]],
  [[10,17],[10,1],[-7,-6],[-9,-17]],
  [[-10,-17],[-10,-2],[-3,4],[7,5],[7,17]],
  [[10,-4.5],[10,17],[-10,17],[-10,-17],[8,-17]],
  [[-10,16],[-10,-15],[10,-15],[10,8]],
  [[-10,16],[-10,5],[4,5],[10,-6],[10,-17]],
  [[-10,16],[-10,0],[-3,-12],[10,-12]],
  [[10,16],[10,7],[2,-1],[-6,-7],[-6,-17]],
  [[10,-14],[10,14],[-10,14],[-10,-9]],
  [[-10,-16],[-10,-2],[-2,9],[11,9]],
  [[10,-16],[10,-5],[-6,-5],[-10,7],[-10,17]],
  [[9,16],[9,7],[3,1],[-7,-4],[-7,-16]],
  [[10,15],[10,4],[0,0],[-9,-15]],
  [[-10,13],[-10,-10],[0,-15],[10,-15]],
  [[10,16],[10,5],[2,-4],[-9,-4],[-9,-17]],
  [[-10,16],[-10,4],[0,4],[8,-7],[8,-17]],
  [[10,-14],[10,14],[-10,14],[-10,-14]],
  [[9,-17],[9,-5],[1,2],[-9,6],[-9,17]],
  [[9,17],[9,6],[1,1],[-8,-4],[-8,-17]],
  [[10,17],[10,-13],[-10,-13],[-10,13]],
  [[-10,17],[-10,-15],[10,-15],[10,14]],
  [[10,16],[1,11],[-8,2],[-10,-7],[-10,-17]],
  [[-10,-4],[-10,14],[10,14],[10,-14],[-6,-14]],
  [[-10,2],[-10,-17],[10,-17],[10,17],[-8,17]],
];

const names = [
  'Civic Center','Galleria East','Canal Crossing','Arrivals Loop','Sublevel One',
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
const tollLevels=new Set([2,3,5,...harderLevels]);
export const tollWait=3;
export const tollArmOffset=3.1;

for(const [index,points] of routes.entries()) {
  const level=levels[index+1];
  const intro=introductoryCourses[index];
  const harder=harderLevels.has(index+2);
  const opening=(intro?.width??(index<=8?4.20-index*.06125:3.71-(index-8)*.028))-(harder ? .18 : 0);
  const difficulty=(intro?.difficulty??(index<=8?.64+index*.045:1+(index-8)*.025))+(harder ? .24 : 0);
  const radius=intro?.radius??(level.wet?8.9-Math.min(1.65,difficulty)*.66:7.5-Math.min(1.65,difficulty)*.53);
  const course=buildCourse(points,radius,opening,difficulty);
  const start=course.samples[0], end=course.samples.at(-1);
  const startHeading=Math.atan2(start.dx,start.dz);
  const endHeading=Math.atan2(end.dx,end.dz);
  level.course=course;
  level.gates=course.gates;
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
  level.bay=[end.x,end.z,endHeading+Math.PI];
  level.bayWidth=intro?.bayWidth??(index<=8?2.76-index*.02625:2.55-(index-8)*.012);
  if(harder) level.bayWidth-=.10;
  if(intro) level.coneSpacing=intro.coneSpacing;
  level.replaceTraffic=true;
  // From behind the adjacent cars the aisle stays wide until the very last meters.
  const parkingClearance=intro?2.75+(intro.bayWidth-2.76)/2:2.75;
  level.traffic=[-1,1].map((side,i)=>[
    end.x+end.dz*side*parkingClearance+end.dx*.3,end.z-end.dx*side*parkingClearance+end.dz*.3,
    endHeading+i*Math.PI,trafficCarIds[(index+i*2)%trafficCarIds.length],
  ]);
}

const breakerLocations=new Map([
  [7,[.20,.65]],[10,[.48]],[13,[.24,.73]],[17,[.45]],
  [21,[.22,.64]],[24,[.33,.72]],[27,[.20,.54,.80]],[30,[.18,.51,.76]],
]);

// Entries choose a straight and leave the final ramps clear of the parking bay.
const bridgeLocations=new Map([
  [5,[[0,'Opening bridge'],[2,'Final bridge']]],
  [6,[[0,'Opening bridge'],[2,'Mid-course bridge']]],
  [7,[[0,'Opening bridge']]],[8,[[1,'Mid-course bridge']]],[9,[[0,'Opening bridge']]],
  [10,[[0,'Opening bridge'],[2,'Mid-course bridge']]],
  [11,[[0,'Opening bridge'],[2,'Final bridge']]],
  [13,[[0,'Opening bridge']]],[15,[[0,'Opening bridge'],[2,'Final bridge']]],
  [16,[[1,'Mid-course bridge']]],[19,[[2,'Final bridge']]],[20,[[0,'Opening bridge']]],
  [22,[[2,'Mid-course bridge']]],[23,[[0,'Opening bridge'],[2,'Final bridge']]],
  [26,[[0,'Opening bridge'],[2,'Final bridge']]],
  [28,[[1,'Mid-course bridge']]],[29,[[0,'Opening bridge'],[2,'Mid-course bridge']]],
  [30,[[0,'Opening bridge'],[3,'Final bridge']]],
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

for(const [index,level] of levels.entries()) {
  level.time=180;
  const placements=bridgeLocations.get(index+1);
  if(placements) level.bridges=placements.map((placement)=>placeBridge(level,placement));
  const fractions=breakerLocations.get(index+1);
  if(fractions) {
    level.breakers=fractions.map((fraction)=>{
      const point=level.course.samples.find(({distance})=>distance>=level.course.length*fraction);
      return {x:point.x,z:point.z,angle:Math.atan2(point.dx,point.dz),w:point.width-.12,d:.64};
    });
  }
}

levels[6]=structuredClone(levels[4]);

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
