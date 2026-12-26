import {levels} from './levels.js';

export const modes={
  career:['Career','Complete 30 locations and collect three stars at each.'],
  free:['Free Drive','Explore the training deck with no timer or damage.'],
  sprint:['Time Attack','Beat the gold time on your current career course.'],
  perfect:['Perfect Parking','Finish centered, within 16 cm sideways, 45 cm lengthwise and 7.5° of straight.'],
  valet:['Valet Parking','Park three customer cars in a row on the training deck.'],
  traffic:['Traffic Challenge','Wait for the crossing cars, then park without contact.'],
  hardcore:['Hardcore','Cockpit only. No sensors, camera guides or overhead view. Finish without damage.'],
  daily:['Daily Challenge','A new course each day. Earn 100 coins for your first daily win.'],
  trial:['Test drive','Try this build on the training deck. Return to the Garage when ready.'],
};
export const valetCars=[3,10,11];
export const dayKey=()=>new Date().toISOString().slice(0,10);
const trainingStages=[0,-3,3].map(x=>({...levels[0],bay:[x,-2,Math.PI],time:60}));
const practiceDeck={...levels[0],free:true};
const trafficDeck={...levels[0],crossing:true};
export function challengeLevel(mode,career,stage,day) {
  if(mode==='daily') return levels[Math.floor(Date.parse(day)/86400000)%levels.length];
  if(mode==='free'||mode==='trial')return practiceDeck;
  if(mode==='traffic')return trafficDeck;
  if(mode==='valet')return trainingStages[stage];
  return levels[career];
}
export function crossingCar(index,time,lane) {
  if(lane!==undefined){
    const direction=lane>0?-1:1;
    return {x:direction*((time*4.5+10)%46-23),z:lane,angle:direction*Math.PI/2};
  }
  const phase=(time*3.6+index*17)%38;
  return {x:index===0?phase-19:19-phase,z:3.25+index*2.96,angle:index===0?Math.PI/2:-Math.PI/2};
}
export function achievements(data) {
  const clears=Object.keys(data.completed).length;
  const stars=Object.values(data.medals).filter(n=>n===3).length;
  return [
    ['First keys',clears>=1,'Clear your first level'],
    ['Precision',stars>=1,'Earn all three stars on one level'],
    ['Rally bronze',clears>=6,'Clear level 6 for bronze alloys'],
    ['Glacier',clears>=14,'Clear level 14 for ice alloys'],
    ['Velvet',clears>=22,'Clear level 22 for burgundy seats'],
    ['Club driver',clears>=30,'Clear level 30 for Club Gold paint'],
    ['Perfect season',stars===30,'Earn every star for aurora paint'],
  ];
}
export function recordChallenge(data,mode,index,day,elapsed){
  const scores=data.challenges??={};
  const id=mode==='daily'?mode:mode+'-'+index;
  const previous=scores[id];
  const firstDaily=mode==='daily'&&previous?.day!==day;
  const best=firstDaily||!previous||elapsed<previous.time;
  if(best) scores[id]={time:elapsed,day};
  if(firstDaily) data.coins+=100;
  return {best,firstDaily};
}

export const replayReward=level=>Math.round(level.reward*.05);
export function careerPayout(data,index,remaining,damage,goals) {
  const level=levels[index];
  const points=data.completed[index]?replayReward(level):
    level.reward+Math.floor(remaining*.22)+Math.round((100-damage)*.28);
  const bonus=goals===3&&(data.medals[index]??0)<3?60:0;
  return {points,bonus};
}
