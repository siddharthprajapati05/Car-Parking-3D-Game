import * as T from 'three';
import { buildPremiumDetails, buildCabinGlazing, performanceSpoke, combineStaticBody } from './premium-art.js';
import { sculptOffroad } from './offroad-art.js';
import { sculptSignature } from './signature-art.js';
import { sculptG82 } from './g82-art.js';
import { buildLuxuryShell } from './luxury-shell.js';

const material = (name, color, metalness, roughness, extra) =>
  new T.MeshStandardMaterial({ name, color, metalness, roughness, ...extra });
const mesh = (parent, geometry, mat, name, x = 0, y = 0, z = 0) => {
  const part = new T.Mesh(geometry, mat);
  part.name = name;
  part.position.set(x, y, z);
  parent.add(part);
  return part;
};
const box = (g, m, name, x, y, z, w, h, d) => mesh(g, new T.BoxGeometry(w, h, d), m, name, x, y, z);
function oval(g, m, name, x, y, z, w, h, d) {
  const part = mesh(g, new T.SphereGeometry(1, 20, 12), m, name, x, y, z);
  part.scale.set(w, h, d);
  return part;
}

function skin(g, mat, name, rings) {
  const points = [], indices = [], samples = 32;
  for (const [z, width, low, high] of rings) {
    for (let j = 0; j < samples; j++) {
      const a = j / samples * Math.PI * 2;
      const s = Math.sin(a), c = Math.cos(a);
      points.push(width * Math.sign(c) * Math.abs(c) ** .52,
        (high + low) / 2 + (high - low) / 2 * Math.sign(s) * Math.abs(s) ** .53, z);
    }
  }
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < samples; j++) {
    const a = (i - 1) * samples + j, b = (i - 1) * samples + (j + 1) % samples;
    indices.push(a, b, a + samples, b, b + samples, a + samples);
  }
  for (let j = 1; j < samples - 1; j++) {
    const end = (rings.length - 1) * samples;
    indices.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(g, geometry, mat, name);
}

export function sculptCar(spec) {
  if(spec.luxury) return sculptSignature(spec);
  if(spec.style==='boreal') return sculptG82(spec);
  if(spec.offroad) return sculptOffroad(spec,{material,mesh,box,oval,skin});
  const car = new T.Group();
  const body = new T.Group(); body.name = 'SprungBody'; car.add(body);
  const paint = material('Paint', spec.color, .71, .23);
  const dark = material('Trim', 0x11151a, .25, .45);
  const chrome = material('Brightwork', 0xadb9c0, .85, .22);
  const helix=spec.style==='helix';
  const leather=material('Leather',helix?0x37404b:0x916545,.045,.62);
  const rubber = material('Rubber', 0x181a1d, .03, .83);
  const rim = material('Alloy', 0xb7bfc6, .88, .25);
  const rotor = material('Rotor', 0x61666b, .76, .44);
  const glass = material('Glass', 0x657e8e, .17, .16, { transparent: true, opacity: .46, depthWrite: false, side: T.DoubleSide });
  const head = material('Headlight', 0xd6e9ff, .18, .22, { emissive: 0xa7d2ff, emissiveIntensity: .35 });
  const brake = material('BrakeLight', 0xae101b, .20, .25, { emissive: 0xff1322, emissiveIntensity: .35 });
  const reverse = material('ReverseLight', 0xdde1e5, .15, .25, { emissive: 0xecf2ff, emissiveIntensity: .05 });
  const indicators = [-1, 1].map((s) => material(s > 0 ? 'LeftIndicator' : 'RightIndicator', 0xe39520, .2, .25, { emissive: 0xff8800, emissiveIntensity: .06 }));
  const w = spec.width / 2, l = spec.length / 2, r = spec.wheel;
  const belt=helix?.819:.873;
  const [,rearTop,frontTop,front]=spec.cabin;
  const shell=buildLuxuryShell(body,spec,paint,mesh);
  buildCabinGlazing(body,spec,belt,{mesh,glass,dark,chrome,paint});
  skin(body, paint, 'Roof', [
    [rearTop-.13,.56*w,spec.roof-.13,spec.roof-.095],
    [rearTop,.69*w,spec.roof-.11,spec.roof-.025],
    [(rearTop+frontTop)/2,.70*w,spec.roof-.095,spec.roof],
    [frontTop,.67*w,spec.roof-.112,spec.roof-.028],
    [frontTop+.10,.55*w,spec.roof-.14,spec.roof-.10],
  ]);
  {
    const panoramic=material('Panoramic glass roof',0x162632,.58,.14);
    const mid=(rearTop+frontTop)/2;
    skin(body,panoramic,'Panoramic canopy',[
      [rearTop+.045,.57*w,spec.roof-.051,spec.roof-.016],
      [rearTop+(mid-rearTop)*.48,.635*w,spec.roof-.034,spec.roof-.009],
      [mid,.647*w,spec.roof-.016,spec.roof+.014],
      [mid+(frontTop-mid)*.54,.61*w,spec.roof-.031,spec.roof-.006],
      [frontTop-.064,.55*w,spec.roof-.049,spec.roof-.021],
    ]);
  }
  if(helix) {
    skin(body,paint,'Lower bumper',[[l-.37,w*.88,.219,.42],[l-.16,w*.906,.231,.366],[l-.012,w*.748,.248,.32]]);
  }
  box(body, dark, 'Dashboard', 0,belt+.01,front-.20, w*1.40,.095,.23);
  box(body, dark, 'CenterConsole', 0,belt-.02,.04,.17,.12,.81);
  for (const s of [-1, 1]) {
    oval(body, leather, 'Seat', s*w*.38,belt-.085,.03,.27,.11,.39);
    const back = oval(body, leather, 'Seatback', s*w*.38,belt+.075,-.22,.24,.24,.078);
    back.rotation.x = -.20;
    oval(body, leather, 'Headrest', s*w*.38,belt+.32,-.25,.10,.09,.075);
    oval(body, leather, 'RearSeat', s*w*.38,belt-.051,rearTop+.1,.25,.11,.31);
    oval(body, paint, 'Mirror',s*(w*1.05),belt+.09,front-.16,.145,.059,.104);
    oval(body, chrome, 'MirrorGlass',s*(w*1.055),belt+.09,front-.239,.108,.042,.026);
    for (const end of [-1,1]) {
      const pivot = new T.Group(); pivot.name = `Wheel_${end > 0 ? 'F' : 'R'}${s < 0 ? 'L' : 'R'}`;
      pivot.position.set(s*w*.87,r,end*spec.base/2); car.add(pivot);
      const rolling = new T.Group(); rolling.name = 'Rolling'; pivot.add(rolling);
      const tire = mesh(rolling, new T.LatheGeometry([
        [.70*r,-.129],[.83*r,-.133],[.94*r,-.118],[.99*r,-.088],
        [r,-.056],[r,.056],[.99*r,.088],[.94*r,.118],[.83*r,.133],[.70*r,.129],
      ].map(([x,y])=>new T.Vector2(x,y)), 40), rubber, 'Tire');
      tire.rotation.z = Math.PI/2;
      const hub = mesh(rolling,new T.CylinderGeometry(.74*r,.74*r,.124,32), dark,'WheelBarrel');
      hub.rotation.z=Math.PI/2;
      const hoop = mesh(rolling,new T.TorusGeometry(.72*r,.014,7,36),rim,'Rim',s*.125);
      hoop.rotation.y=Math.PI/2;
      const disc = mesh(rolling,new T.CylinderGeometry(.57*r,.57*r,.028,30),rotor,'BrakeDisc',s*.085);
      disc.rotation.z=Math.PI/2;
      for(let i=0;i<10;i++) {
        const {geometry,center,angle}=performanceSpoke(spec,r,s,i);
        const spoke=mesh(rolling,geometry,rim,'Spoke',...center);
        spoke.rotation.x=angle;
      }
      const caliper=material('Brake caliper',helix?0x64bacc:0xc7a674,.37,.36);
      const block=box(pivot,caliper,'Fixed brake caliper',s*.104,r*.145,r*.43,.065,r*.225,r*.148);
      block.rotation.x=-.16;
      const cap=mesh(rolling,new T.CylinderGeometry(.19*r,.19*r,.038,16),rim,'Hub',s*.131);
      cap.rotation.z=Math.PI/2;
    }
  }
  const wheel = mesh(body,new T.TorusGeometry(.135,.016,8,28),dark,'SteeringWheel',-.35,belt+.083,front-.36);
  wheel.rotation.x=-.28;
  box(body, dark, 'Splitter',0,.25,l-.11,1.46,.053,.26);
  box(body,dark,'Diffuser',0,.29,-l+.092,1.39,.105,.25);
  box(body,dark,'Plate bezel',0,.48,-l-.009,.473,.139,.027);
  for(const side of [-1,1]){
    const y=helix?.489:.534;
    const point=(x,h)=>new T.Vector3(side*x,h,shell.frontDepth(side*x,h)+.023);
    const curve=new T.CatmullRomCurve3([point(.584,y),point(.718,y+.04),point(.807,y+.059)]);
    mesh(body,new T.TubeGeometry(curve,14,.012,7),helix?dark:chrome,'Bumper sweep');
    for(let j=0;j<3;j++){
      const x=side*(.616+j*.066);
      box(body,dark,'Intake rib',x,y-.042,shell.frontDepth(x,y)+.019,.033,.067,.019).rotation.z=side*.33;
    }
    box(body,brake,'Rear reflector',side*.641,.397,shell.rearDepth(.641,.397)-.019,.142,.016,.016);
  }
  const crest=mesh(body,new T.TorusGeometry(.036,.005,7,28),chrome,'Trunk emblem',0,helix?.563:.62,-l-.005);
  crest.scale.x=1.34;
  buildPremiumDetails(body,spec,shell,{paint,dark,chrome,head,brake,reverse,indicators,box,oval,mesh});
  combineStaticBody(body);
  return car;
}
