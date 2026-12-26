import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildPremiumDetails(body, spec, shell, parts) {
  const {paint,dark,chrome,head,brake,reverse,indicators,box,oval,mesh}=parts;
  const w=spec.width/2,l=spec.length/2,helix=spec.style==='helix';
  const seam=new T.MeshStandardMaterial({name:'Panel seams',color:0x141922,metalness:.17,roughness:.63});
  const lens=new T.MeshStandardMaterial({name:'Smoked lenses',color:0x182632,metalness:.43,roughness:.20});
  const diffuser=new T.MeshStandardMaterial({name:'Carbon trim',color:0x10191e,metalness:.36,roughness:.32});
  const trim=helix?diffuser:chrome;
  const {topAt,sideAt,frontDepth,rearDepth}=shell;
  const front=(x,y,d=.012)=>[x*w,y,frontDepth(x*w,y)+d];
  const rear=(x,y,d=.012)=>[x*w,y,rearDepth(x*w,y)-d];

  function panel(material,name,points) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    const triangles=T.ShapeUtils.triangulateShape(points.map(([x,y])=>new T.Vector2(x,y)),[]);
    geometry.setIndex(triangles.flat());geometry.computeVertexNormals();
    material.side=T.DoubleSide;
    return mesh(body,geometry,material,name);
  }
  function line(material,name,points,radius) {
    const shape=new T.CurvePath();
    for(let i=1;i<points.length;i++) {
      shape.add(new T.LineCurve3(new T.Vector3(...points[i-1]),new T.Vector3(...points[i])));
    }
    return mesh(body,new T.TubeGeometry(shape,Math.max(4,(points.length-1)*4),radius,7,false),material,name);
  }
  const lips=helix
    ? [[-.83,.515],[-.70,.42],[-.38,.392],[.38,.392],[.70,.42],[.83,.515]]
    : [[-.876,.415],[-.68,.345],[-.42,.335],[.42,.335],[.68,.345],[.876,.415]];
  line(trim,'Lower apron accent',lips.map(([x,y])=>front(x,y,.023)),helix?.014:.009);

  if(helix) {
    // A blanked-off face emphasizes the slim lamps and the broad air channel below.
    panel(dark,'Closed aero nose',[
      front(-.866,.612),front(-.659,.681),front(0,.700),front(.659,.681),front(.866,.612),
      front(.663,.546),front(0,.533),front(-.663,.546),
    ]);
    panel(diffuser,'Lower cooling slot',[
      front(-.71,.390),front(-.56,.472),front(.56,.472),front(.71,.390),front(.535,.321),front(-.535,.321),
    ]);
    line(head,'Full-width front light signature',[
      front(-.858,.615,.030),front(-.652,.650,.030),front(-.35,.661,.030),
      front(0,.666,.030),front(.35,.661,.030),front(.652,.650,.030),front(.858,.615,.030),
    ],.009);
    const diffuserLine=[rear(-.84,.347),rear(-.51,.294),rear(0,.283),rear(.51,.294),rear(.84,.347)];
    line(diffuser,'Floating rear diffuser',diffuserLine,.031);
    panel(lens,'Full-width rear visor',[
      rear(-.84,.625),rear(-.617,.704),rear(.617,.704),rear(.84,.625),rear(.66,.590),rear(-.66,.590),
    ]);
    line(brake,'Full-width rear signature',[
      rear(-.82,.638,.033),rear(-.68,.663,.033),rear(-.4,.674,.031),rear(0,.674,.031),
      rear(.4,.674,.031),rear(.68,.663,.033),rear(.82,.638,.033),
    ],.011);
    oval(body,paint,'Deployable deck spoiler',0,.784,-l+.19,w*.80,.018,.130);
  } else {
    // The sedan uses an upright polished grille and thin, separate headlamps.
    const grille=[
      front(-.53,.722),front(-.475,.771),front(.475,.771),front(.53,.722),
      front(.461,.425),front(.27,.386),front(-.27,.386),front(-.461,.425),
    ];
    panel(dark,'Tall executive grille',grille);
    line(chrome,'Polished grille frame',[...grille,grille[0]].map(([x,y,z])=>[x,y,z+.011]),.013);
    for(let i=-8;i<=8;i++) {
      const x=i*.051, lower=.403+Math.abs(x)*.098;
      line(chrome,'Fluted vertical grille vane',[
        front(x,lower,.018),front(x,.575,.027),front(x,.753,.021),
      ],i%2===0?.005:.0035);
    }
    line(chrome,'Rear deck brightwork',[
      rear(-.73,.688,.024),rear(-.36,.707,.024),rear(0,.709,.024),rear(.36,.707,.024),rear(.73,.688,.024),
    ],.007);
  }
  for(const side of [-1,1]) {
    const f=(x,y,d)=>front(side*x,y,d), r=(x,y,d)=>rear(side*x,y,d);
    const turn=indicators[side<0?0:1];
    if(helix) {
      panel(lens,'Pixel projector mask',[
        f(.575,.641,.019),f(.803,.632,.019),f(.884,.590,.019),f(.798,.558,.019),f(.582,.572,.019),
      ]);
      for(let i=0;i<5;i++) {
        const x=.605+i*.043,y=.597-Math.max(0,i-2)*.009;
        const point=f(x,y,.030);
        box(body,head,'Pixel projector',...point,.021,.014,.013);
      }
      line(turn,'Front pixel signal',[f(.66,.576,.031),f(.83,.575,.033)],.006);
      line(turn,'Rear signal',[r(.629,.621,.025),r(.810,.609,.028)],.006);
      line(reverse,'Rear reverse blade',[r(.574,.598,.024),r(.741,.590,.024)],.006);
    } else {
      panel(lens,'Executive headlight lens',[
        f(.501,.712,.014),f(.712,.749,.014),f(.872,.721,.015),
        f(.887,.655,.014),f(.686,.672,.014),f(.523,.670,.014),
      ]);
      line(head,'Swept headlight eyebrow',[f(.52,.711,.027),f(.688,.731,.029),f(.846,.713,.029),f(.880,.679,.029)],.008);
      for(const x of [.641,.752]) line(head,'Twin lower projector edge',[f(x-.03,.685,.031),f(x,.546+.139,.032),f(x+.032,.698,.032)],.009);
      line(turn,'Front signal blade',[f(.714,.674,.028),f(.867,.671,.028)],.006);
      panel(lens,'Vertical tail lamp pocket',[
        r(.678,.765),r(.817,.738),r(.866,.654),r(.806,.481),r(.726,.508),r(.735,.645),
      ]);
      line(brake,'Vertical rear signature',[
        r(.689,.740,.031),r(.793,.712,.031),r(.822,.650,.031),r(.782,.516,.032),
      ],.010);
      line(brake,'Inner rear signature',[r(.730,.731,.031),r(.773,.677,.031),r(.753,.561,.032)],.007);
      line(turn,'Vertical rear signal',[r(.807,.614,.033),r(.789,.567,.033)],.0055);
      line(reverse,'Rear reverse slot',[r(.748,.544,.033),r(.732,.516,.033)],.005);
      const exhaust=mesh(body,new T.TorusGeometry(.039,.008,9,24),chrome,'Oval exhaust surround',...r(.666,.300,.036));
      exhaust.scale.x=1.50;
      const recess=mesh(body,new T.CircleGeometry(.035,24),diffuser,'Exhaust outlet',...r(.666,.300,.031));
      recess.scale.x=1.49;recess.rotation.y=Math.PI;
    }
    function shoulder(offsetZ,y) {
      const [x,h,z]=sideAt(offsetZ,side,y);
      return [x+side*.005,h,z];
    }
    const frontDoor=helix?.84:.98, backDoor=helix?-1.04:-1.10, sill=.335, top=helix?.649:.703;
    line(seam,'Door shutline',[
      shoulder(frontDoor,top),shoulder(frontDoor-.13,.465),shoulder(frontDoor-.20,sill),
      ...Array.from({length:10},(_,i)=>shoulder(T.MathUtils.lerp(frontDoor-.23,backDoor+.21,i/9),sill)),
      shoulder(backDoor+.15,.43),shoulder(backDoor,top-.021),
    ],.0032);
    line(seam,'Rear door division',[shoulder(-.08,top),shoulder(-.11,.555),shoulder(-.15,sill)],.003);
    const sillPath=Array.from({length:15},(_,i)=>shoulder(T.MathUtils.lerp(backDoor+.19,frontDoor-.21,i/14),.304));
    line(trim,'Integrated side skirt',sillPath,helix?.018:.010);
    for(const z of [-.746,.256]) {
      const [x,y,pz]=shoulder(z,top-.044);
      oval(body,helix?paint:chrome,'Flush door handle',x,y,pz,.010,.012,.073);
    }
    const from=spec.cabin[3]+.03;
    const crease=Array.from({length:15},(_,i)=>{
      const u=i/14,z=T.MathUtils.lerp(from,l-.15,u);
      const f=side*(helix?.733-.056*u:.466+.10*u);
      const [x,y,pz]=topAt(z,f);
      return [x,y+.004,pz];
    });
    line(paint,'Hood character line',crease,helix?.006:.008);
  }
  const screen=new T.MeshStandardMaterial({name:'Cabin displays',color:0x315873,emissive:0x284a67,emissiveIntensity:.54});
  const dashboard=spec.cabin[3]-.32;
  const cluster=box(body,screen,helix?'Wide driver display':'Executive instrument display',
    helix?-.14:-.34,helix?.913:.956,dashboard,helix?.762:.377,.079,.015);
  cluster.rotation.x=-.14;
  if(!helix) box(body,screen,'Center display',.096,.936,dashboard-.021,.31,.12,.017).rotation.x=-.14;
}

export function combineStaticBody(body) {
  const buckets=new Map();
  for(const part of body.children) {
    if(!part.isMesh||part.name==='SteeringWheel') continue;
    if(!buckets.has(part.material)) buckets.set(part.material,[]);
    buckets.get(part.material).push(part);
  }
  for(const [material,parts] of buckets) {
    if(parts.length<2) continue;
    const pieces=parts.map((part)=>{
      part.updateMatrix();
      const geometry=part.geometry.clone().applyMatrix4(part.matrix);
      for(const key of Object.keys(geometry.attributes)) if(key!=='position'&&key!=='normal') geometry.deleteAttribute(key);
      return geometry;
    });
    const merged=mergeGeometries(pieces);
    pieces.forEach((part)=>part.dispose());
    if(!merged) continue;
    body.remove(...parts);
    const mesh=new T.Mesh(merged,material);
    mesh.name=material.name;
    body.add(mesh);
  }
}

export function buildCabinGlazing(body,spec,belt,{mesh,glass,dark,chrome,paint}) {
  const w=spec.width/2, [rear,rearTop,frontTop,front]=spec.cabin;
  const boreal=spec.style==='boreal', helix=spec.style==='helix';
  const bottom=belt+.007, top=spec.roof-.083;
  const hip=w*(boreal?.76:helix?.79:.81), head=w*(boreal?.604:helix?.632:.653);
  const roofLine=top+.012;
  function pane(points,name) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    geometry.setIndex([0,1,2,0,2,3]);
    geometry.computeVertexNormals();
    return mesh(body,geometry,glass,name);
  }
  function edge(points,name,material,radius) {
    const curve=new T.CurvePath();
    for(let i=1;i<points.length;i++) {
      curve.add(new T.LineCurve3(new T.Vector3(...points[i-1]),new T.Vector3(...points[i])));
    }
    return mesh(body,new T.TubeGeometry(curve,(points.length-1)*4,radius,7,false),material,name);
  }
  // The windscreens bow outward at the center and meet defined side-window seams.
  for(const [baseZ,upperZ,direction,label] of [[front,frontTop,1,'Windscreen'],[rear,rearTop,-1,'Rear screen']]) {
    for(let i=0;i<8;i++) {
      const a=i/4-1,b=(i+1)/4-1;
      const row=(x,width,y,z,bow)=>[x*width,y-.012*Math.abs(x),z+direction*bow*(1-x*x)];
      pane([row(a,hip,bottom,baseZ,.056),row(b,hip,bottom,baseZ,.056),
        row(b,head,top,upperZ,.035),row(a,head,top,upperZ,.035)],label);
    }
  }
  for(const side of [-1,1]) {
    const x=(value)=>side*value;
    const pillar=boreal?-.40:helix?-.211:-.089;
    const pillarTop=pillar-.08;
    pane([[x(hip),bottom,front],[x(hip),bottom,pillar+.018],
      [x(head),top,pillarTop+.016],[x(head),top,frontTop]],'Front side glass');
    pane([[x(hip),bottom,pillar-.020],[x(hip),bottom,rear],
      [x(head),top,rearTop],[x(head),top,pillarTop-.018]],'Rear side glass');
    edge([[x(hip),bottom,pillar],[x(head),top,pillarTop]],'Gloss B pillar',dark,.021);
    edge([[x(hip),bottom,rear+.065],[x(head),top-.039,rearTop+.03]],'Sail panel',paint,helix?.077:.061);
    edge([[x(head),top-.015,frontTop],[x(hip),bottom,front]],'A pillar',paint,.034);
    edge([[x(head),top,rearTop],[x(head*1.02),top+.047,(rearTop+frontTop)/2],[x(head),top,frontTop]],'Roof edge',paint,.036);
    const frame=helix||boreal?dark:chrome;
    edge([[x(hip),bottom,rear],[x(head),roofLine,rearTop],[x(head),roofLine,frontTop],[x(hip),bottom,front]],
      'Window surround',frame,boreal?.011:.009);
    edge([[x(hip),bottom,rear],[x(hip),bottom,front]],'Window sill',frame,.009);
  }
}

export function performanceSpoke(spec,radius,side,index) {
  const paired=spec.style!=='monarch';
  const a=paired?Math.floor(index/2)*Math.PI/2.5+(index%2===0?-.105:.105):index*Math.PI/5;
  const sweep=spec.style==='helix'?.55*side:spec.style==='boreal'?(index%2===0?-.16:.16):side*.035;
  const outline=[
    [.19,-.049,.095],[.71,sweep-.043,.120],[.735,sweep+.021,.127],
    [.64,sweep+.057,.126],[.29,.063,.109],
  ];
  const points=[],indices=[];
  for(const thickness of [-.009,.009]) for(const [distance,delta,offset] of outline) {
    points.push(side*(offset+thickness),Math.cos(a+delta)*distance*radius,Math.sin(a+delta)*distance*radius);
  }
  const count=outline.length;
  for(let i=1;i<count-1;i++) {
    indices.push(0,i+1,i,count,count+i,count+i+1);
  }
  for(let i=0;i<count;i++) {
    const j=(i+1)%count;
    indices.push(i,j,i+count,j,j+count,i+count);
  }
  if(side<0) for(let i=0;i<indices.length;i+=3) [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const center=[side*.112,Math.cos(a)*radius*.46,Math.sin(a)*radius*.46];
  geometry.translate(-center[0],-center[1],-center[2]);
  geometry.rotateX(-a);
  return {geometry,center,angle:a};
}
