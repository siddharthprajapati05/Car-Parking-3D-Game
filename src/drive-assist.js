export function upcomingTurn(car,course,wet) {
  if(!course||car.gear==='R') return null;
  const {samples}=course;
  let closest, gap=Infinity;
  for(const point of samples) {
    const distance=(car.x-point.x)**2+(car.z-point.z)**2;
    if(distance<gap) {closest=point;gap=distance;}
  }
  if(gap>9) return null;
  const ahead=samples.find((point)=>point.distance>=closest.distance+(wet?10:8));
  if(!ahead) return null;
  const turn=Math.atan2(ahead.dx*closest.dz-ahead.dz*closest.dx,ahead.dx*closest.dx+ahead.dz*closest.dz);
  return Math.abs(turn)>=.43?{direction:turn<0?'Left':'Right',amount:Math.min(1,Math.abs(turn)/1.25)}:null;
}

export function practiceNearImpact(level,car) {
  const {course,gates}=level;
  if(!car.impact||!course||course.length<100) return null;
  const {samples}=course;
  const gateDistances=gates.map(([x,z])=>samples.find((point)=>point.x===x&&point.z===z).distance);
  const previous=gateDistances[car.gate-1]??0;
  const next=gateDistances[car.gate]??course.length;
  let closest, gap=Infinity;
  for(const point of samples) {
    if(point.distance<previous-6||point.distance>next+7) continue;
    const distance=(car.impact.x-point.x)**2+(car.impact.z-point.z)**2;
    if(distance<gap) {closest=point;gap=distance;}
  }
  if(!closest||closest.distance<18) return null;
  const start=samples.find((point)=>point.distance>=closest.distance-12);
  const gate=gateDistances.findIndex((distance)=>distance>start.distance+.05);
  return {gate:gate<0?gates.length:gate,x:start.x,z:start.z,angle:Math.atan2(start.dx,start.dz),label:'Practice before the crash'};
}

export function improveRecords(previous,elapsed,clean,accuracy) {
  const error=Math.hypot(accuracy.sideOffset/.16,accuracy.lengthOffset/.45,accuracy.alignment/(Math.PI/24));
  return {
    fastest:Math.min(previous?.fastest??Infinity,elapsed),
    clean:clean?Math.min(previous?.clean??Infinity,elapsed):previous?.clean??null,
    accuracy:!previous?.accuracy||error<previous.accuracy.error?{
      error,side:Math.round(accuracy.sideOffset*100),length:Math.round(accuracy.lengthOffset*100),
      angle:Math.round(accuracy.alignment*180/Math.PI),
    }:previous.accuracy,
  };
}
