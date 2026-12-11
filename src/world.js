import { conePosition } from './course-path.js';
import { trafficCarIds } from './cars.js';
import * as T from 'three';
import { baySize, surfaceHeight, surfaceSlope, roadHeight, roadSlope, tollArmOffset, tollWait } from './levels.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function studioReflection(renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, .06);
  room.dispose();
  pmrem.dispose();
  return target;
}

const rand = (seed) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};

const textureLoader = new T.TextureLoader();
let surfaces;
export function loadSurfaces() {
  if (!surfaces) {
    surfaces = Promise.all(['asphalt','concrete'].map(async (name)=>{
      const texture=await textureLoader.loadAsync(new URL(`textures/${name}.webp`,document.baseURI).href);
      texture.wrapS=texture.wrapT=T.RepeatWrapping;
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=8;
      return texture;
    })).catch((error)=>{surfaces=undefined;throw error;});
  }
  return surfaces;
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

function bridgeDeck(root,level,bridge,obstacles,shadows,asphalt) {
  const {x,z,dx,dz,width,length}=bridge;
  const angle=Math.atan2(dx,dz);
  const group=new T.Group();
  root.add(group);
  const deck=mat(0x535960,.79,.08,{map:asphalt});
  const steel=mat(0x465460,.48,.42);
  const concrete=mat(0x747980,.75);
  const stripe=mat(0xd5ac52,.72);
  const pitchAt=(px,pz)=>-Math.atan(roadSlope(level,px,pz,dx,dz,.25));
  const at=(along,side)=>[x+dx*along+dz*side,z+dz*along-dx*side];
  const geometry=new T.PlaneGeometry(width,length,4,Math.ceil(length/.20));
  geometry.rotateX(-Math.PI/2);
  const vertices=geometry.attributes.position, uv=geometry.attributes.uv;
  for(let i=0;i<vertices.count;i++) {
    const [px,pz]=at(vertices.getZ(i)+length/2,vertices.getX(i));
    vertices.setXYZ(i,px,roadHeight(level,px,pz)+.012,pz);
    uv.setXY(i,(px+42)/84,(pz+42)/84);
  }
  geometry.computeVertexNormals();
  const paving=new T.Mesh(geometry,deck);
  paving.receiveShadow=true; group.add(paving);
  const count=Math.ceil(length/1.2), size=length/count;
  for(const side of [-1,1]) {
    const offset=side*(width/2-.08);
    const [ox,oz]=at(length/2,offset);
    obstacles.push({x:ox,z:oz,angle,w:.18,d:length});
    for(let i=0;i<count;i++) {
      const [px,pz]=at((i+.5)*size,offset);
      const height=roadHeight(level,px,pz);
      for(const [material,y,h,w] of [[concrete,-.12,.24,.18],[steel,.46,.11,.13],[stripe,.78,.075,.125]]) {
        const rail=box(group,material,px,height+y,pz,w,h,size+.02);
        rail.rotation.set(pitchAt(px,pz),angle,0,'YXZ'); rail.castShadow=shadows;
      }
      const [postX,postZ]=at(i*size,offset);
      const post=box(group,steel,postX,roadHeight(level,postX,postZ)+.37,postZ,.11,.81,.11);
      post.rotation.y=angle; post.castShadow=shadows;
    }
  }
  for(const fraction of [.36,.64]) {
    for(const offset of [-width*.34,width*.34]) {
      const [px,pz]=at(fraction*length,offset);
      const base=surfaceHeight(level,pz);
      const clearance=roadHeight(level,px,pz)-base;
      const support=box(group,concrete,px,base+clearance/2-.07,pz,.51,clearance,.58);
      support.rotation.y=angle; support.castShadow=shadows;
    }
  }
  batchBoxes(group);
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
      const base=box(group,black,x,height+.027,z,tile+.005,.052,bump.d);
      const cap=box(group,i%2?black:yellow,x,height+.066,z,tile+.005,.046,bump.d*.65);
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

function exteriorSky(level) {
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=384;
  const ctx=canvas.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,canvas.height);
  const dusk=level.type==='mall', rain=level.type==='city';
  sky.addColorStop(0,dusk?'#344665':rain?'#343c49':'#6086b5');
  sky.addColorStop(.48,dusk?'#e4ad8d':rain?'#879da9':'#c7dce7');
  sky.addColorStop(.58,dusk?'#b49185':rain?'#566775':'#b3bfbc');
  sky.addColorStop(1,'#474b50');
  ctx.fillStyle=sky; ctx.fillRect(0,0,canvas.width,canvas.height);
  const cloud=ctx.getImageData(0,0,canvas.width,canvas.height);
  const w=canvas.width;
  // Periodic bands keep the horizon seamless as the camera moves.
  for (let y=13; y<183; y++) for (let x=0;x<w;x++) {
    const a=x/w*Math.PI*2, b=y/183*Math.PI;
    const wave=Math.sin(a*3+Math.sin(b*11)*.55)+
      .6*Math.sin(a*7+b*9)+.43*Math.cos(a*11-b*16)+.24*Math.sin(a*21+b*29);
    const weight=Math.max(0,wave-(rain?.15:.78))*Math.sin(Math.PI*y/183)**.7;
    const i=(y*w+x)*4;
    const magnitude=(dusk?38:rain?25:33)*weight;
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

export function makeWorld(scene, level, quality, maps) {
  const root = new T.Group(); scene.add(root);
  const roof = new T.Group();
  root.add(roof);
  const midnight = level.type === 'night';
  const underground = level.type === 'garage' || midnight;
  const backdrop=underground ? null : exteriorSky(level);
  scene.background=backdrop??new T.Color(level.sky);
  scene.environment=backdrop??scene.userData.studioEnvironment;
  scene.fog = new T.FogExp2(level.sky, underground ? .022 : .013);
  scene.environmentIntensity = underground ? .60 : .86;
  const fill=new T.HemisphereLight(level.sky,0x514b43,midnight ? .79 : underground ? 1.8 : 2.4);
  root.add(fill);
  const main=new T.DirectionalLight(level.sun, midnight ? 1.25 : underground ? 1.75 : 3);
  main.position.set(-17,27,9); root.add(main);
  const shadows = quality !== 'Low';
  main.castShadow=shadows;
  const size=quality==='High'?2048:1024;
  main.shadow.mapSize.set(size,size);
  Object.assign(main.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:.5,far:80});
  main.shadow.bias=-.00036; main.shadow.normalBias=.018;
  const [asphalt,stone]=maps.map((map)=>map.clone());
  asphalt.repeat.set(15,15); stone.repeat.set(3,1);
  const surface=mat(level.wet ? 0x7f8893 : 0x959a9e,level.wet ? .26 : .89,level.wet ? .19 : .02,{map:asphalt,bumpMap:asphalt,bumpScale:.031});
  const ground=new T.PlaneGeometry(84,84,1,level.grade?168:1);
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
  const blue=mat(0x278a8e,.8);
  const teal = mat(0x36eee1,.44,.05,{emissive:0x20c4b8,emissiveIntensity:.85});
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
  for (const x of [-16,16]) obstacle(concrete,x,0,.45,44,underground ? 3.5 : .53);
  for (const z of [-22,22]) obstacle(concrete,0,z,32,.5,underground ? 3.5 : .49);
  for (let x=-12;x<=12;x+=3) {
    for (const z of [-19,17]) {
      line(root,white,x,z,.075,4.65);
      line(root,white,x+1.2,z+(z<0?2.28:-2.28),2.43,.065);
    }
  }
  for (let z=-11;z<=15;z+=4) line(root,white,-4.8,z,.069,1.63);
  for (const x of [-14.1,14.1]) line(root,yellow,x,0,.09,38);
  const arrow=new T.Shape();
  arrow.moveTo(-.065,-.75); arrow.lineTo(.065,-.75); arrow.lineTo(.065,.38);
  arrow.lineTo(.36,.14); arrow.lineTo(0,.78); arrow.lineTo(-.36,.14); arrow.lineTo(-.065,.38); arrow.closePath();
  const arrowGeometry=new T.ShapeGeometry(arrow);
  if(!level.course) for (const [x,z] of [[-2.4,8],[-2.4,-6],[10.8,8],[10.8,-6]]) {
    const marker=new T.Mesh(arrowGeometry,white); marker.rotation.x=-Math.PI/2;
    marker.position.set(x,.012,z); root.add(marker);
  }
  for (let i=0;i<6;i++) line(root,white,-12+i*.61,13,.36,2.2);
  for (let i=0;i<11;i++) line(root,i%2?yellow:black,-13+i*.25,-2,.24,.39,.032);
  const bump = box(root,black,-11.75,.023,-2,2.8,.07,.41); bump.receiveShadow=true;
  if (underground) {
    // Keep the southern edge open to the follow camera.
    const ceiling=box(roof,wall,0,4.0,-10,32,.45,25);
    ceiling.receiveShadow=true;
    for (const z of [-19,-11,-3,5,13,19]) {
      box(roof,wall,0,3.64,z,32,.27,.43);
      const pipe=box(roof,mat(0x5d342b,.55,.35),0,3.49,z+.36,32,.09,.095);
      pipe.castShadow=false;
      for (const x of [-13.4,-6.8,8.8,13.4]) {
        if (x === 8.8 && z === -3) continue;
        if(level.course?.samples.some((p)=>Math.hypot(p.x-x,p.z-z)<level.course.width/2+(level.bridges?1.65:.8))) continue;
        obstacle(concrete,x,z,.65,.67,3.6);
        box(root,trim,x,.33,z,.68,.65,.70);
        box(root,yellow,x,.73,z,.69,.17,.71);
        box(root,trim,x,1.01,z,.68,.08,.70);
      }
      for (const x of [-10,0,10]) {
        box(roof,trim,x,3.53,z+.64,2.17,.11,.22);
        box(roof,fluorescent,x,3.46,z+.64,2.04,.035,.13);
        pool(root,x,z+.64,8,7,midnight && x===10 ? 0xef9e67 : 0x8ec5e1);
      }
    }
    box(root,blue,0,1.06,-21.72,31,.26,.025);
    box(root,blue,-15.72,1.06,0,.025,.26,43);
    sign(root,level.replaceTraffic?level.name.toUpperCase():midnight?'P   MIDNIGHT':'P   METRO',midnight?'LOWER LEVEL    •    EXIT  →':'LEVEL 02     •     EXIT  →',-1,2.79,-21.72,0,6);
    sign(root,midnight?'B2':'02','PARKING DECK',-6.8,2.42,-2.65,0,1.55);
    sign(root,'EXIT  →','KEEP CLEAR',8,2.48,-10.67,0,2.8);
  } else {
    const rng=rand(8);
    const facade=mat(level.type==='mall' ? 0x9e8f7f : 0x647683,.76,.08,{map:stone});
    for (let i=0;i<6;i++) {
      const x=(i-2.5)*8.4;
      const h=level.type==='airport' ? 5.8 : level.type==='mall' ? 6.6 : 8+rng()*13;
      box(root,facade,x,h/2,-28,8.1,h,8);
      box(root,trim,x,h,-28,8.3,.23,8.1);
      for (let y=2;y<h-.50;y+=2.1) {
        box(root,glazing,x,y,-23.96,7.72,1.28,.16);
        for (let pane=-3;pane<=3;pane++) box(root,trim,x+pane*1.03,y,-23.86,.065,1.31,.09);
      }
      box(root,concrete,x,.15,-23.8,8.35,.3,2.4);
    }
    sign(root,level.replaceTraffic?level.name.toUpperCase():level.type==='airport'?'TERMINAL W':level.type==='mall'?'MARKET PLAZA':'HARBOR AVE', 'PARKING   →',2.8,4.1,-23.75,0,6);
    const poleGeo=new T.CylinderGeometry(.048,.08,4.8,10);
    for (const x of [-12,12]) for (const z of [-13,0,13]) {
      const pole=new T.Mesh(poleGeo,trim); pole.position.set(x,2.4,z); root.add(pole);
      box(root,concrete,x,.15,z,.54,.30,.54);
      box(root,trim,x*.96,4.79,z,1.32,.08,.22);
      box(root,fluorescent,x*.95,4.74,z,.63,.025,.14);
      if (level.wet || level.type==='mall') pool(root,x*.90,z,9,9,0xb7d8ff);
    }
    for (const x of [-13,13]) for (const z of [-19,19]) obstacle(concrete,x,z,3.8,1.2,.32);
  }
  sign(root,'P','VISITOR PARKING',12.5,1.62,-11.45,0,1.45);
  box(root,trim,12.5,.68,-11.53,.063,1.35,.063);
  let tollArm, tollSign;
  if (level.course) {
    const {samples,length}=level.course;
    const cones=[];
    const tollGate=level.gates[level.tollGate];
    const tollDistance=tollGate&&samples.find(({x,z})=>x===tollGate[0]&&z===tollGate[1]).distance;
    const tollPassage=tollGate?samples.filter(({distance})=>distance>=tollDistance-5&&distance<=tollDistance+10):[];
    function coneAt(x,z) {
      if(tollPassage.some((point)=>Math.hypot(x-point.x,z-point.z)<2.6)) return;
      if(cones.some(([cx,cz])=>(cx-x)**2+(cz-z)**2<.27**2)) return;
      cones.push([x,z]);
      obstacles.push({x,z,w:.44,d:.44,angle:0,cone:true});
    }
    let nextCone=0, nextArrow=4;
    for(const [index,point] of samples.entries()) {
      if(point.distance>=nextArrow&&point.distance<length-4) {
        const marker=new T.Mesh(arrowGeometry,white);
        marker.rotation.set(-Math.PI/2,Math.atan2(point.dx,point.dz)+Math.PI,0,'YXZ');
        marker.position.set(point.x,.025+roadHeight(level,point.x,point.z),point.z);
        marker.userData.onRoad=true;
        root.add(marker);
        nextArrow+=5.5;
      }
      if(point.distance<nextCone||point.distance>length-3) continue;
      nextCone+=level.coneSpacing??1.02;
      for(const side of [-1,1]) coneAt(...conePosition(samples,index,point.width,side));
    }
    for(const [index,[x,z,gateWidth,heading]] of level.gates.entries()) {
      const cosine=Math.cos(heading), sine=Math.sin(heading);
      const sampleIndex=samples.findIndex((point)=>point.x===x&&point.z===z);
      for(const side of [-1,1]) coneAt(...conePosition(samples,sampleIndex,gateWidth,side));
      const toll=index===level.tollGate;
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
  const [bx,bz,a] = level.bay;
  const bay = new T.Group(); bay.position.set(bx,0,bz); bay.rotation.y=a; root.add(bay);
  const riser = level.type === 'night' ? 0xffb07a : 0xc5d7dc;
  if (underground) {
    const seam=mat(0x363e45);
    const conduit=mat(0x869aa8,.43,.51);
    const ladder=mat(0xa84330,.58,.32);
    for (let x=-14; x<=14; x+=4.7) {
      box(root,seam,x,1.76,-21.735,.015,3.15,.012);
      line(root,seam,x,-13,.025,17,.013);
    }
    for (const z of [-7,1,9,16]) line(root,seam,0,z,31,.021,.013);
    box(root,conduit,0,2.49,-21.72,31,.038,.045);
    box(root,conduit,0,2.61,-21.72,31,.036,.045);
    box(root,ladder,-13.62,.94,-21.59,.22,.56,.17);
    box(root,ladder,-13.62,1.6,-21.65,.04,.85,.06);
    sign(root,'STAIR 02','PEDESTRIAN EXIT',-11.35,2.15,-21.68,0,2.55);
    const shutter=mat(0x505d64,.68,.16);
    box(root,shutter,12.4,1.30,-21.68,4.52,2.59,.055);
    for(let j=0;j<15;j++) box(root,trim,12.4,.27+j*.154,-21.63,4.52,.018,.026);
    for(const x of [-14.5,14.5]) {
      box(root,fluorescent,x,2.96,-21.62,1.42,.05,.10);
      pool(root,x,-19,4.6,6,riser);
    }
  } else {
    const curb=mat(0xa0a39b,.85,.01,{map:stone});
    const sidewalk=mat(0x7a817e,.93,.02,{map:stone});
    for(const x of [-15.3,15.3]) {
      box(root,sidewalk,x,.10,0,1.08,.2,42);
      box(root,curb,x*.965,.106,0,.17,.21,42);
      for(let z=-20;z<=20;z+=2.1) line(root,black,x,z,1,.018,.209);
    }
    if(level.type==='mall') {
      const coping=mat(0x5a4b40), warm=mat(0xa5754d,.59,.1,{emissive:0x986337,emissiveIntensity:.37});
      box(root,coping,1,3.32,-22.7,21.4,.19,2.6);
      box(root,warm,1,3.20,-21.41,21.4,.075,.10);
      for(const x of [-8,-2,4,10]) {
        box(root,glazing,x,1.50,-23.86,4.2,2.50,.26);
        box(root,coping,x,1.5,-23.67,.09,2.50,.09);
      }
      for(const x of [-10.9,-9.8,-8.7,8.7,9.8,10.9]) {
        obstacle(yellow,x,-20.8,.15,.15,.86);
        box(root,black,x,.65,-20.8,.158,.12,.158);
      }
    }
    if(level.type==='airport') {
      box(root,concrete,0,5.8,-25,62,.22,3.45);
      box(root,glazing,0,6.68,-24.2,62,1.55,.33);
      box(root,trim,0,7.51,-24.2,62,.15,1.36);
      for(let x=-29;x<30;x+=2.1) box(root,trim,x,6.65,-24,.064,1.58,.12);
      sign(root,'DEPARTURES','W1–W8  •  TERMINAL WEST',-10,2.75,-23.68,0,4.6);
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
        box(root,wall,x,h/2,-36,4.55,h,7.5);
        for(let y=3;y<h;y+=2.45) if((i+Math.round(y))%3) box(root,illuminated,x,y,-32.22,2.7,.43,.025);
      }
      box(root,black,-13.6,2.13,5,.14,4.25,.14);
      box(root,black,-13.6,3.82,5,.36,.91,.27);
      box(root,red,-13.6,4.05,5.15,.145,.142,.038);
      pool(root,-13.6,4.8,2.9,5,0xb24739);
      for(const z of [-9,-7.7,-6.4,-5.1,-3.8]) line(root,white,12.0,z,2.98,.30,.023);
    }
  }
  const patch=mat(0x257c79,.82,.03,{transparent:true,opacity:.26,depthWrite:false});
  line(bay,patch,0,0,bayWidth-.06,baySize.length-.04,.022);
  for (const x of [-bayWidth/2,bayWidth/2]) {
    line(bay,teal,x,0,.062,baySize.length+.02,.032);
    for (const end of [-1,1]) line(bay,teal,x*.81,end*baySize.length/2,.61,.075,.033);
  }
  const signSide=level.gates?-1:1;
  sign(bay,'P','TARGET BAY',0,1.08,signSide*3.24,level.gates?0:Math.PI,1.52);
  box(bay,trim,0,.48,signSide*3.28,.062,.96,.056);
  box(bay,trim,0,.042,signSide*3.28,.21,.085,.21);
  pool(bay,0,0,4.5,7,0x36d3bf);
  const parked = underground ? [[4,-17,0],[-10,-17,0],[11,-17,Math.PI],[10,17,Math.PI],[-10,17,0]]
    : [[-10,-18,0],[10,-18,Math.PI],[11,16,Math.PI],[-10,17,0],[4,17,0]];
  const traffic=(level.replaceTraffic?[]:parked).map(([x,z,angle],i)=>[x,z,angle,trafficCarIds[[0,1,3,2,4][i]]]);
  traffic.push(...(level.traffic??[]));
  const wetPatches=[];
  if (level.wet) {
    const rng=rand(60);
    const puddle=mat(0x637e97,.12,.61,{transparent:true,opacity:.22,depthWrite:false});
    const geometry=new T.CircleGeometry(1,18);
    for (let i=0;i<47;i++) {
      const mesh=new T.Mesh(geometry,puddle);
      mesh.rotation.x=-Math.PI/2; mesh.position.set((rng()-.5)*29,.017+rng()*.003,(rng()-.5)*40);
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
  for(const bridge of level.bridges??[]) bridgeDeck(root,level,bridge,obstacles,shadows,asphalt);
  speedBreakers(root,level,yellow,black);
  batchBoxes(root);
  batchBoxes(roof);
  batchBoxes(bay);
  return { root, roof, backdrop, obstacles, parked:traffic, bay, teal, tollArm, tollSign, bump: {x:-11.75,z:-2,w:2.8,d:.41}, wetPatches };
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
  scene.environmentIntensity=1.38;
  root.add(new T.HemisphereLight(0xc9e5ff,0x5c5153,2.1));
  for (const [x,y,z,color,power] of [[-5,8,5,0xe4f2ff,3.0],[3,5,-5,0x79c5df,3.1],[5,2,3,0xffb39c,.8]]) {
    const light=new T.DirectionalLight(color,power);
    light.position.set(x,y,z); root.add(light);
  }
  const ground=box(root,mat(0x202932,.36,.28),0,-.17,0,70,.2,70); ground.receiveShadow=true;
  const platform=new T.Mesh(new T.CylinderGeometry(4.15,4.25,.19,100),mat(0x414b55,.29,.52));
  platform.position.y=-.095; root.add(platform);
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
  pool(root,0,0,7,7,0x507787);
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
