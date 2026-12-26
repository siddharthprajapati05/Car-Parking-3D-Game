import {modes} from './challenges.js';
import './desktop.css';

export const desktop=!matchMedia('(pointer:coarse)').matches;
export const preferences={ghost:true,assist:true,autoReverse:true,engine:60,effects:75,sensors:65};
export function mountDesktop(){
  document.body.classList.toggle('desktop',desktop);
  const add=(selector,html)=>document.querySelector(selector).insertAdjacentHTML('beforeend',html);
  add('.mission',`<div id="mode-picker" hidden>
    <label for="mode">Game mode</label><select id="mode"></select>
    <p id="mode-caption"></p></div>`);
  add('#drive-ui',`<div id="drive-extra" hidden>
    <div id="alignment" class="glass" hidden><canvas id="live-diagram" width="128" height="172"></canvas><strong id="correction"></strong></div>
    <div id="directional" class="glass"><span class="eyebrow">Clearance</span>
    <div id="radar"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><b>↑</b></div>
    <strong id="nearest"></strong></div>
    <div id="steering"></div>
    <div id="drive-badge"></div>
    </div>`);
  add('#viewport',`<section id="paused" class="overlay" hidden>
    <div class="overlay-card" role="dialog" aria-modal="true" aria-labelledby="pause-title">
    <div class="tag"><i></i> PARKING PANIC</div><h1 id="pause-title">Paused</h1>
    <p id="pause-name"></p><div id="settings">
    <label>Personal best ghost (G)<input id="ghost" type="checkbox"></label>
    <label>Parking guidance<input id="assist" type="checkbox"></label>
    <label>Automatic reverse camera<input id="autoReverse" type="checkbox"></label>
    ${['engine','effects','sensors'].map((id,i)=>'<label>'+['Engine','Sound effects','Parking beeps'][i]+'<input type="range" min="0" max="100" id="'+id+'"></label>').join('')}
    </div><p>Hold Shift for precision driving · V for overhead view · C to change camera</p>
    <div class="result-actions"><button id="exit-run" class="subtle">End run</button><button id="reset-run" class="subtle">Restart</button><button id="resume" class="primary">Resume</button></div>
    </div></section>`);
  add('#garage-ui',`<div id="fleet" hidden></div>`);
  add('.garage-info',`<div id="compare" hidden></div><button id="test-drive" class="subtle" hidden>Test drive</button>`);
  add('.customize',`<label id="plate-label" hidden>Number plate<input id="plate" maxlength="8" placeholder="PANIC" autocomplete="off"></label>`);
  add('#levels-ui .overlay-card',`<details id="badges" hidden><summary></summary><div></div></details>`);
  add('.result',`<div id="awards" hidden></div>`);
  add('.footer-actions',`<button id="settings-button" class="subtle" hidden>Settings</button>`);
  if(!desktop) return;
  for(const id of ['mode-picker','test-drive','fleet','compare','plate-label','badges','settings-button']) document.getElementById(id).hidden=false;
  for(const [key,[label]] of Object.entries(modes)) if(key!=='trial') document.querySelector('#mode').add(new Option(label,key));
  document.querySelector('.result-actions #retry').parentElement.before(document.querySelector('#awards'));
  document.querySelector('#level-list').before(document.querySelector('#badges'));
  document.querySelector('#start').before(document.querySelector('#mode-picker'));
}
export function routeMap(level){
  const points=level.course?.samples??[{x:0,z:10},{x:0,z:-2}];
  const x=points.map(p=>p.x),z=points.map(p=>p.z);
  const cx=(Math.min(...x)+Math.max(...x))/2, cz=(Math.min(...z)+Math.max(...z))/2;
  const scale=43/Math.max(Math.max(...x)-Math.min(...x),Math.max(...z)-Math.min(...z));
  const coords=points.map(p=>[32+(p.x-cx)*scale,28+(p.z-cz)*scale]);
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 64 56');
  icon.setAttribute('aria-hidden','true');
  icon.style.color='#'+level.accent.toString(16).padStart(6,'0');
  icon.innerHTML='<polyline stroke-width="3" points="'+coords.join(' ')+'"/>'+
    [coords[0],coords.at(-1)].map(([x,z],i)=>'<circle cx="'+x+'" cy="'+z+'" r="4" fill="'+(i?'currentColor':'white')+'" stroke="none"/>').join('');
  return icon;
}
export function carPreview(spec){
  const profile=spec.offroad==='summit'?'M7 33L10 22L31 20L40 6H65L69 20H97V33Z':
    spec.offroad?'M7 33L10 22L32 20L42 6H88L92 22H97V33Z':
    spec.apex?'M5 33L11 22L32 20Q54 0 72 13L85 20H90V15H86V11H99V15H95V22L98 33Z':
    spec.openTop?'M5 33L11 23L40 20L50 8L47 20H91L98 24V33Z':
    'M5 33L10 24L34 20Q50 0 71 12L87 21L97 23V33Z';
  return '<svg viewBox="0 0 104 44" aria-hidden="true"><path d="'+profile+'" fill="currentColor" stroke="none"/>'+
    (spec.openTop?'':'<path d="M39 20L49 11H70L82 20Z" fill="#142533" stroke="none"/>')+
    '<circle cx="25" cy="33" r="8" fill="#10171e"/><circle cx="79" cy="33" r="8" fill="#10171e"/></svg>';
}
export function pollController(pad,previous,actions){
  const pressed=i=>pad?.buttons[i]?.pressed===true;
  const next=[0,2,9,3].map(pressed);
  next.forEach((down,i)=>{if(down&&!previous[i]) actions[i]()});
  const axis=pad?.axes[0]??0;
  return {next,axis:Math.abs(axis)>.13?axis:0,inputs:[
    ['left',pressed(14)],['right',pressed(15)],['throttle',pressed(7)],['reverse',pressed(6)],
    ['brake',pressed(1)],['precision',pressed(4)]
  ].filter(([,on])=>on).map(([key])=>key)};
}
