import { conePosition } from './course-path.js';
import { trafficCarIds } from './cars.js';
import * as T from 'three';
import { baySize, lotHalfDepth, surfaceHeight, surfaceSlope, roadHeight, roadSlope, tollArmOffset, tollWait } from './levels.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function studioReflection(renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  // Studio strip lights add long, continuous highlights across curved panels.
  for(const s of [-1,1]){
    const strip=new T.MeshBasicMaterial({color:new T.Color(5.5,6.2,7.2)});
    const high=new T.Mesh(new T.BoxGeometry(.14,.63,13),strip);
    high.position.set(s*6,6.25,0);room.add(high);
    const soft=new T.Mesh(new T.BoxGeometry(1.32,.08,11),strip);
    soft.position.set(s*3.1,10,0);room.add(soft);
  }
  const target = pmrem.fromScene(room, .018);
  room.dispose();
  pmrem.dispose();
  return target;
}

const rand = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

const textureLoader = new T.TextureLoader();
let concreteTexture;
export function loadConcreteTexture() {
  if (!concreteTexture) {
    const url=new URL('textures/concrete.webp',document.baseURI).href;
    concreteTexture=textureLoader.loadAsync(url).then((texture)=>{
      texture.wrapS=texture.wrapT=T.RepeatWrapping;
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=8;
      return texture;
    }).catch((error)=>{concreteTexture=undefined;throw error;});
  }
  return concreteTexture;
}

const mat = (color, roughness = .76, metalness = 0, extra = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const cube = new T.BoxGeometry();
function box(root, material, x,y,z,w,h,d) {
  const mesh = new T.Mesh(cube, material);
  mesh.position.set(x,y,z); mesh.scale.set(w,h,d);
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}
const line = (root, material,x,z,w,d,y=.008) => box(root,material,x,y,z,w,.013,d);

function batchBoxes(parent) {
  const buckets = new Map();
  for (const part of parent.children) {
    if (part.geometry !== cube) continue;
    const key = part.material.uuid + part.castShadow;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(part);
  }
  for (const parts of buckets.values()) {
    if (parts.length < 3) continue;
    const batch = new T.InstancedMesh(cube, parts[0].material, parts.length);
    batch.castShadow = parts[0].castShadow;
    batch.receiveShadow = true;
    parts.forEach((part, index)=>{
      part.updateMatrix();
      batch.setMatrixAt(index, part.matrix);
      part.removeFromParent();
    });
    parent.add(batch);
  }
}

function yardFinish() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  const noise=rand(2026);
  ctx.fillStyle='#bdb19b';
  ctx.fillRect(0,0,512,512);
  for(let z=0;z<4;z++) for(let x=0;x<4;x++) {
    const tone=231+Math.floor(noise()*13);
    ctx.fillStyle=`rgb(${tone},${tone-3},${tone-12})`;
    ctx.fillRect(x*128+1,z*128+1,126,126);
    ctx.fillStyle='#ffffff95';
    ctx.fillRect(x*128+2,z*128+2,124,1);
    ctx.fillRect(x*128+2,z*128+3,1,123);
  }
  for(let i=0;i<6200;i++) {
    ctx.fillStyle=i%2?'#98897114':'#ffffff46';
    ctx.fillRect(noise()*512,noise()*512,1+noise()*2,1+noise()*2);
  }
  // Irregular track pairs and stains vary across several bays.
  for(let i=0;i<24;i++) {
    const x=noise()*512, y=noise()*512;
    ctx.fillStyle='#2d2b2920';
    ctx.beginPath();ctx.ellipse(x,y,noise()*11,noise()*4,noise()*3,0,Math.PI*2);ctx.fill();
  }
  for(const delta of [0,55]){
    ctx.strokeStyle='#30363719';ctx.lineWidth=6;
    ctx.beginPath();ctx.moveTo(130+delta,28);ctx.bezierCurveTo(112+delta,209,163+delta,282,315+delta,311);ctx.stroke();
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

function bridgeFinish() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  const noise=rand(73);
  ctx.fillStyle='#713f24';
  ctx.fillRect(0,0,256,256);
  for(let row=0;row<4;row++) for(let col=0;col<2;col++) {
    const x=col*128,z=row*64;
    ctx.fillStyle=(row+col)%3===0?'#c27339':'#b56934';
    ctx.fillRect(x+2,z+2,124,60);
    ctx.fillStyle='#dc9d5b';
    ctx.fillRect(x+3,z+3,122,2);
    for(let rib=0;rib<5;rib++) {
      const p=x+9+rib*24;
      ctx.fillStyle='#4e3024';
      ctx.fillRect(p,z+17,16,5);
      ctx.fillRect(p+3,z+36,16,5);
      ctx.fillStyle='#e5ab66';
      ctx.fillRect(p,z+16,16,2);
      ctx.fillRect(p+3,z+35,16,2);
    }
  }
  for(let i=0;i<4600;i++) {
    ctx.fillStyle=i%2?'#35292334':'#edc18a3c';
    ctx.fillRect(noise()*256,noise()*256,1+noise()*5,1);
  }
  // Irregular track pairs and stains vary across several bays.
  for(let i=0;i<24;i++) {
    const x=noise()*512, y=noise()*512;
    ctx.fillStyle='#2d2b2920';
    ctx.beginPath();ctx.ellipse(x,y,noise()*11,noise()*4,noise()*3,0,Math.PI*2);ctx.fill();
  }
  for(const delta of [0,55]){
    ctx.strokeStyle='#30363719';ctx.lineWidth=6;
    ctx.beginPath();ctx.moveTo(130+delta,28);ctx.bezierCurveTo(112+delta,209,163+delta,282,315+delta,311);ctx.stroke();
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

function bridgeDeck(root,level,bridge,obstacles,shadows,plateMap) {
  const {x,z,dx,dz,width,length}=bridge;
  const angle=Math.atan2(dx,dz);
  const group=new T.Group();
  root.add(group);
  const deck=mat(0xffe6cb,.54,.24,{map:plateMap});
  const steel=mat(0x313238,.48,.36);
  const concrete=mat(0x444140,.73);
  const stripe=mat(0xfac54c,.65);
  const pitchAt=(px,pz)=>-Math.atan(roadSlope(level,px,pz,dx,dz,.25));
  const at=(along,side)=>[x+dx*along+dz*side,z+dz*along-dx*side];
  const geometry=new T.PlaneGeometry(width,length,4,Math.ceil(length/.20));
  geometry.rotateX(-Math.PI/2);
  const vertices=geometry.attributes.position, uv=geometry.attributes.uv;
  for(let i=0;i<vertices.count;i++) {
    const along=vertices.getZ(i)+length/2,side=vertices.getX(i);
    const [px,pz]=at(along,side);
    vertices.setXYZ(i,px,roadHeight(level,px,pz)+.012,pz);
    uv.setXY(i,(side+width/2)/1.58,along/1.28);
  }
  geometry.computeVertexNormals();
  const paving=new T.Mesh(geometry,deck);
  paving.receiveShadow=true; group.add(paving);
  const count=Math.ceil(length/.65), size=length/count;
  for(const side of [-1,1]) {
    const offset=side*(width/2-.08);
    const [ox,oz]=at(length/2,offset);
    obstacles.push({x:ox,z:oz,angle,w:.18,d:length,rail:{side:side>0?'left':'right',label:bridge.label}});
    for(let i=0;i<count;i++) {
      const [px,pz]=at((i+.5)*size,offset);
      const height=roadHeight(level,px,pz);
      for(const [material,y,h,w] of [[concrete,-.12,.24,.19],[i%2?stripe:steel,.035,.08,.18],[steel,.43,.095,.12]]) {
        const rail=box(group,material,px,height+y,pz,w,h,size+.02);
        rail.rotation.set(pitchAt(px,pz),angle,0,'YXZ'); rail.castShadow=shadows;
      }
      if(i%3===0) {
        const [postX,postZ]=at(i*size,offset);
        const post=box(group,steel,postX,roadHeight(level,postX,postZ)+.19,postZ,.10,.47,.10);
        post.rotation.y=angle; post.castShadow=shadows;
      }
    }
  }
  for(const fraction of [.36,.64]) {
    for(const offset of [-width*.34,width*.34]) {
      const [px,pz]=at(fraction*length,offset);
      const base=surfaceHeight(level,pz);
      const clearance=roadHeight(level,px,pz)-base;
      const support=box(group,steel,px,base+clearance/2-.07,pz,.55,clearance,.58);
      support.rotation.y=angle; support.castShadow=shadows;
    }
  }
  batchBoxes(group);
}

function bridgeTurnMarkers(root,level,yellow,black) {
  for(const {bridge,exit,side} of level.bridgeTurns??[]) {
    const angle=Math.atan2(bridge.dx,bridge.dz);
    for(const along of [-2.7,-1.65,-.55]) {
      const x=exit.x+bridge.dx*along,z=exit.z+bridge.dz*along;
      const stripe=line(root,black,x,z,2.25,.34,.031+roadHeight(level,x,z));
      stripe.rotation.y=angle;
      stripe.userData.onRoad=true;
      for(const offset of [-.68,0,.68]) {
        const px=x+bridge.dz*offset,pz=z-bridge.dx*offset;
        const arrow=line(root,yellow,px,pz,.48,.11,.048+roadHeight(level,px,pz));
        arrow.rotation.y=angle+side*.58;
        arrow.userData.onRoad=true;
      }
    }
    const outside=bridge.width/2+.32;
    const x=exit.x-bridge.dz*side*outside,z=exit.z+bridge.dx*side*outside;
    const y=roadHeight(level,x,z);
    const board=sign(root,side>0?'LEFT TURN':'RIGHT TURN','BRAKE BEFORE THE EXIT',x,y+1.65,z,angle+Math.PI,2.1);
    board.userData.onRoad=true;
    const post=box(root,black,x,y+.76,z,.08,1.52,.08);
    post.userData.onRoad=true;
  }
}

function speedBreakers(root,level,yellow,black) {
  if(!level.breakers) return;
  const group=new T.Group();
  root.add(group);
  for(const bump of level.breakers) {
    const sine=Math.sin(bump.angle), cosine=Math.cos(bump.angle);
    const count=Math.ceil(bump.w/.38), tile=bump.w/count;
    for(let i=0;i<count;i++) {
      const side=(i+.5)*tile-bump.w/2;
      const x=bump.x+cosine*side,z=bump.z-sine*side;
      const height=roadHeight(level,x,z);
      const pitch=-Math.atan(roadSlope(level,x,z,sine,cosine,.25));
      const roll=Math.atan(roadSlope(level,x,z,cosine,-sine,.25));
      const base=box(group,black,x,height+bump.height*.28,z,tile+.005,bump.height*.54,bump.d);
      const cap=box(group,i%2?black:yellow,x,height+bump.height*.74,z,tile+.005,bump.height*.52,bump.d*.65);
      base.rotation.set(pitch,bump.angle,roll,'YXZ');
      cap.rotation.copy(base.rotation);
    }
  }
  batchBoxes(group);
}

function paintSign(canvas,label,sub) {
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#102633'; ctx.fillRect(0,0,768,192);
  ctx.fillStyle='#3ed3d7'; ctx.fillRect(0,0,11,192);
  ctx.fillStyle='#e8f2f4'; ctx.font='bold 68px system-ui'; ctx.fillText(label,42,90,683);
  ctx.fillStyle='#a5c6cc'; ctx.font='30px system-ui'; ctx.fillText(sub,45,141,677);
}

function sign(root, label, sub, x,y,z, angle = 0, width = 3.6) {
  const canvas = document.createElement('canvas');
  canvas.width=768; canvas.height=192;
  paintSign(canvas,label,sub);
  const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,width/4),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
  mesh.position.set(x,y,z); mesh.rotation.y=angle; root.add(mesh);
  return mesh;
}

function courseLandmarks(root,level,obstacle,accent,concrete,trim,glazing) {
  const theme=level.theme;
  const [sx,,heading]=level.start;
  const [bx,bz]=level.bay;
  const approach=heading+Math.PI;
  const group=new T.Group();
  root.add(group);
  group.userData.onRoad=true;
  const halfDepth=level.halfDepth??lotHalfDepth;
  const backdropZ=(halfDepth+1.2)*(Math.cos(approach)>0?1:-1);
  const facing=backdropZ>0?Math.PI:0;
  const base=surfaceHeight(level,backdropZ);
  const dark=mat(0x273542,.76);
  const light=mat(level.accent,.44,.08,{emissive:level.accent,emissiveIntensity:.65});
  const localBox=(material,x,y,w,h,d=1,z=backdropZ)=>box(group,material,x,base+y,z,w,h,d);
  const billboard=(label,sub,x,y,width)=>sign(group,label,sub,x,base+y,backdropZ-Math.sign(backdropZ)*.88,facing,width);
  billboard(level.landmark.toUpperCase(),level.name.toUpperCase(),sx,3.15,4.6);

  if(theme==='roof') {
    for(let i=0;i<12;i++) {
      const x=(i-5.5)*5.7,h=4+(i*7)%15;
      localBox(dark,x,h/2,4.6,h,4.1,backdropZ*1.42);
      for(let y=1.3;y<h;y+=2) localBox(light,x,y,3.5,.15,.05,backdropZ*1.42-Math.sign(backdropZ)*2.07);
    }
    for(const x of [-13,13]) localBox(accent,x,.75,1.7,.25,3.1);
  } else if(theme==='market'||theme==='plaza') {
    for(const x of [-12,-6,0,6,12]) {
      localBox(glazing,x,1.37,4.8,2.65,.28);
      for(let stripe=0;stripe<8;stripe++) localBox(stripe%2?accent:concrete,x+(stripe-3.5)*.65,2.75,.65,.24,1.7);
      localBox(trim,x,.25,4.95,.25,.54);
    }
    if(theme==='plaza') localBox(concrete,0,1.75,2.2,3.5,2.2,backdropZ*1.14);
  } else if(theme==='ferry'||theme==='canal'||theme==='containers') {
    const water=mat(0x234758,.34,.44);
    localBox(water,0,-.01,62,.08,10,backdropZ*1.24);
    if(theme==='ferry') {
      localBox(dark,1,.42,19,.82,3.9,backdropZ*1.26);
      localBox(concrete,1,1.20,17,1.24,3.1,backdropZ*1.26);
      localBox(accent,1,1.81,14,.28,2.55,backdropZ*1.26);
      for(let i=-5;i<=5;i++) localBox(glazing,1+i*1.2,1.43,.74,.38,.05,backdropZ*1.26-Math.sign(backdropZ)*1.57);
    } else if(theme==='containers') {
      for(const x of [-13,-6,1,8,15]) for(let tier=0;tier<(x===1?1:2);tier++) {
        const z=backdropZ*1.07,y=1.12+tier*2.26;
        localBox(tier?dark:accent,x,y,6.65,2.20,2.08,z);
        for(let i=-6;i<=6;i++) localBox(trim,x+i*.49,y,.05,1.98,.06,z-Math.sign(z)*1.05);
      }
      for(const x of [-12,12]) {
        localBox(trim,x,3.25,.23,6.5,.23);
        localBox(light,x,6.49,1.75,.23,.55);
      }
    } else {
      for(const x of [-12,-6,0,6,12]) {
        localBox(concrete,x,.57,.34,1.16,.43);
        localBox(light,x,1.18,.23,.17,.30);
      }
    }
  } else if(theme==='terminal'||theme==='runway') {
    localBox(glazing,0,1.88,27,3.72,.34,backdropZ*1.09);
    localBox(accent,0,3.95,27,.24,2.8,backdropZ*1.04);
    for(const x of [-12,-6,0,6,12]) {
      localBox(trim,x,1.93,.21,3.86,.22);
      billboard(String(Math.round((x+12)/6)+1).padStart(2,'0'),'PICKUP',x,2.36,1.18);
    }
    if(theme==='runway') for(let i=0;i<15;i++) localBox(light,(i-7)*2.4,.10,.24,.17,.24,backdropZ*1.20);
  } else if(theme==='dock') {
    for(const [i,x] of [-9,0,9].entries()) {
      localBox(trim,x,1.48,4.25,2.95,.45);
      for(let row=1;row<11;row++) localBox(accent,x,row*.25,4.04,.045,.04,backdropZ-Math.sign(backdropZ)*.25);
      billboard(`0${i+1}`,'LOADING',x,2.95,1.3);
    }
  } else {
    for(const x of [-13,-7,7,13]) {
      localBox(concrete,x,1.36,.63,2.72,.64);
      localBox(accent,x,.82,.67,.27,.68);
      if(theme==='night') localBox(light,x,2.85,1.6,.11,.43);
    }
  }

  // Place solid scenery only where the route's swept lane and the setup area are clear.
  const samples=level.course?.samples;
  if(!samples) return;
  if(level.name==='Lower Switchback') {
    obstacle(concrete,3.5,-2.2,2.30,5.8,.46);
    for(const side of [-1,1]) box(root,accent,3.5+side*1.02,.47,-2.2,.15,.08,5.8);
  }
  if(theme==='canal'||theme==='ferry'||theme==='runway') {
    const roadEdge=theme==='runway'?light:mat(0x3c6a77,.49,.24);
    for(const x of [-15.25,15.25]) for(let z=5-halfDepth;z<=halfDepth-5;z+=2) {
      line(root,roadEdge,x,z,theme==='runway'?.19:.65,theme==='runway'?.24:1.68,.04);
    }
  }
  if(['market','plaza','containers','pillars','islands','night','canal','garage','dock'].includes(theme)) {
    const tall=theme==='pillars'||theme==='containers'||theme==='dock';
    const fractions=theme==='islands'?[.22,.40,.59,.75]:[.24,.51,.70];
    for(const [i,fraction] of fractions.entries()) {
      const point=samples.find(({distance})=>distance>=level.course.length*fraction);
      const direction=i%2===0?1:-1;
      const width=theme==='containers'?1.8:theme==='dock'?1.25:.83;
      for(const side of [direction,-direction]) {
        const offset=point.width/2+width/2+1.15;
        const x=point.x+point.dz*side*offset,z=point.z-point.dx*side*offset;
        if(Math.abs(z-level.serviceLane)<width/2+1.7||Math.abs(x)>14.2||Math.abs(z)>halfDepth-2.8||Math.hypot(x-bx,z-bz)<6||
          (level.pullUp&&Math.hypot(x-level.pullUp[0],z-level.pullUp[1])<5)||
          samples.some((p)=>Math.hypot(p.x-x,p.z-z)<2.15+width/2)) continue;
        obstacle(tall?trim:concrete,x,z,width,width,tall?2.8:.37);
        box(root,accent,x,tall?.79:.37,z,width+.025,.13,width+.025);
        if(theme==='market') {
          for(const delta of [-.55,.55]) box(root,trim,x+delta,.48,z,.07,.89,1.30);
          box(root,accent,x,.93,z,1.20,.09,1.38);
        } else if(theme==='containers') {
          box(root,trim,x,2.90,z,width+.06,.21,width+.08);
          for(let rib=-3;rib<=3;rib++) box(root,accent,x+rib*.22,1.68,z-width/2-.018,.036,1.85,.035);
          if(i===1) {
            const mirror=new T.Mesh(new T.SphereGeometry(.37,24,12),mat(0xc7d3df,.11,.86));
            mirror.position.set(x,2.53+surfaceHeight(level,z),z-width/2-.17);
            mirror.scale.z=.26;
            mirror.userData.onRoad=true;
            root.add(mirror);
          }
        } else if(theme==='canal'||theme==='night') {
          box(root,light,x,.63,z,.19,.26,.19);
        }
        break;
      }
    }
  }
}

function exteriorSky(level) {
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=384;
  const ctx=canvas.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,canvas.height);
  const dusk=level.type==='mall'||level.type==='roof', rain=level.type==='city';
  sky.addColorStop(0,dusk?'#485781':rain?'#53697b':'#23639a');
  sky.addColorStop(.48,dusk?'#f7c19b':rain?'#aebabc':'#d0e6f0');
  sky.addColorStop(.58,dusk?'#d4a08a':rain?'#707f86':'#b3bfbc');
  sky.addColorStop(1,'#474b50');
  ctx.fillStyle=sky; ctx.fillRect(0,0,canvas.width,canvas.height);
  const cloud=ctx.getImageData(0,0,canvas.width,canvas.height);
  const w=canvas.width;
  // Periodic bands keep the horizon seamless as the camera moves.
  for (let y=13; y<183; y++) for (let x=0;x<w;x++) {
    const a=x/w*Math.PI*2, b=y/183*Math.PI;
    const wave=Math.sin(a*3+Math.sin(b*11)*.55)+
      .6*Math.sin(a*7+b*9)+.43*Math.cos(a*11-b*16)+.24*Math.sin(a*21+b*29);
    const weight=Math.max(0,wave-(rain?.15:.48))*Math.sin(Math.PI*y/183)**.7;
    const i=(y*w+x)*4;
    const magnitude=(dusk?48:rain?25:67)*weight;
    cloud.data[i]+=magnitude; cloud.data[i+1]+=magnitude*(dusk?.81:1); cloud.data[i+2]+=magnitude*(dusk?.71:1);
  }
  ctx.putImageData(cloud,0,0);
  if(!rain) {
    const x=dusk?495:182,y=dusk?170:96,r=dusk?88:63;
    const sun=ctx.createRadialGradient(x,y,0,x,y,r);
    sun.addColorStop(0,'#fff9df'); sun.addColorStop(.075,'#fff5dbe0');
    sun.addColorStop(.19,dusk?'#ffcb8c61':'#ffefcb48'); sun.addColorStop(1,'#ffffff00');
    ctx.fillStyle=sun; ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace; map.mapping=T.EquirectangularReflectionMapping;
  return map;
}

function pool(root, x,z,width,length,color) {
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'), grad=ctx.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,'#ffffff70'); grad.addColorStop(.45,'#ffffff25'); grad.addColorStop(1,'#ffffff00');
  ctx.fillStyle=grad; ctx.fillRect(0,0,64,64);
  const mesh=new T.Mesh(new T.PlaneGeometry(width,length),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,color, blending:T.AdditiveBlending,
  }));
  mesh.rotation.x=-Math.PI/2; mesh.position.set(x,.016,z); root.add(mesh);
  return mesh;
}

export function makeWorld(scene, level, quality, concreteTexture) {
  const root = new T.Group(); scene.add(root);
  const halfDepth=level.halfDepth??lotHalfDepth;
  const extension=halfDepth-lotHalfDepth;
  const endRow=[3-halfDepth,halfDepth-3];
  const roof = new T.Group();
  root.add(roof);
  const midnight = level.type === 'night';
  const underground = level.type === 'garage' || midnight;
  const backdrop=underground ? null : exteriorSky(level);
  scene.background=backdrop??new T.Color(level.sky);
  scene.environment=backdrop??scene.userData.studioEnvironment;
  const fog=level.weather==='Fog',sunset=level.weather==='Sunset';
  scene.fog = new T.FogExp2(fog?0xb9c9d1:level.sky,fog?.043:level.weather==='Heavy rain'?.031:underground?.022:.013);
  scene.environmentIntensity = underground ? .60 : .86;
  const fill=new T.HemisphereLight(level.sky,0x514b43,midnight ? .79 : underground ? 1.25 : 2.4);
  root.add(fill);
  const main=new T.DirectionalLight(sunset?0xffb77d:level.sun, fog?1.55:midnight ? 1.25 : underground ? 1.32 : 3);
  main.position.set(-17,sunset?13:27,9); root.add(main);
  const shadows = quality !== 'Low';
  main.castShadow=shadows;
  const size=quality==='High'?2048:1024;
  main.shadow.mapSize.set(size,size);
  Object.assign(main.shadow.camera,{left:-25,right:25,top:25+extension,bottom:-25-extension,near:.5,far:100+extension});
  main.shadow.bias=-.00036; main.shadow.normalBias=.018;
  const groundDepth=Math.max(84,halfDepth*2+24);
  const stone=concreteTexture.clone();
  stone.repeat.set(3,1);
  const yard=yardFinish();
  yard.repeat.set(84/14,groundDepth/14);
  const surface=mat(midnight?0x666e79:level.wet?0x74818a:underground?0x77818a:0xa6a9a7,level.wet?.24:.69,.02,{map:yard});
  const ground=new T.PlaneGeometry(84,groundDepth,1,level.grade?Math.ceil(groundDepth*2):1);
  ground.rotateX(-Math.PI/2);
  const vertices=ground.attributes.position;
  for(let i=0;i<vertices.count;i++) vertices.setY(i,surfaceHeight(level,vertices.getZ(i)));
  ground.computeVertexNormals();
  const floor=new T.Mesh(ground,surface);
  floor.receiveShadow=true; root.add(floor);
  const concrete=mat(0x889298,.83,.02,{map:stone});
  const wall=mat(0x67747b,.85,.05,{map:stone});
  const trim=mat(0x252e35,.54,.16);
  const yellow=mat(0xe3b24a,.88);
  const white=mat(0xc4c9c7,.94);
  const routePaint=mat(0x575044,.81);
  const blue=mat(0x278a8e,.8);
  const teal = mat(level.accent,.44,.05,{emissive:level.accent,emissiveIntensity:.65});
  const fluorescent=mat(0xe0edee,.25,.1,{emissive:0xc1e9ff,emissiveIntensity:2.4});
  const glazing=mat(0x334b5d,.28,.48);
  const black=mat(0x252a2c);
  const obstacles=[];
  function obstacle(material, x,z,w,d,h=1, y=h/2) {
    const mesh=box(root,material,x,y,z,w,h,d);
    mesh.castShadow=shadows;
    mesh.userData.fixedTop=underground&&h>=3.5&&w<1&&d<1;
    obstacles.push({x,z,w,d,angle:0});
    return mesh;
  }
  for (const x of [-16,16]) {
    if(level.crossing) {
      // Leave real openings for the two moving traffic lanes.
      for(const [start,end] of [[-halfDepth,1.62],[7.76,halfDepth]])obstacle(concrete,x,(start+end)/2,.45,end-start,3.5);
      box(root,trim,x,3.1,4.69,.47,.8,6.14);
      obstacles.push({x,z:4.69,w:.45,d:6.14,angle:0});
      box(root,black,x*1.45,1.5,4.69,.3,4,12);
    } else if(level.serviceLane!==undefined){
      const lane=level.serviceLane;
      for(const [start,end] of [[-halfDepth,lane-1.75],[lane+1.75,halfDepth]])obstacle(concrete,x,(start+end)/2,.45,end-start,.53);
      obstacles.push({x,z:lane,w:.45,d:3.5,angle:0});
    } else obstacle(concrete,x,0,.45,halfDepth*2,underground ? 3.5 : .53);
  }
  for (const z of [-halfDepth,halfDepth]) obstacle(concrete,0,z,32,.5,underground ? 3.5 : .49);
  for (let x=-12;x<=12;x+=3) {
    for (const z of [3-halfDepth,halfDepth-5]) {
      line(root,white,x,z,.075,4.65);
      line(root,white,x+1.2,z+(z<0?2.28:-2.28),2.43,.065);
    }
  }
  for (let z=-11-extension;z<=15+extension;z+=4) line(root,white,-4.8,z,.069,1.63);
  for (const x of [-14.1,14.1]) line(root,yellow,x,0,.09,38+extension*2);
  if(level.serviceLane!==undefined){
    for(const side of [-1,1]){
      const z=level.serviceLane+side*1.58;
      for(let x=-19;x<=19;x+=1.4)line(root,yellow,x,z,.91,.12,.032);
    }
  }
  const arrow=new T.Shape();
  arrow.moveTo(-.065,-.75); arrow.lineTo(.065,-.75); arrow.lineTo(.065,.38);
  arrow.lineTo(.36,.14); arrow.lineTo(0,.78); arrow.lineTo(-.36,.14); arrow.lineTo(-.065,.38); arrow.closePath();
  const arrowGeometry=new T.ShapeGeometry(arrow);
  if(!level.course) for (const [x,z] of [[-2.4,8],[-2.4,-6],[10.8,8],[10.8,-6]]) {
    const marker=new T.Mesh(arrowGeometry,routePaint); marker.rotation.x=-Math.PI/2;
    marker.position.set(x,.012,z); root.add(marker);
  }
  for (let i=0;i<6;i++) line(root,white,-12+i*.61,13,.36,2.2);
  for (let i=0;i<11;i++) line(root,i%2?yellow:black,-13+i*.25,-2,.24,.39,.032);
  const bump = box(root,black,-11.75,.023,-2,2.8,.07,.41); bump.receiveShadow=true;
  if (underground) {
    const vent=mat(0x2b3540,.45,.4);
    for(const x of [-10,10]) {
      box(root,vent,x,2.84,-21.66-extension,3.6,.81,.13);
      for(let i=0;i<7;i++) box(root,concrete,x,2.52+i*.10,-21.57-extension,3.49,.037,.075);
      box(roof,vent,x*.53,3.72,0,.52,.29,halfDepth*2);
      box(roof,yellow,x*.53,3.568,0,.046,.014,halfDepth*2);
    }
    for(let i=0;i<9;i++) {
      const label=sign(root,'A'+String(i+1).padStart(2,'0'),'PARKING',-11.14+i*2.93,.022,5.93-halfDepth,0,1.67);
      label.rotation.x=-Math.PI/2;
    }
    const ceiling=box(roof,wall,0,4.15,0,32,.45,45+extension*2);
    ceiling.receiveShadow=true;
    const beams=extension?Array.from({length:Math.ceil(halfDepth/4)},(_,i)=>3-halfDepth+i*8):[-19,-11,-3,5,13,19];
    for (const z of beams) {
      box(roof,wall,0,3.64,z,32,.27,.43);
      const pipe=box(roof,mat(0x5d342b,.55,.35),0,3.49,z+.36,32,.09,.095);
      pipe.castShadow=false;
      for (const x of [-13.4,-6.8,8.8,13.4]) {
        if (x === 8.8 && z === -3 || level.crossing&&z===5) continue;
        if(extension&&(Math.hypot(x-level.bay[0],z-level.bay[1])<4.5||
          (level.pullUp&&Math.hypot(x-level.pullUp[0],z-level.pullUp[1])<4))) continue;
        if(level.course?.samples.some((p)=>Math.hypot(p.x-x,p.z-z)<level.course.width/2+(level.bridges?1.65:.8))) continue;
        obstacle(concrete,x,z,.65,.67,3.6);
        box(root,trim,x,.33,z,.68,.65,.70);
        box(root,yellow,x,.73,z,.69,.17,.71);
        box(root,trim,x,1.01,z,.68,.08,.70);
      }
      for (const x of [-10,0,10]) {
        box(roof,trim,x,3.53,z+.64,2.17,.11,.22);
        box(roof,fluorescent,x,3.46,z+.64,2.04,.035,.13);
        pool(root,x,z+.64,5.7,5,midnight && x===10 ? 0xef9e67 : 0x56869e);
      }
    }
    box(root,blue,0,1.06,-21.72-extension,31,.26,.025);
    box(root,blue,-15.72,1.06,0,.025,.26,43+extension*2);
    sign(root,level.replaceTraffic?level.name.toUpperCase():midnight?'P   MIDNIGHT':'P   METRO',midnight?'LOWER LEVEL    •    EXIT  →':'LEVEL 02     •     EXIT  →',-1,2.79,-21.72-extension,0,6);
    sign(root,midnight?'B2':'02','PARKING DECK',-6.8,2.42,-2.65,0,1.55);
    sign(root,'EXIT  →','KEEP CLEAR',8,2.48,-10.67,0,2.8);
  } else {
    const rng=rand(8);
    const facade=mat(level.type==='mall' ? 0x9e8f7f : 0x647683,.76,.08,{map:stone});
    for (let i=0;i<6;i++) {
      const x=(i-2.5)*8.4;
      const h=level.type==='airport' ? 5.8 : level.type==='mall' ? 6.6 : 8+rng()*13;
      box(root,facade,x,h/2,-28-extension,8.1,h,8);
      box(root,trim,x,h,-28-extension,8.3,.23,8.1);
      for (let y=2;y<h-.50;y+=2.1) {
        box(root,glazing,x,y,-23.96-extension,7.72,1.28,.16);
        for (let pane=-3;pane<=3;pane++) box(root,trim,x+pane*1.03,y,-23.86-extension,.065,1.31,.09);
      }
      box(root,concrete,x,.15,-23.8-extension,8.35,.3,2.4);
    }
    sign(root,level.replaceTraffic?level.name.toUpperCase():level.type==='airport'?'TERMINAL W':level.type==='mall'?'MARKET PLAZA':'HARBOR AVE', 'PARKING   →',2.8,4.1,-23.75-extension,0,6);
    const poleGeo=new T.CylinderGeometry(.048,.08,4.8,10);
    for (const x of [-12,12]) for (const z of [-13-extension,0,13+extension]) {
      if(Math.abs(z-level.serviceLane)<1.9)continue;
      const pole=new T.Mesh(poleGeo,trim); pole.position.set(x,2.4,z); root.add(pole);
      box(root,concrete,x,.15,z,.54,.30,.54);
      box(root,trim,x*.96,4.79,z,1.32,.08,.22);
      box(root,fluorescent,x*.95,4.74,z,.63,.025,.14);
      if (level.wet || level.type==='mall') pool(root,x*.90,z,9,9,0xb7d8ff);
    }
    for (const x of [-13,13]) for (const z of endRow) obstacle(concrete,x,z,3.8,1.2,.32);
  }
  sign(root,'P','VISITOR PARKING',12.5,1.62,-11.45,0,1.45);
  box(root,trim,12.5,.68,-11.53,.063,1.35,.063);
  courseLandmarks(root,level,obstacle,teal,concrete,trim,glazing);
  let tollArm, tollSign, stopSignal;
  if (level.course) {
    const {samples,length}=level.course;
    const cones=[];
    const tollGate=level.gates[level.tollGate];
    const tollDistance=tollGate&&samples.find(({x,z})=>x===tollGate[0]&&z===tollGate[1]).distance;
    const tollPassage=tollGate?samples.filter(({distance})=>distance>=tollDistance-5&&distance<=tollDistance+10):[];
    function coneAt(x,z) {
      if(Math.abs(z-level.serviceLane)<1.55)return;
      if(tollPassage.some((point)=>Math.hypot(x-point.x,z-point.z)<2.6)) return;
      if(cones.some(([cx,cz])=>(cx-x)**2+(cz-z)**2<.27**2)) return;
      cones.push([x,z]);
      obstacles.push({x,z,w:.44,d:.44,angle:0,cone:true});
    }
    let nextCone=0, nextArrow=4;
    for(const [index,point] of samples.entries()) {
      if(point.distance>=nextArrow&&point.distance<length-4) {
        const marker=new T.Mesh(arrowGeometry,routePaint);
        marker.rotation.set(-Math.PI/2,Math.atan2(point.dx,point.dz)+Math.PI,0,'YXZ');
        marker.position.set(point.x,.025+roadHeight(level,point.x,point.z),point.z);
        marker.userData.onRoad=true;
        root.add(marker);
        nextArrow+=5.5;
      }
      if(point.distance<nextCone||point.distance>(level.setupDistance??length-3)) continue;
      nextCone+=level.coneSpacing??1.02;
      for(const side of [-1,1]) coneAt(...conePosition(samples,index,point.width,side));
    }
    for(const [index,[x,z,gateWidth,heading]] of level.gates.entries()) {
      const cosine=Math.cos(heading), sine=Math.sin(heading);
      const sampleIndex=samples.findIndex((point)=>point.x===x&&point.z===z);
      for(const side of [-1,1]) coneAt(...conePosition(samples,sampleIndex,gateWidth,side));
      const toll=index===level.tollGate;
      if(index===level.stop?.gate) {
        for(const along of [-1.2,-.6,0]) for(let side=-gateWidth/2+.3;side<gateWidth/2;side+=.55) {
          const px=x+cosine*side+sine*along,pz=z-sine*side+cosine*along;
          const stripe=line(root,white,px,pz,.43,.22,.035+roadHeight(level,px,pz));
          stripe.rotation.y=heading;
          stripe.userData.onRoad=true;
        }
        const px=x+cosine*(gateWidth/2+.8),pz=z-sine*(gateWidth/2+.8);
        sign(root,'STOP',level.stop.label.toUpperCase(),px,1.4,pz,heading+Math.PI,1.35);
        const signal=mat(0xc4332c,.32,0,{emissive:0xd13a29,emissiveIntensity:.95});
        box(root,trim,px,.95,pz,.13,1.9,.13);
        stopSignal=box(root,signal,px,1.91,pz,.24,.22,.24);
        stopSignal.userData.wait=level.stop.seconds;
      }
      for(let side=-gateWidth/2+.38;side<gateWidth/2-.3;side+=.65) {
        const px=x+cosine*side,pz=z-sine*side;
        const dash=line(root,toll?white:teal,px,pz,toll ? .65 : .41,toll ? .23 : .093,.027+roadHeight(level,px,pz));
        dash.rotation.y=heading;
        dash.userData.onRoad=true;
      }
      if(toll) {
        const portal=new T.Group();
        const px=x+sine*tollArmOffset,pz=z+cosine*tollArmOffset;
        const road=roadHeight(level,px,pz);
        portal.position.set(px,road,pz);
        portal.rotation.y=heading;
        portal.userData.onRoad=true;
        root.add(portal);
        const post=gateWidth/2+.34;
        for(const side of [-1,1]) {
          const ground=roadHeight(level,px+cosine*side*post,pz-sine*side*post)-road;
          box(portal,concrete,side*post,ground+.22,0,.66,.44,.85);
          box(portal,trim,side*post,(ground+3.18)/2,0,.32,3.18-ground,.46);
        }
        box(portal,trim,0,3.19,0,2*post+.85,.42,1.35);
        const boothSide=px*cosine-pz*sine>0?-1:1;
        box(portal,glazing,boothSide*(post+.66),1.01,0,1.18,2.30,1.52);
        box(portal,trim,boothSide*(post+.66),2.23,0,1.32,.17,1.67);
        tollSign=sign(portal,`WAIT FOR ${tollWait} SECONDS`,`${tollWait} s`,0,3.18,-.70,Math.PI,4.25);
        tollSign.material.side=T.FrontSide;
        // Share the countdown texture across the approach, exit, and overhead faces.
        const exitSign=tollSign.clone();
        exitSign.position.z=.70;
        exitSign.rotation.set(0,0,0);
        const overheadSign=tollSign.clone();
        overheadSign.position.set(0,3.41,0);
        overheadSign.rotation.set(-Math.PI/2,0,Math.PI);
        portal.add(exitSign,overheadSign);
        tollArm=new T.Group();
        tollArm.position.set(-post,1.08,-.37);
        portal.add(tollArm);
        const red=mat(0xe22b36,.42);
        const span=2*post-.12;
        for(let segment=0;segment<9;segment++) {
          box(tollArm,segment%2?white:red,span*(segment+.5)/9,0,0,span/9,.14,.14);
        }
      }
    }
    const orange=mat(0xf56321,.59);
    const reflective=mat(0xeeeae3,.52,0,{emissive:0xe0d9ca,emissiveIntensity:midnight?.37:.14});
    const pieces=[
      [new T.BoxGeometry(.44,.07,.44),black,.035],
      [new T.CylinderGeometry(.046,.171,.63,12),orange,.37],
      [new T.CylinderGeometry(.070,.094,.126,12,1,true),reflective,.542],
      [new T.CylinderGeometry(.103,.129,.117,12,1,true),reflective,.382],
    ];
    const matrix=new T.Matrix4();
    for (const [geometry,material,y] of pieces) {
      const mesh=new T.InstancedMesh(geometry,material,cones.length);
      mesh.castShadow=shadows;
      cones.forEach(([x,z],i)=>mesh.setMatrixAt(i,matrix.makeTranslation(x,y+roadHeight(level,x,z),z)));
      root.add(mesh);
    }
  }
  const bayWidth=level.bayWidth??baySize.width;
  const bayLength=level.bayLength??baySize.length;
  const [bx,bz,a] = level.bay;
  const bay=new T.Group();
  bay.position.set(bx,roadHeight(level,bx,bz),bz);
  bay.rotation.set(-Math.atan(roadSlope(level,bx,bz,Math.sin(a),Math.cos(a))),a,
    Math.atan(roadSlope(level,bx,bz,Math.cos(a),-Math.sin(a))),'YXZ');
  bay.userData.onRoad=true;
  root.add(bay);
  const riser = level.type === 'night' ? 0xffb07a : 0xc5d7dc;
  if (underground) {
    const seam=mat(0x363e45);
    const conduit=mat(0x869aa8,.43,.51);
    const ladder=mat(0xa84330,.58,.32);
    for (let x=-14; x<=14; x+=4.7) {
      box(root,seam,x,1.76,-21.735-extension,.015,3.15,.012);
      line(root,seam,x,-13,.025,17,.013);
    }
    for (const z of [-7,1,9,16]) line(root,seam,0,z,31,.021,.013);
    box(root,conduit,0,2.49,-21.72-extension,31,.038,.045);
    box(root,conduit,0,2.61,-21.72-extension,31,.036,.045);
    box(root,ladder,-13.62,.94,-21.59-extension,.22,.56,.17);
    box(root,ladder,-13.62,1.6,-21.65-extension,.04,.85,.06);
    sign(root,'STAIR 02','PEDESTRIAN EXIT',-11.35,2.15,-21.68-extension,0,2.55);
    const shutter=mat(0x505d64,.68,.16);
    box(root,shutter,12.4,1.30,-21.68-extension,4.52,2.59,.055);
    for(let j=0;j<15;j++) box(root,trim,12.4,.27+j*.154,-21.63-extension,4.52,.018,.026);
    for(const x of [-14.5,14.5]) {
      box(root,fluorescent,x,2.96,-21.62-extension,1.42,.05,.10);
      pool(root,x,3-halfDepth,4.6,6,riser);
    }
  } else {
    const curb=mat(0xa0a39b,.85,.01,{map:stone});
    const sidewalk=mat(0x7a817e,.93,.02,{map:stone});
    for(const x of [-15.3,15.3]) {
      if(level.serviceLane!==undefined)continue;
      box(root,sidewalk,x,.10,0,1.08,.2,42+extension*2);
      box(root,curb,x*.965,.106,0,.17,.21,42+extension*2);
      for(let z=2-halfDepth;z<=halfDepth-2;z+=2.1) line(root,black,x,z,1,.018,.209);
    }
    if(level.type==='mall') {
      const coping=mat(0x5a4b40), warm=mat(0xa5754d,.59,.1,{emissive:0x986337,emissiveIntensity:.37});
      box(root,coping,1,3.32,-22.7-extension,21.4,.19,2.6);
      box(root,warm,1,3.20,-21.41-extension,21.4,.075,.10);
      for(const x of [-8,-2,4,10]) {
        box(root,glazing,x,1.50,-23.86-extension,4.2,2.50,.26);
        box(root,coping,x,1.5,-23.67-extension,.09,2.50,.09);
      }
      for(const x of [-10.9,-9.8,-8.7,8.7,9.8,10.9]) {
        obstacle(yellow,x,-20.8-extension,.15,.15,.86);
        box(root,black,x,.65,-20.8-extension,.158,.12,.158);
      }
    }
    if(level.type==='airport') {
      box(root,concrete,0,5.8,-25-extension,62,.22,3.45);
      box(root,glazing,0,6.68,-24.2-extension,62,1.55,.33);
      box(root,trim,0,7.51,-24.2-extension,62,.15,1.36);
      for(let x=-29;x<30;x+=2.1) box(root,trim,x,6.65,-24-extension,.064,1.58,.12);
      sign(root,'DEPARTURES','W1–W8  •  TERMINAL WEST',-10,2.75,-23.68-extension,0,4.6);
      for(const x of [-12,12]) {
        box(root,concrete,x,.21,-8.5,2.55,.42,1.23);
        box(root,blue,x,1.45,-8.5,.19,2.5,.19);
        box(root,fluorescent,x,2.68,-8.5,.22,.20,.22);
      }
    }
    if(level.type==='city') {
      const red=mat(0xa22630,.38,.15,{emissive:0xff452d,emissiveIntensity:1.1});
      const illuminated=mat(0xa99e78,.47,.23,{emissive:0xba9869,emissiveIntensity:.42});
      for(let i=0;i<16;i++) {
        const x=(i-7.5)*4.7,h=8+((i*19)%17);
        box(root,wall,x,h/2,-36-extension,4.55,h,7.5);
        for(let y=3;y<h;y+=2.45) if((i+Math.round(y))%3) box(root,illuminated,x,y,-32.22-extension,2.7,.43,.025);
      }
      box(root,black,-13.6,2.13,5,.14,4.25,.14);
      box(root,black,-13.6,3.82,5,.36,.91,.27);
      box(root,red,-13.6,4.05,5.15,.145,.142,.038);
      pool(root,-13.6,4.8,2.9,5,0xb24739);
      for(const z of [-9,-7.7,-6.4,-5.1,-3.8]) line(root,white,12.0,z,2.98,.30,.023);
    }
  }
  bay.visible=!level.free;
  const patch=mat(0x257c79,.82,.03,{transparent:true,opacity:.51,depthWrite:false});
  line(bay,patch,0,0,bayWidth-.06,bayLength-.04,.022);
  for (const x of [-bayWidth/2,bayWidth/2]) {
    line(bay,routePaint,x,0,.205,bayLength+.06,.029);
    line(bay,teal,x,0,.11,bayLength+.02,.042);
    for (const end of [-1,1]) {
      line(bay,routePaint,x*.81,end*bayLength/2,.66,.12,.029);
      line(bay,teal,x*.81,end*bayLength/2,.61,.073,.043);
    }
  }
  const signSide=level.gates?-1:1;
  const label=level.maneuver==='dock'?'LOADING DOCK':level.maneuver==='parallel'?'PARALLEL BAY':'TARGET BAY';
  sign(bay,'P',label,0,1.08,signSide*(bayLength/2+.25),level.gates?0:Math.PI,1.52);
  box(bay,trim,0,.48,signSide*(bayLength/2+.27),.062,.96,.056);
  if(level.maneuver==='dock') {
    for(const side of [-1,1]) box(bay,yellow,side*.58,.065,-bayLength/2-.12,.65,.13,.17);
  }
  if(level.maneuver==='curb'||level.maneuver==='parallel') {
    line(bay,white,-bayWidth/2-.18,0,.19,bayLength+.7,.034);
    for(const z of [-bayLength/2-.27,bayLength/2+.27]) line(bay,white,-bayWidth*.32,z,.56,.13,.031);
  }
  if(level.pullUp) {
    const [x,z]=level.pullUp;
    for(const side of [-1,1]) {
      const px=x+Math.cos(a)*side*.82,pz=z-Math.sin(a)*side*.82;
      const mark=line(root,white,px,pz,.10,2.6,.035+roadHeight(level,px,pz));
      mark.rotation.y=a;
      mark.userData.onRoad=true;
    }
  }
  const chevron=new T.Mesh(arrowGeometry,teal);
  chevron.rotation.set(-Math.PI/2,signSide===1?Math.PI:0,0,'YXZ');
  chevron.position.set(0,.046,-signSide*bayLength*.28);
  bay.add(chevron);
  pool(bay,0,0,4.5,7,0x208c80);
  const parked = underground ? [[4,-17,0],[-10,-17,0],[11,-17,Math.PI],[10,17,Math.PI],[-10,17,0]]
    : [[-10,-18,0],[10,-18,Math.PI],[11,16,Math.PI],[-10,17,0],[4,17,0]];
  const traffic=(level.replaceTraffic?[]:parked).map(([x,z,angle],i)=>[x,z,angle,trafficCarIds[[0,1,3,2,4][i]]]);
  traffic.push(...(level.traffic??[]));
  const wetPatches=[];
  if (level.wet) {
    const rng=rand(60);
    const puddle=mat(0x637e97,.12,.61,{transparent:true,opacity:.43,depthWrite:false});
    const geometry=new T.CircleGeometry(1,18);
    for (let i=0;i<47;i++) {
      const mesh=new T.Mesh(geometry,puddle);
      mesh.rotation.x=-Math.PI/2; mesh.position.set((rng()-.5)*29,.017+rng()*.003,(rng()-.5)*(40+extension*2));
      mesh.scale.set(.24+rng()*1.7,.10+rng()*.74,1); root.add(mesh); wetPatches.push(mesh);
    }
  }
  if(level.grade) for(const object of root.children) {
    if(object===floor||object.isLight||object.isInstancedMesh||object.userData.onRoad) continue;
    const z=object.position.z;
    if(object.geometry===cube&&object.scale.z>1&&(object.scale.y<.65||object.scale.x<.65)) {
      const depth=object.scale.z;
      const geometry=new T.BoxGeometry(1,1,1,1,1,Math.ceil(depth/.5));
      const position=geometry.attributes.position;
      for(let i=0;i<position.count;i++) {
        const worldZ=z+position.getZ(i)*depth;
        position.setY(i,position.getY(i)+surfaceHeight(level,worldZ)/object.scale.y);
      }
      geometry.computeVertexNormals();
      object.geometry=geometry;
    } else {
      const rise=surfaceHeight(level,z);
      if(object.userData.fixedTop) {
        object.scale.y-=rise;
        object.position.y+=rise/2;
      } else object.position.y+=rise;
      if(Math.abs(object.rotation.x+Math.PI/2)<.001) object.rotation.x-=Math.atan(surfaceSlope(level,z));
    }
  }
  if(level.bridges?.length) {
    const plateMap=bridgeFinish();
    for(const bridge of level.bridges) bridgeDeck(root,level,bridge,obstacles,shadows,plateMap);
  }
  bridgeTurnMarkers(root,level,yellow,black);
  speedBreakers(root,level,yellow,black);
  batchBoxes(root);
  batchBoxes(roof);
  batchBoxes(bay);
  return { root, roof, backdrop, obstacles, parked:traffic, bay, teal, tollArm, tollSign, stopSignal, bump: {x:-11.75,z:-2,w:2.8,d:.41}, wetPatches };
}

export function updateStopSignal(world,hold) {
  const signal=world.stopSignal;
  if(!signal) return;
  const open=hold>=signal.userData.wait;
  if(signal.userData.open===open) return;
  signal.userData.open=open;
  signal.material.color.setHex(open?0x44d98f:0xc4332c);
  signal.material.emissive.setHex(open?0x45ed97:0xd13a29);
}

export function updateTollGate(world,hold,dt) {
  const {tollArm,tollSign}=world;
  if(!tollArm) return;
  const remaining=Math.ceil(Math.max(0,tollWait-hold)*10)/10;
  const open=remaining===0;
  tollArm.position.y=open?T.MathUtils.damp(tollArm.position.y,2.70,12,dt):1.08;
  if(tollSign.userData.remaining===remaining) return;
  tollSign.userData.remaining=remaining;
  const map=tollSign.material.map;
  paintSign(map.image,open?'GATE OPEN':`WAIT FOR ${tollWait} SECONDS`,open?'DRIVE THROUGH':`${remaining.toFixed(1)} s REMAINING`);
  map.needsUpdate=true;
}

export function makeStudio(scene) {
  const root=new T.Group(); scene.add(root);
  scene.background=new T.Color(0x131b24);
  scene.environment=scene.userData.studioEnvironment;
  scene.fog=new T.FogExp2(0x131b24,.031);
  scene.environmentIntensity=.81;
  root.add(new T.HemisphereLight(0xc9e5ff,0x5c5153,1.15));
  for (const [x,y,z,color,power] of [[-5,8,5,0xe4f2ff,3.0],[3,5,-5,0x79c5df,3.1],[5,2,3,0xffb39c,.8]]) {
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z); root.add(light);
    if(x===-5) {
      light.castShadow=true;
      Object.assign(light.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:1,far:22});
      light.shadow.mapSize.set(1024,1024);
      light.shadow.normalBias=.012;
    }
  }
  const ground=box(root,mat(0x202932,.36,.28),0,-.17,0,70,.2,70); ground.receiveShadow=true;
  const platform=new T.Mesh(new T.CylinderGeometry(4.15,4.25,.19,100),mat(0x1d2a36,.47,.36));
  platform.receiveShadow=true; platform.position.y=-.095; root.add(platform);
  const ring=new T.Mesh(new T.TorusGeometry(4.14,.021,8,100),new T.MeshBasicMaterial({color:0x55e7dc}));
  ring.rotation.x=Math.PI/2; root.add(ring);
  const strips=mat(0xb4e1ee,.26,.2,{emissive:0x7dacbb,emissiveIntensity:2.0});
  const wall=mat(0x17222d,.60,.26);
  const cladding=mat(0x263642,.50,.32);
  const inset=mat(0x0e1720,.68,.16);
  box(root,wall,0,2.8,-7.12,25,5.6,.34);
  box(root,inset,-8.4,2.58,.5,.35,5.4,15.4);
  box(root,cladding,0,1.97,-6.93,11.8,.12,.12);
  for(let i=-5;i<=5;i++) {
    const x=i*1.32;
    box(root,cladding,x,2.9,-6.91,.86,4.95,.16);
    box(root,strips,x-.34,3.25,-6.79,.025,2.68,.031);
  }
  for(const x of [-3.9,0,3.9]) {
    box(root,inset,x,5.34,-2.1,1.15,.10,6.1);
    box(root,strips,x,5.28,-2.1,.89,.06,5.80);
  }
  batchBoxes(root);
  pool(root,0,0,7,7,0x162532);
  return {root};
}

export function disposeWorld(world) {
  const geometries=new Set(), materials=new Set(), textures=new Set();
  world.root.traverse((object) => {
    if (object.geometry && object.geometry !== cube) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
    if (object.isLight) object.shadow?.dispose();
    if (object.isInstancedMesh) object.dispose();
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  world.backdrop?.dispose();
  textures.forEach((value)=>value.dispose());
  geometries.forEach((value)=>value.dispose());
  world.root.removeFromParent();
}
