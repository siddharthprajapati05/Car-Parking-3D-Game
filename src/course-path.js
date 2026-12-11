import { cars } from './cars.js';

// Round the corners of a course centerline while keeping its straights intact.
export function buildCourse(points, radius, width, difficulty = 0) {
  const legs=points.slice(1).map(([x,z],i)=>{
    const dx=x-points[i][0], dz=z-points[i][1], length=Math.hypot(dx,dz);
    return {x:dx/length,z:dz/length,length};
  });
  const corners=points.slice(1,-1).map((point,i)=>{
    const a=legs[i], b=legs[i+1];
    const turn=Math.atan2(a.x*b.z-a.z*b.x,a.x*b.x+a.z*b.z);
    const tangent=Math.tan(Math.abs(turn)/2);
    return {point,turn,tangent,trim:radius*tangent};
  });
  for (const [i,leg] of legs.entries()) {
    const a=corners[i-1], b=corners[i];
    const used=(a?.trim??0)+(b?.trim??0);
    const reserve=Math.min(leg.length*.7,i===0?2.5:i===legs.length-1?6.5:.8);
    const available=leg.length-reserve;
    if(used>available) {
      const scale=available/used;
      if(a) a.trim*=scale;
      if(b) b.trim*=scale;
    }
  }

  const samples=[], slalomGates=[], straights=[];
  const maxOffset=.46+difficulty*.83;
  const minimumSpan=Math.max(6.3,12.8-difficulty*6.5);
  let distance=0, waveIndex=0;
  function add(x,z,dx,dz,opening=width) {
    const last=samples.at(-1);
    if(last) distance+=Math.hypot(x-last.x,z-last.z);
    samples.push({x,z,dx,dz,distance,width:opening});
  }
  function straight(from,to,leg,index) {
    const length=Math.hypot(to[0]-from[0],to[1]-from[1]);
    straights.push({x:from[0],z:from[1],dx:leg.x,dz:leg.z,length});
    const count=Math.ceil(length/.25);
    const lead=index===0?1.8:.45;
    const runout=index===legs.length-1?5.8:.45;
    const available=length-lead-runout;
    const waves=difficulty>0?Math.max(0,Math.min(2+Math.floor(difficulty*2),Math.floor(available/minimumSpan))):0;
    const span=waves>0?available/waves:0;
    const amplitude=Math.min(maxOffset,span**2/(2*Math.PI**2*radius*1.14));
    let peak=-1;
    for(let j=1;j<=count;j++) {
      const t=j/count, progress=length*t;
      let offset=0, slope=0, pinch=0;
      const position=waves>0?(progress-lead)/span:-1;
      if(waves>0&&position>=0&&position<waves) {
        const wave=Math.floor(position), fraction=position-wave, phase=2*Math.PI*fraction;
        const side=(waveIndex+wave)%2===0?1:-1;
        const shape=(1-Math.cos(phase))/2;
        offset=side*amplitude*shape;
        slope=side*amplitude*Math.PI*Math.sin(phase)/span;
        pinch=difficulty*.94*shape;
        if(fraction>=.5&&peak!==wave) {
          peak=wave;
          slalomGates.push(samples.length);
        }
      }
      const dx=leg.x-leg.z*slope,dz=leg.z+leg.x*slope;
      const direction=Math.hypot(dx,dz);
      add(from[0]+(to[0]-from[0])*t-leg.z*offset,from[1]+(to[1]-from[1])*t+leg.x*offset,
        dx/direction,dz/direction,Math.max(2.62,width-pinch));
    }
    waveIndex+=Math.max(0,waves);
  }
  let from=points[0];
  add(...from,legs[0].x,legs[0].z);
  for(const [i,corner] of corners.entries()) {
    const a=legs[i], b=legs[i+1], [x,z]=corner.point;
    const {turn,trim,tangent}=corner;
    const entry=[x-a.x*trim,z-a.z*trim];
    straight(from,entry,a,i);
    if(tangent<.0001) {from=entry;continue;}
    const bendRadius=trim/tangent, sign=Math.sign(turn);
    const cx=entry[0]-a.z*sign*bendRadius, cz=entry[1]+a.x*sign*bendRadius;
    const count=Math.ceil(Math.abs(turn)*bendRadius/.28);
    for(let j=1;j<=count;j++) {
      const angle=turn*j/count, c=Math.cos(angle), s=Math.sin(angle);
      const dx=a.x*c-a.z*s, dz=a.x*s+a.z*c;
      const pinch=difficulty*.34*Math.sin(Math.PI*j/count);
      add(cx+dz*sign*bendRadius,cz-dx*sign*bendRadius,dx,dz,Math.max(3.10,width-pinch));
    }
    from=[x+b.x*trim,z+b.z*trim];
  }
  straight(from,points.at(-1),legs.at(-1),legs.length-1);
  const sampleAt=(target)=>samples.find((point)=>point.distance>=target)??samples.at(-1);
  const checkpoints=slalomGates.map((index)=>samples[index]);
  for(let at=6;at<distance-8.2;at+=Math.max(4.8,9-difficulty*2.7)) {
    if(checkpoints.every((point)=>Math.abs(point.distance-at)>2.5)) checkpoints.push(sampleAt(at));
  }
  const last=sampleAt(distance-5.2);
  checkpoints.push({...last,width:Math.max(2.44,width-.68)});
  if(difficulty>1.05) {
    checkpoints.push({...sampleAt(distance-2.5),width:Math.max(2.3,width-.92)});
  }
  checkpoints.sort((a,b)=>a.distance-b.distance);
  const gates=checkpoints.map(({x,z,dx,dz,width:opening})=>[x,z,opening,Math.atan2(dx,dz)]);
  return {samples,gates,width,length:distance,straights};
}


const halfLength=Math.max(...Object.values(cars).map((car)=>car.length))/2+.36;
const halfWidth=Math.max(...Object.values(cars).map((car)=>car.width))/2+.34;

// Cones hug the lane without blocking the swept footprint of the largest vehicles.
export function conePosition(samples,index,opening,side) {
  const center=samples[index];
  let first=index, last=index;
  while(first>0&&center.distance-samples[first-1].distance<3.8) first--;
  while(last<samples.length-1&&samples[last+1].distance-center.distance<3.8) last++;
  for(let offset=opening/2+.22;;offset+=.035) {
    const x=center.x+center.dz*side*offset,z=center.z-center.dx*side*offset;
    let blocked=false;
    for(let i=first;i<=last;i++) {
      const point=samples[i], dx=x-point.x,dz=z-point.z;
      if(Math.abs(dx*point.dx+dz*point.dz)<halfLength&&Math.abs(dx*point.dz-dz*point.dx)<halfWidth) {
        blocked=true;
        break;
      }
    }
    if(!blocked) return [x,z];
  }
}
