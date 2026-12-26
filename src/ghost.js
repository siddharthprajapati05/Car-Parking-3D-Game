// Five samples per second, in centimetres and milliradians. Yaw in the
// simulation is continuous, so interpolation also works at a full rotation.
const rate=5;
export function recordPose(frames,car,elapsed){
  if(elapsed*rate+1e-7<frames.length/3)return;
  frames.push(Math.round(car.x*100),Math.round(car.z*100),Math.round(car.angle*1000));
}

export function ghostPose(track,elapsed){
  if(!track||elapsed<0||elapsed>track.time)return null;
  const {frames}=track;
  const tick=elapsed*rate;
  const i=Math.min(Math.floor(tick)*3,frames.length-3);
  const j=Math.min(i+3,frames.length-3);
  const lerp=k=>frames[i+k]+(frames[j+k]-frames[i+k])*(tick-i/3);
  return {x:lerp(0)/100,z:lerp(1)/100,angle:lerp(2)/1000};
}

const cache=new Map();
const key=index=>'parking-panic.ghost.v1.'+index;
export function loadReplay(storage,index){
  if(!cache.has(index)){
    try{
      const track=JSON.parse(storage?.getItem(key(index))??'null');
      if(track&&Number.isFinite(track.time)&&Array.isArray(track.frames)&&
        track.frames.length>=3&&track.frames.length%3===0&&track.frames.every(Number.isFinite))
        cache.set(index,track);
    }catch{ /* Ignore an unreadable replay. */ }
  }
  return cache.get(index);
}
export function saveReplay(storage,index,track){
  cache.set(index,track);
  try{storage?.setItem(key(index),JSON.stringify(track))}catch{ /* Session replay still available. */ }
}
