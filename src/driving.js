import { MathUtils } from 'three';
import { baySize, roadSlope, tollWait } from './levels.js';

const { clamp, damp } = MathUtils;
const axes = (angle) => [[Math.cos(angle), -Math.sin(angle)], [Math.sin(angle), Math.cos(angle)]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1];
export const parkingHold = 1.15;

export function practiceDrillResult(car,section) {
  if(section?.finishGate===undefined) return null;
  if(car.damage>0||car.contact) return 'hit';
  return car.gate>section.finishGate?'clear':null;
}

export function parkingCheck(car, level) {
  const [x,z,angle] = level.bay;
  const [side,front] = axes(angle);
  const offset = [car.x-x,car.z-z];
  const gate=level.gates?.[car.gate];
  const toll=gate&&car.gate===level.tollGate&&car.tollHold<tollWait;
  const stop=gate&&car.gate===level.stop?.gate&&car.stopHold<level.stop.seconds;
  const pullUp=!gate&&level.pullUp&&!car.staged;
  const destination=gate||(pullUp?level.pullUp:level.bay);
  const target=[car.x-destination[0],car.z-destination[1]];
  const distance = Math.hypot(...target);
  const [carSide,carFront] = axes(car.angle);
  const heading = Math.atan2(dot(carSide,target),-dot(carFront,target));
  const alignment = Math.acos(Math.min(1,Math.abs(Math.cos(car.angle-angle))));
  const bayWidth=level.bayWidth??baySize.width;
  const bayLength=level.bayLength??baySize.length;
  const width = Math.cos(alignment)*car.w/2 + Math.sin(alignment)*car.d/2;
  const length = Math.cos(alignment)*car.d/2 + Math.sin(alignment)*car.w/2;
  const lateral=dot(side,offset), longitudinal=dot(front,offset);
  const sideOffset=Math.abs(lateral), lengthOffset=Math.abs(longitudinal);
  // Match the painted outline, including the width of the paint.
  const inside = sideOffset+width <= bayWidth/2+.04 &&
    lengthOffset+length <= bayLength/2+.04;
  const correctFacing=Math.cos(car.angle-angle)*(level.pullUp||!level.course?1:-1)>0;
  const aligned=alignment<=Math.PI/8&&correctFacing;
  const stopped = Math.abs(car.speed) <= .32;
  return {distance,heading,inside,aligned,stopped,gate,toll,stop,pullUp,alignment,sideOffset,lengthOffset,lateral,longitudinal,
    centered:sideOffset<=.16&&lengthOffset<=.45&&alignment<=Math.PI/24,
    near:!gate&&sideOffset<bayWidth&&lengthOffset<bayLength*.8};
}

function footprintPoints(pose,[side,front]) {
  const w=pose.w/2,d=pose.d/2;
  const local=pose.footprint??[[-w,-d],[w,-d],[w,d],[-w,d]];
  return local.map(([x,z])=>[pose.x+side[0]*x+front[0]*z,pose.z+side[1]*x+front[1]*z]);
}

function polygonsOverlap(a,b) {
  for(const polygon of [a,b]) for(let i=0;i<polygon.length;i++) {
    const [x,z]=polygon[i], next=polygon[(i+1)%polygon.length];
    const normal=[z-next[1],next[0]-x];
    const ap=a.map((point)=>dot(point,normal)), bp=b.map((point)=>dot(point,normal));
    if(Math.max(...ap)<=Math.min(...bp)||Math.max(...bp)<=Math.min(...ap)) return false;
  }
  return true;
}

export function overlaps(a, b) {
  const dx=b.x-a.x, dz=b.z-a.z;
  const bound=(a.w+a.d+b.w+b.d)/2;
  if(Math.abs(dx)>=bound||Math.abs(dz)>=bound) return false;
  const A = axes(a.angle), B = axes(b.angle), offset = [dx,dz];
  if(a.footprint||b.footprint) return polygonsOverlap(footprintPoints(a,A),footprintPoints(b,B));
  return [...A, ...B].every((axis) =>
    Math.abs(dot(offset, axis)) <
      a.w/2 * Math.abs(dot(A[0],axis)) + a.d/2 * Math.abs(dot(A[1],axis)) +
      b.w/2 * Math.abs(dot(B[0],axis)) + b.d/2 * Math.abs(dot(B[1],axis)));
}

export function crossesGate(from,to,gate) {
  if(!gate) return false;
  const [x,z,width,angle=Math.PI]=gate;
  const [side,forward]=axes(angle);
  const start=[from.x-x,from.z-z], end=[to.x-x,to.z-z];
  const before=dot(start,forward), after=dot(end,forward);
  if(before>0||after<=0) return false;
  const t=-before/(after-before);
  return Math.abs(MathUtils.lerp(dot(start,side),dot(end,side),t))<width/2;
}

export function wheelSteering(spec,steer,index) {
  if(index>=2) return 0;
  const side=index%2===0?-1:1, sign=Math.sign(steer);
  if(!spec.track) return steer*(1+side*.13*sign);
  if(Math.abs(steer)<1e-5) return 0;
  const radius=spec.base/Math.abs(Math.tan(steer));
  return sign*Math.atan(spec.base/(radius-sign*side*spec.track[0]/2));
}

export function createDrive(spec, level) {
  return { x:level.start[0], z:level.start[1], angle:level.start[2]+Math.PI, w:spec.width,
    d:spec.length, footprint:spec.footprint, wheelTravel:spec.track?[0,0,0,0]:undefined, speed:0, steer:0, gear:'D', shift:null, damage:0, pitch:0, roll:0,
    travel:0, cooldown:0, brake:false, slip:0, hit:0, hold:0, bump:0, contact:null, gate:0,
    tollHold:0, stopHold:0, staged:false, railImpact:null, railNotice:0, impact:null };
}

function impactPoint(car,box,label) {
  const [side,front]=axes(box.angle);
  const delta=[car.x-box.x,car.z-box.z];
  const x=clamp(dot(side,delta),-box.w/2,box.w/2);
  const z=clamp(dot(front,delta),-box.d/2,box.d/2);
  return {x:box.x+x*side[0]+z*front[0],z:box.z+x*side[1]+z*front[1],label};
}

export function driveStep(car, spec, input, world, level, dt) {
  const wet = level.wet ? .75 : 1;
  const pedal = Number(input.has('throttle')) - Number(input.has('reverse'));
  const direction = car.gear === 'D' ? 1 : car.gear === 'R' ? -1 : 0;
  let brake = input.has('brake');
  if (car.shift) {
    if (Math.abs(car.speed) < .22) {
      car.gear = car.shift;
      car.shift = null;
      car.speed = 0;
    } else brake = true;
  }
  if (car.gear === 'D' || car.gear === 'R') {
    if (pedal && pedal !== direction && Math.abs(car.speed) < .22 && !brake) car.gear = pedal > 0 ? 'D' : 'R';
    if (pedal && Math.abs(car.speed) > .22 && Math.sign(car.speed) !== pedal) brake = true;
  }
  const engaged = car.gear === 'D' ? 1 : car.gear === 'R' ? -1 : 0;
  const throttle = pedal === engaged && !brake ? pedal : 0;
  const precision=input.has('precision');
  const oldSpeed = car.speed;
  car.brake = brake || car.gear === 'P';
  if (car.brake) car.speed = Math.sign(car.speed)*Math.max(0, Math.abs(car.speed)-dt*(7+1450/spec.mass)*wet);
  else if (throttle) {
    if(precision&&Math.abs(car.speed)>1.39) car.speed=damp(car.speed,throttle*1.39,5,dt);
    else car.speed+=throttle*spec.power*dt*(precision?.37:1)*Math.max(.2,1-Math.abs(car.speed)/14);
  }
  else car.speed = damp(car.speed,0,engaged ? 1.12 : .58,dt);
  if((level.grade||level.bridges)&&!car.brake&&(throttle||Math.abs(car.speed)>.12)) {
    car.speed-=roadSlope(level,car.x,car.z,Math.sin(car.angle),Math.cos(car.angle))*dt*2.4;
  }
  if (Math.abs(car.speed)<.014) car.speed=0;
  car.speed = clamp(car.speed,-5.1,11.8);
  const steering = (Number(input.has('left')) - Number(input.has('right'))) || -(input.axis??0);
  car.steer = damp(car.steer, steering * (spec.offroad?.63:spec.style==='monarch'?.55:.59)/(1+Math.abs(car.speed)*.055), 8.5,dt);
  const angular = car.speed / spec.base * Math.tan(car.steer) * wet;
  car.slip = clamp((Math.abs(angular * car.speed)-2.2*wet)*.25,0,1);
  const change = angular*dt*(1-car.slip*.30);
  const mid = car.angle + change/2;
  const next = { ...car, x:car.x+Math.sin(mid)*car.speed*dt,
    z:car.z+Math.cos(mid)*car.speed*dt, angle:car.angle+change };
  const gate=level.gates?.[car.gate];
  const holdKey=car.gate===level.tollGate?'tollHold':car.gate===level.stop?.gate?'stopHold':null;
  const wait=holdKey==='tollHold'?tollWait:level.stop?.seconds;
  if(gate&&holdKey&&car[holdKey]<wait) {
    const [x,z,width,angle]=gate;
    const [side,forward]=axes(angle);
    const offset=[car.x-x,car.z-z];
    const depth=dot(offset,forward);
    const inStopZone=depth>=-1.6&&depth<=0&&Math.abs(dot(offset,side))<=width/2;
    const stationary=Math.abs(car.speed)<=.08&&!throttle;
    car[holdKey]=inStopZone&&stationary?Math.min(wait,car[holdKey]+dt):0;
    if(wait-car[holdKey]<1e-9) car[holdKey]=wait;
    if(car[holdKey]<wait&&depth<=0&&dot([next.x-x,next.z-z],forward)>0) {
      next.x=car.x; next.z=car.z; next.angle=car.angle;
      car.speed=0;
    }
  }
  car.hit=0; car.cooldown=Math.max(0,car.cooldown-dt);
  car.railNotice=Math.max(0,car.railNotice-dt);
  const vehicleContact=world.obstacles.find((item)=>item.vehicle&&overlaps(next,item));
  const contact=vehicleContact??world.obstacles.find((item)=>item.cone&&overlaps(next,item));
  if(contact&&!level.free) {
    car.contact=contact.cone?'cone':'vehicle';
    car.impact=impactPoint(car,contact,contact.cone?'Cone':'Vehicle');
    car.hit=Math.max(.5,Math.abs(car.speed));
    car.speed=0;
    car.hold=0;
    return false;
  }
  const barrier=contact??world.obstacles.find((item)=>!item.vehicle&&!item.cone&&overlaps(next,item));
  if (barrier) {
    if (!level.free&&car.cooldown===0 && Math.abs(car.speed)>.28) {
      car.hit=Math.abs(car.speed);
      car.impact=impactPoint(car,barrier,barrier.rail?'Bridge rail':'Barrier');
      car.railImpact=barrier.rail?{...barrier.rail,speed:Math.round(car.hit*3.6)}:null;
      car.railNotice=car.railImpact?4:0;
      car.damage=clamp(car.damage+Math.min(32,(1+car.hit*2.5)*spec.mass/1450),0,100);
      car.cooldown=.40;
    }
    car.speed *= -.22;
  } else {
    if(crossesGate(car,next,gate)) car.gate++;
    car.x=next.x; car.z=next.z; car.angle=next.angle;
    car.travel += car.speed*dt;
    if(car.wheelTravel) for(let i=0;i<4;i++) {
      const axle=i<2?0:1;
      const side=i%2===0?-1:1;
      const lateral=side*spec.track[axle]/2;
      const forward=spec.length/2-spec.frontOverhang-axle*spec.base;
      const steeringAngle=wheelSteering(spec,car.steer,i);
      car.wheelTravel[i]+=(car.speed*dt-change*lateral)*Math.cos(steeringAngle)
        +change*forward*Math.sin(steeringAngle);
    }
  }
  const overBump=world.bump&&Math.abs(car.x-world.bump.x)<1.44&&Math.abs(car.z-world.bump.z)<.45;
  let frontRise=0, rearRise=0;
  if(level.breakers) {
    const sine=Math.sin(car.angle), cosine=Math.cos(car.angle);
    const axle=spec.base/2;
    frontRise=breakerRise(level.breakers,car.x+sine*axle,car.z+cosine*axle);
    rearRise=breakerRise(level.breakers,car.x-sine*axle,car.z-cosine*axle);
    car.speed=damp(car.speed,0,(frontRise+rearRise)*8,dt);
  }
  car.axleRise=[frontRise,rearRise];
  car.bump=damp(car.bump,Math.max(overBump ? .067 : 0,(frontRise+rearRise)/2),level.breakers ? 17 : 14,dt);
  const bumpPitch=Math.atan2(rearRise-frontRise,spec.base);
  car.pitch=damp(car.pitch,clamp((car.speed-oldSpeed)/dt*.008,-.10,.10)+bumpPitch,level.breakers ? 14 : 9,dt);
  car.roll = damp(car.roll,-angular*car.speed*.013,9,dt);
  if(!level.gates?.[car.gate]&&level.pullUp&&Math.hypot(car.x-level.pullUp[0],car.z-level.pullUp[1])<1.65) car.staged=true;
  const check=parkingCheck(car,level);
  const ready=!check.gate&&!check.pullUp&&check.inside&&check.aligned&&check.stopped;
  car.hold=ready?car.hold+dt:0;
  return !level.free && car.hold >= parkingHold;
}

function breakerRise(breakers,x,z) {
  for(const bump of breakers) {
    const [side,forward]=axes(bump.angle);
    const offset=[x-bump.x,z-bump.z];
    const depth=Math.abs(dot(offset,forward))/(bump.d/2+.18);
    if(Math.abs(dot(offset,side))<bump.w/2&&depth<1) return bump.height*Math.cos(depth*Math.PI/2);
  }
  return 0;
}

export function clearance(car, obstacles, backwards) {
  const [side, front] = axes(car.angle);
  const direction = backwards ? -1 : 1;
  return [-.72,0,.72].map((lane) => {
    for (let d=.05;d<3.4;d+=.14) {
      const longitudinal = (car.d/2+d)*direction;
      const sample={x:car.x+side[0]*lane+front[0]*longitudinal,
        z:car.z+side[1]*lane+front[1]*longitudinal, w:.12,d:.15,angle:car.angle};
      if (obstacles.some((obstacle)=>overlaps(sample,obstacle))) return d;
    }
    return Infinity;
  });
}

// Sample the perimeter in eight sectors. Positive local X is the driver's left.
export function surround(car,obstacles) {
  const sectors=Array(8).fill(Infinity);
  const cos=Math.cos(car.angle),sin=Math.sin(car.angle);
  const hw=car.w/2,hd=car.d/2;
  for(const obstacle of obstacles) {
    const dx=car.x-obstacle.x,dz=car.z-obstacle.z;
    const reach=hd+hw+3+obstacle.w/2+obstacle.d/2;
    if(Math.abs(dx)>reach||Math.abs(dz)>reach) continue;
    const c=Math.cos(obstacle.angle),s=Math.sin(obstacle.angle);
    const ox=dx*c-dz*s,oz=dx*s+dz*c;
    const a=cos*c+sin*s,b=sin*c-cos*s;
    for(let i=0;i<8;i++) {
      const across=i===0||i===4;
      const length=across?hw:i===2||i===6?hd*.68:hd*.16;
      const x=across?0:i<4?-hw:hw;
      const z=across?(i===0?hd:-hd):i===2||i===6?0:(i===1||i===7?hd-length:length-hd);
      for(let k=-5;k<=5;k++){
        const u=x+(across?k*length/5:0),v=z+(across?0:k*length/5);
        const tx=Math.max(0,Math.abs(ox+a*u+b*v)-obstacle.w/2);
        const tz=Math.max(0,Math.abs(oz-b*u+a*v)-obstacle.d/2);
        const d=tx*tx+tz*tz;
        if(d<9&&d<sectors[i]**2) sectors[i]=Math.sqrt(d);
      }
    }
  }
  return sectors;
}
