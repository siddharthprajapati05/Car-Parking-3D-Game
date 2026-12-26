import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { performanceSpoke } from './premium-art.js';

// Original surface model. The dimensions and axle positions follow the reference coupé.
export function sculptG82(spec) {
  const car=new T.Group(), body=new T.Group();
  body.name='SprungBody';
  car.add(body);
  const w=spec.width/2,l=spec.length/2,r=spec.wheel;
  const frontAxle=l-spec.frontOverhang,rearAxle=frontAxle-spec.base;
  const std=(name,color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({name,color,metalness,roughness,...extra});
  const paint=std('Paint',spec.color,.64,.19);
  const carbon=std('Carbon fibre',0x343a40,.34,.29);
  const shadow=std('Intake interior',0x0c1117,.10,.78);
  const satin=std('Black chrome',0x3a4651,.81,.28);
  const polished=std('Polished exhaust',0x827f80,.88,.28);
  const rubber=std('Rubber',0x15181b,.02,.82);
  const rim=std('Alloy',0x20262d,.87,.27);
  const rotor=std('Brake rotor',0x838a91,.77,.39);
  const caliper=std('Red brake calipers',0xd72c26,.37,.34);
  const leather=std('Sport leather',0x232730,.02,.62);
  const bolster=std('Cognac leather',0x8d5841,.04,.58);
  const screen=std('Digital cockpit',0x365b6e,.23,.20,{emissive:0x284450,emissiveIntensity:.55});
  const glass=std('Glass',0x466179,.23,.12,{transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide});
  const lens=std('Smoked optic housings',0x263039,.49,.18);
  const head=std('Headlight',0xe4efff,.15,.22,{emissive:0xadcdff,emissiveIntensity:.42});
  const brake=std('BrakeLight',0xaa101d,.20,.22,{emissive:0xff1123,emissiveIntensity:.55});
  const reverse=std('ReverseLight',0xf1f3ff,.14,.23,{emissive:0xe3edff,emissiveIntensity:.08});
  const indicators=[-1,1].map((s)=>std(s>0?'LeftIndicator':'RightIndicator',0xe39621,.15,.29,{emissive:0xff990e,emissiveIntensity:.09}));

  const add=(parent,material,name,geometry)=>{
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name; parent.add(mesh);
    return mesh;
  };
  const geometry=(points,indices,uv)=>{
    const result=new T.BufferGeometry();
    result.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    result.setIndex(indices);
    if(uv) result.setAttribute('uv',new T.Float32BufferAttribute(uv.flat(),2));
    result.computeVertexNormals();
    return result;
  };
  function surface(parent,material,name,rows,cols,sample,flip=false) {
    const vertices=[],uv=[],indices=[];
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++) {
      vertices.push(sample(i/rows,j/cols));
      uv.push([j/cols*8,i/rows*8]);
      if(i&&j) {
        const a=(i-1)*(cols+1)+j-1,b=a+cols+1;
        if(flip) indices.push(a,a+1,b,b,a+1,b+1);
        else indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
    return add(parent,material,name,geometry(vertices,indices,uv));
  }
  const curve=(points)=>new T.CatmullRomCurve3(points.map((p)=>new T.Vector3(...p)),false,'centripetal');
  function trim(material,name,points,r=.007) {
    return add(body,material,name,new T.TubeGeometry(curve(points),Math.max(8,points.length*3),r,7,false));
  }
  function fillet(points,passes=2) {
    for(let j=0;j<passes;j++) {
      points=points.flatMap((a,i)=>{
        const b=points[(i+1)%points.length];
        return [.18,.82].map((t)=>[T.MathUtils.lerp(a[0],b[0],t),T.MathUtils.lerp(a[1],b[1],t)]);
      });
    }
    return points;
  }
  const path=(points)=>points.map(([x,y])=>new T.Vector2(x,y));
  function fascia(material,name,outline,depth,holes=[],rear=false) {
    const vertices=[...outline,...holes.flat()];
    const triangles=T.ShapeUtils.triangulateShape(path(outline),holes.map(path));
    const indices=[];
    for(const [a,b,c] of triangles) {
      const [[ax,ay],[bx,by],[cx,cy]]=[vertices[a],vertices[b],vertices[c]];
      const ccw=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)>0;
      indices.push(...(ccw!==rear?[a,b,c]:[a,c,b]));
    }
    return add(body,material,name,geometry(vertices.map(([x,y])=>[x,y,depth(x,y)]),indices,
      vertices.map(([x,y])=>[x*9,y*9])));
  }
  function rimBand(material,name,contour,front,back,spread) {
    const center=contour.reduce(([x,y],p)=>[x+p[0]/contour.length,y+p[1]/contour.length],[0,0]);
    return surface(body,material,name,contour.length,2,(u,v)=>{
      const [x,y]=contour[Math.round(u*contour.length)%contour.length];
      return [x+(x-center[0])*spread*(1-v),y+(y-center[1])*spread*(1-v),T.MathUtils.lerp(front(x,y),back(x,y),v)];
    });
  }

  // Closely spaced cross sections carry an inset door waist and a separate wheel cutout on either flank.
  const stations=[
    [-l,.819,.626,.768],[-2.235,.881,.669,.801],[-1.923,.916,.702,.824],
    [rearAxle,w,.797,.893],[-.98,.929,.772,.88],[-.53,.884,.732,.855],
    [.07,.870,.723,.849],[.56,.892,.732,.860],[1.07,.918,.752,.868],
    [frontAxle,.942,.755,.852],[1.87,.930,.727,.809],[2.20,.889,.687,.768],[l,.835,.627,.731],
  ];
  function section(z) {
    const i=Math.max(0,stations.findIndex(([end])=>end>=z)-1);
    const a=stations[i],b=stations[i+1];
    const t=T.MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1);
    const p=stations[Math.max(0,i-1)],n=stations[Math.min(stations.length-1,i+2)];
    const t2=t*t,t3=t2*t;
    return a.slice(1).map((value,j)=>{
      const k=j+1, m1=(b[k]-p[k])*.5,m2=(n[k]-a[k])*.5;
      return value*(2*t3-3*t2+1)+m1*(t3-2*t2+t)+b[k]*(-2*t3+3*t2)+m2*(t3-t2);
    });
  }
  const frontDepth=(x,y)=>l-.017-.157*(Math.abs(x)/w)**2-.032*((y-.508)/.30)**2;
  const rearDepth=(x,y)=>-l+.014+.074*(Math.abs(x)/w)**2+.018*((y-.52)/.26)**2;
  const depth=(z,x,y)=>z
    +T.MathUtils.smoothstep(z,l-.33,l)*(frontDepth(x,y)-l)
    +T.MathUtils.smoothstep(-z,l-.26,l)*(rearDepth(x,y)+l);
  function crown(z,f) {
    const [width,shoulder,top]=section(z);
    const fender=.022*Math.exp(-((Math.abs(f)-.77)**2)/.028);
    const power=.018*Math.exp(-((Math.abs(f)-.31)**2)/.017)*T.MathUtils.smoothstep(z,.72,1.14)*(1-T.MathUtils.smoothstep(z,1.88,2.28));
    const y=shoulder+(top-shoulder)*(1-Math.abs(f)**2.3)+fender+power;
    const x=width*f;
    return [x,y,depth(z,x,y)];
  }
  function rocker(z) {
    const offset=Math.min(Math.abs(z-frontAxle),Math.abs(z-rearAxle));
    const arch=r+.053;
    if(offset>=arch) return .263;
    return Math.max(.263,r+Math.sqrt(arch**2-offset**2));
  }
  function flank(z,side,t) {
    const [width,shoulder]=section(z);
    const sill=Math.min(rocker(z),shoulder-.034);
    const y=T.MathUtils.lerp(sill,shoulder,t);
    const shape=.962+.038*t-.032*Math.sin(Math.PI*t)**2;
    const x=side*width*shape;
    return [x,y,depth(z,x,y)];
  }
  if(spec.openTop) {
    const frontSeam=spec.cabin[3]+.025,rearSeam=-1.56;
    surface(body,paint,'Sculpted hood',42,34,(u,v)=>crown(T.MathUtils.lerp(frontSeam,l,u),v*2-1));
    surface(body,paint,'Rear deck skin',28,34,(u,v)=>crown(T.MathUtils.lerp(-l,rearSeam,u),v*2-1));
    for(const side of [-1,1]) {
      surface(body,paint,'Open cockpit shoulder',48,7,(u,v)=>crown(
        T.MathUtils.lerp(rearSeam,frontSeam,u),side*T.MathUtils.lerp(.77,1,v)),side<0);
      surface(body,leather,'Inner door panel',30,10,(u,v)=>{
        const [x,y,z]=crown(T.MathUtils.lerp(rearSeam,frontSeam,u),side*.77);
        return [x-side*.022*Math.sin(Math.PI*v),T.MathUtils.lerp(.539,y,v),z];
      },side>0);
    }
    surface(body,shadow,'Cockpit floor',22,10,(u,v)=>[(v*2-1)*.685,.521,T.MathUtils.lerp(rearSeam,frontSeam,u)]);
  } else {
    surface(body,paint,'Sculpted hood and body shoulders',104,34,(u,v)=>crown((u*2-1)*l,v*2-1));
  }
  for(const side of [-1,1]) {
    surface(body,paint,'Sculpted flanks',128,14,(u,v)=>flank((u*2-1)*l,side,v),side>0);
    // Fenders wrap inward at the cutout rather than ending as an infinitely thin sheet.
    for(const axle of [rearAxle,frontAxle]) {
      surface(body,paint,'Wheel-arch return',36,3,(u,v)=>{
        const theta=u*Math.PI,z=axle+Math.cos(theta)*(r+.051);
        const point=flank(z,side,0);
        point[0]-=side*v*.041;
        point[1]-=.006*Math.sin(Math.PI*v);
        return point;
      },side<0);
    }
    surface(body,carbon,'Carbon side skirt',28,5,(u,v)=>{
      const z=T.MathUtils.lerp(rearAxle+.44,frontAxle-.46,u);
      const [width]=section(z),a=v*Math.PI;
      return [side*(width*.91+.033*Math.sin(a)),.265-.036*Math.cos(a),z];
    },side>0);
    const doorBottom=Array.from({length:18},(_,i)=>flank(T.MathUtils.lerp(rearAxle+.53,.98,i/17),side,.19));
    trim(shadow,'Door shutline',[
      flank(rearAxle+.39,side,.92),...doorBottom,flank(1.10,side,.92),
    ].map(([x,y,z])=>[x+side*.0025,y,z]),.0031);
    trim(satin,'Flush handle',[flank(-.65,side,.87),flank(-.49,side,.87)]
      .map(([x,y,z])=>[x+side*.008,y,z]),.009);
    for(let j=0;j<3;j++) {
      trim(shadow,'Fender gill',[flank(.86+j*.031,side,.44),flank(.91+j*.031,side,.63)]
        .map(([x,y,z])=>[x+side*.006,y,z]),.006);
    }
    trim(shadow,'Hood shutline',Array.from({length:19},(_,i)=>{
      const f=i/18,z=T.MathUtils.lerp(.81,l-.165,f);
      const [x,y,pz]=crown(z,side*(.80-.091*f));
      return [x,y+.0035,pz];
    }),.0034);
  }
  surface(body,shadow,'Undertray',5,2,(u,v)=>[w*.71*(v*2-1),.249,(u*2-1)*(l-.15)],true);

  const kidney=fillet([[.035,.292],[.041,.675],[.102,.740],[.319,.731],[.389,.647],[.345,.393],[.293,.276],[.112,.258],[.060,.264]]);
  const intake=fillet([[.429,.279],[.478,.478],[.775,.550],[.809,.492],[.796,.328],[.754,.285]]);
  const outer=fillet([[-.827,.627],[-.744,.676],[-.632,.733],[-.421,.749],[-.271,.773],[.271,.773],[.421,.749],
    [.632,.733],[.744,.676],[.827,.627],[.829,.325],[.774,.25],[.402,.23],[-.402,.23],[-.774,.25],[-.829,.325]],1);
  const mirror=(points)=>points.map(([x,y])=>[-x,y]).reverse();
  fascia(paint,'Front bumper with open ducts',outer,frontDepth,[kidney,mirror(kidney),intake,mirror(intake)]);
  const recessed=(x,y)=>frontDepth(x,y)-.073;
  for(const [outline,intakePart] of [[kidney,false],[mirror(kidney),false],[intake,true],[mirror(intake),true]]) {
    rimBand(intakePart?carbon:satin,intakePart?'Outer duct cheek':'Kidney grille bevel',outline,
      (x,y)=>frontDepth(x,y)+.004,recessed,intakePart?.057:.030);
    fascia(shadow,'Recessed radiator pocket',outline,recessed);
    const side=Math.sign(outline[0][0]);
    for(let i=0;i<(intakePart?3:7);i++) {
      const y=intakePart?.328+i*.056:.322+i*.052;
      const a=side*(intakePart?.47:.060),b=side*(intakePart?.777:.293+Math.min(i,4)*.012);
      trim(intakePart?carbon:satin,'Angled grille louvres',[[a,y,frontDepth(a,y)-.036],[(a+b)/2,y+.006,frontDepth((a+b)/2,y)-.018],
        [b,y+.013,frontDepth(b,y)-.038]],intakePart?.013:.008);
    }
  }
  for(const side of [-1,1]){
    const path=kidney.map(([x,y])=>[side*x,y,frontDepth(side*x,y)+.009]);
    trim(spec.apex?carbon:polished,'Polished grille edge',[...path,path[0]],.006);
    trim(satin,'Shoulder crease',Array.from({length:16},(_,i)=>{
      const [x,y,z]=flank(-.84+i*.113,side,.785);
      return [x+side*.003,y,z];
    }),.004);
    trim(carbon,'Sill extension',[[side*.847,.235,-.91],[side*.88,.218,0],[side*.864,.234,.971]],.026);
  }
  const splitter=fillet([[-.814,.211],[-.807,.265],[-.471,.266],[-.355,.235],[.355,.235],[.471,.266],[.807,.265],[.814,.211]],1);
  fascia(carbon,'Lower carbon splitter',splitter,(x,y)=>frontDepth(x,y)+.017);
  for(const s of [-1,1]) {
    const x=n=>s*n;
    const surround=fillet([[x(.397),.674],[x(.529),.734],[x(.783),.711],[x(.894),.632],[x(.809),.609],[x(.568),.633]],1);
    fascia(lens,'Angled headlamp cover',surround,(x,y)=>frontDepth(x,y)+.009);
    for(const start of [.485,.666]) {
      trim(head,'Angular daytime light',[
        [x(start),.675,frontDepth(x(start),.675)+.018],
        [x(start+.065),.654,frontDepth(x(start+.065),.654)+.023],
        [x(start+.136),.696,frontDepth(x(start+.136),.696)+.019],
      ],.009);
      fascia(head,'LED projector',fillet([[x(start+.015),.685],[x(start+.055),.699],[x(start+.085),.689],[x(start+.043),.672]],1),
        (x,y)=>frontDepth(x,y)+.015);
    }
    trim(indicators[s<0?0:1],'Front indicator',[
      [x(.760),.684,frontDepth(x(.760),.684)+.022],[x(.820),.659,frontDepth(x(.820),.659)+.021],
    ],.006);
  }

  const tailOutline=fillet([[-.821,.626],[-.664,.716],[-.383,.773],[.383,.773],[.664,.716],[.821,.626],
    [.847,.355],[.713,.236],[-.713,.236],[-.847,.355]],1);
  fascia(paint,'Rear bumper and tail deck',tailOutline,rearDepth,[],true);
  const rearValance=fillet([[-.706,.251],[-.685,.410],[-.458,.390],[-.293,.324],[.293,.324],[.458,.390],[.685,.410],[.706,.251]],1);
  fascia(carbon,'Rear carbon diffuser',rearValance,(x,y)=>rearDepth(x,y)-.032,[],true);
  for(let i=-2;i<=2;i++) {
    surface(body,carbon,'Diffuser fins',5,3,(u,v)=>{
      const x=i*.108+(v-.5)*.025,y=.263+Math.sin(Math.PI*u)*.039;
      return [x,y,-l+.073-u*.124];
    });
  }
  surface(body,carbon,'Raised carbon ducktail',24,8,(u,v)=>{
    const x=(u*2-1)*.76, y=.797+.019*(1-(x/.76)**2)+v*.031;
    return [x,y,-l+.194-v*.128+.038*(x/.76)**2];
  });
  for(const s of [-1,1]) {
    const x=n=>s*n;
    const contour=fillet([[x(.329),.659],[x(.526),.691],[x(.794),.728],[x(.868),.674],
      [x(.754),.642],[x(.496),.627],[x(.349),.625]],1);
    fascia(lens,'Smoked tail lens',contour,(x,y)=>rearDepth(x,y)-.012,[],true);
    for(const drop of [0,.020]) trim(brake,'Slim rear LED',[
      [x(.352),.648-drop,rearDepth(x(.352),.648-drop)-.023],
      [x(.575),.670-drop,rearDepth(x(.575),.670-drop)-.023],
      [x(.785),.700-drop,rearDepth(x(.785),.700-drop)-.025],
    ],.007);
    trim(indicators[s<0?0:1],'Rear indicator',[[x(.61),.641,rearDepth(x(.61),.641)-.025],
      [x(.768),.662,rearDepth(x(.768),.662)-.025]],.005);
    trim(reverse,'Reverse blade',[[x(.396),.634,rearDepth(x(.396),.634)-.024],
      [x(.473),.645,rearDepth(x(.473),.645)-.024]],.005);
    for(const offset of [.509,.633]) {
      const center=x(offset);
      const pipe=new T.LatheGeometry([
        [.049,-.070],[.053,-.041],[.052,.006],[.047,.012],[.041,.010],[.040,-.063],
      ].map(([radius,depth])=>new T.Vector2(radius,depth)),24);
      pipe.rotateX(-Math.PI/2);
      pipe.translate(center,.298,rearDepth(center,.298)-.043);
      add(body,polished,'Hollow exhaust tip',pipe);
    }
  }

  trim(polished,'Deck emblem',[[0,.71,-l+.001],[.042,.685,-l+.001],[0,.66,-l+.001],[-.042,.685,-l+.001],[0,.71,-l+.001]],.006);
  for(const s of [-1,1]){
    trim(brake,'Corner reflector',[[s*.752,.438,rearDepth(s*.752,.438)-.015],
      [s*.796,.454,rearDepth(s*.796,.454)-.015],[s*.808,.504,rearDepth(s*.808,.504)-.015]],.009);
    trim(satin,'Rear apron blade',[[s*.295,.412,rearDepth(s*.295,.412)-.019],[s*.595,.443,rearDepth(s*.595,.443)-.019]],.006);
  }
  if(spec.apex) {
    for(const side of [-1,1]) trim(carbon,'Wing support',[[side*.51,.80,-2.16],[side*.51,1.013,-2.22]],.034);
    surface(body,carbon,'Club wing',8,24,(u,v)=>[(v*2-1)*.865,1.017+.028*Math.cos(u*Math.PI)-.048*(v-.5)**2,-2.328+u*.227]);
  }
  const [rear,rearTop,frontTop,front]=spec.cabin;
  const top=spec.roof-.072, base=.852;
  const rail=.594, hip=.729;
  function windowPoint(x,t,frontWindow) {
    const lowerZ=frontWindow?front:rear, upperZ=frontWindow?frontTop:rearTop;
    const direction=frontWindow?1:-1;
    return [
      x*T.MathUtils.lerp(hip,rail,t),
      T.MathUtils.lerp(base,top,t)+Math.sin(Math.PI*t)*.015*(1-x*x)-.022*x*x,
      T.MathUtils.lerp(lowerZ,upperZ,t)+direction*.078*(1-x*x),
    ];
  }
  surface(body,glass,'Curved laminated windshield',12,24,(u,v)=>windowPoint(v*2-1,u,true));
  if(!spec.openTop) {
    surface(body,glass,'Fastback rear glass',12,24,(u,v)=>windowPoint(v*2-1,u,false),true);
    surface(body,carbon,'Double-curvature carbon roof',22,24,(u,v)=>{
      const across=v*2-1,z=T.MathUtils.lerp(rearTop-.045,frontTop+.05,u);
      return [across*(rail+.023+.024*Math.sin(Math.PI*u)),top+.012+.062*Math.sin(Math.PI*u)**.69-.026*across**2,z];
    });
  } else {
    trim(satin,'Reinforced windshield surround',[
      windowPoint(-1,0,true),windowPoint(-1,1,true),windowPoint(-.5,1,true),
      windowPoint(0,1,true),windowPoint(.5,1,true),windowPoint(1,1,true),windowPoint(1,0,true),
    ],.022);
    surface(body,carbon,'Folded roof cover',20,20,(u,v)=>{
      const across=v*2-1;
      return [across*.738,.871+.049*Math.sin(Math.PI*u)-.029*across**2,-1.87+u*.43];
    });
    for(const side of [-1,1]) {
      trim(satin,'Rear roll hoop',[[side*.18,.862,-1.437],[side*.22,1.009,-1.466],
        [side*.329,1.063,-1.473],[side*.481,1.024,-1.468],[side*.509,.873,-1.448]],.025);
    }
  }
  for(const s of [-1,1]) {
    const side=(width,y,z)=>[s*width,y,z];
    const pillarZ=-.53;
    const lowerRear=rear+.041;
    if(!spec.openTop) {
      surface(body,glass,'Frameless door glass',7,16,(u,v)=>side(
        T.MathUtils.lerp(hip,rail,v)+.013*Math.sin(Math.PI*v)*Math.sin(Math.PI*u),
        T.MathUtils.lerp(base,top-.020,v),T.MathUtils.lerp(pillarZ+.026,T.MathUtils.lerp(front,frontTop,v),u)),s<0);
      surface(body,glass,'Rear quarter glass',7,13,(u,v)=>side(T.MathUtils.lerp(hip,rail,v),T.MathUtils.lerp(base,top-.024,v),
        T.MathUtils.lerp(T.MathUtils.lerp(lowerRear,rearTop,v),pillarZ-.029,u)),s<0);
      surface(body,paint,'Rear quarter shoulder',12,8,(u,v)=>{
        const [x,y,z]=windowPoint(s,v,false);
        return [x+s*.021*Math.sin(Math.PI*u),y-.025*u,z+u*(.165-.054*v)];
      },s>0);
      trim(paint,'Rear sail panel',[side(hip,base,lowerRear+.05),side(rail,top-.049,rearTop+.044)],.064);
      trim(paint,'Front roof post',[side(hip,base,front),side(rail,top-.021,frontTop)],.034);
      trim(satin,'Window frame',[side(hip,base,lowerRear),side(rail,top-.019,rearTop),
        side(rail,top-.019,frontTop),side(hip,base,front)],.013);
      trim(shadow,'B-pillar',[side(hip,base,pillarZ),side(rail,top-.018,pillarZ-.019)],.027);
    }
    trim(satin,'Beltline trim',[side(hip,base,lowerRear),side(hip,base,front)],.008);
    const mirrorZ=front-.128;
    surface(body,paint,'Aerodynamic mirror housing',16,14,(u,v)=>{
      const a=u*Math.PI,t=v*2*Math.PI;
      return [s*(w+.042+.058*Math.cos(a)),.893+.039*Math.sin(a)*Math.sin(t),
        mirrorZ+.076*Math.sin(a)*Math.cos(t)];
    },s<0);
    surface(body,polished,'Mirror glass',8,14,(u,v)=>{
      const a=u*Math.PI,t=v*2*Math.PI;
      return [s*(w+.044+.053*Math.cos(a)),.893+.032*Math.sin(a)*Math.sin(t),
        mirrorZ-.059-.012*Math.sin(a)*Math.cos(t)];
    },s>0);
    trim(carbon,'Mirror pedestal',[side(hip,.864,mirrorZ),side(w+.018,.883,mirrorZ)],.020);
  }

  // Upholstery and trim are compound curved patches, with split front bucket seats and a separate console.
  surface(body,leather,'Sculpted dashboard',15,25,(u,v)=>{
    const f=v*2-1;
    return [f*.690,.878+.069*Math.sin(Math.PI*u)*(.64+.36*(1-Math.abs(f))),front-.405+u*.383-.034*f*f];
  });
  surface(body,screen,'Curved instrument display',5,18,(u,v)=>{
    const x=-.53+v*.828;
    return [x,.951+u*.111-.018*(v-.5)**2,front-.373+u*.026+.046*(v-.46)**2];
  });
  surface(body,carbon,'Floating centre console',20,10,(u,v)=>[
    (v*2-1)*(.119-.019*u),.689+.071*u+.017*Math.sin(Math.PI*v),-.559+u*1.155,
  ]);
  for(const s of [-1,1]) {
    const cx=s*.362;
    surface(body,bolster,'Bucket seat cushion',16,16,(u,v)=>{
      const f=v*2-1;
      return [cx+f*(.207-.032*u),.615+.043*Math.sin(Math.PI*u)+.056*Math.abs(f)**3,-.446+u*.552];
    });
    surface(body,bolster,'Winged seatback',20,16,(u,v)=>{
      const f=v*2-1;
      return [cx+f*(.209-.108*u),.647+u*.498,-.443-.152*u+.067*Math.abs(f)**3];
    },true);
    surface(body,leather,'Rear seat',13,12,(u,v)=>[cx+(v*2-1)*.235,.598+.030*Math.sin(Math.PI*u),-1.37+u*.548]);
  }
  const steering=new T.Group();
  steering.name='SteeringWheel';
  steering.position.set(-.345,.977,front-.452);
  steering.rotation.x=-.21;
  body.add(steering);
  add(steering,leather,'Stitched steering rim',new T.TorusGeometry(.147,.018,8,38));
  for(const side of [-1,1]) {
    const spokes=curve([[0,-.012,0],[side*.091,-.008,-.013],[side*.142,.016,-.007]]);
    add(steering,satin,'Scalloped steering spoke',new T.TubeGeometry(spokes,12,.013,8,false));
  }
  add(steering,leather,'Steering hub',new T.LatheGeometry([
    [.014,-.013],[.052,-.014],[.062,.002],[.046,.018],[.006,.019],
  ].map(([radius,y])=>new T.Vector2(radius,y)),25)).rotation.x=Math.PI/2;

  for(const s of [-1,1]) for(const frontWheel of [true,false]) {
    const pivot=new T.Group(), rolling=new T.Group();
    pivot.name=`Wheel_${frontWheel?'F':'R'}${s<0?'L':'R'}`;
    rolling.name='Rolling'; pivot.add(rolling);
    const z=frontWheel?frontAxle:rearAxle;
    pivot.position.set(s*spec.track[frontWheel?0:1]/2,r,z);
    car.add(pivot);
    const half=frontWheel?.1375:.1425;
    const tireProfile=[[.746,-.75],[.792,-.98],[.905,-1],[.967,-.88],[1,-.65],[1,.65],[.967,.88],[.905,1],[.792,.98],[.746,.75]];
    const tire=new T.LatheGeometry(tireProfile.map(([k,a])=>new T.Vector2(r*k,half*a)),48);
    tire.rotateZ(Math.PI/2);
    add(rolling,rubber,'Low-profile performance tyre',tire);
    const rimProfile=[[.231,-.72],[.73,-.79],[.747,-.64],[.747,.78],[.742,.91],[.721,.99],[.702,.95],[.697,-.61]];
    const barrel=new T.LatheGeometry(rimProfile.map(([k,a])=>new T.Vector2(r*k,half*a)),42);
    barrel.rotateZ(Math.PI/2);
    add(rolling,rim,'Forged black wheel barrel',barrel);
    const disk=new T.LatheGeometry([[.018,.043],[.203,.043],[.212,.069],[r*.578,.069],[r*.579,.090],[.183,.09],[.161,.102],[.018,.102]]
      .map(([rad,depth])=>new T.Vector2(rad,s*depth)),38);
    disk.rotateZ(-Math.PI/2);
    add(rolling,rotor,'Ventilated brake rotor',disk);
    for(let i=0;i<10;i++) {
      const {geometry:spoke,center,angle}=performanceSpoke(spec,r,s,i);
      const part=add(rolling,rim,'Spoke',spoke);
      part.position.set(...center);
      part.rotation.x=angle;
    }
    const cap=new T.LatheGeometry([[.003,.132],[.050,.132],[.059,.124],[.057,.112],[.003,.112]]
      .map(([radius,depth])=>new T.Vector2(radius,s*depth)),22);
    cap.rotateZ(-Math.PI/2);
    add(rolling,rim,'Forged hub cover',cap);
    surface(pivot,caliper,'Fixed red brake caliper',10,8,(u,v)=>{
      const angle=.53+u*.58,rad=.169+.051*Math.sin(Math.PI*v);
      return [s*(.106+.028*Math.sin(Math.PI*v)),Math.cos(angle)*rad,Math.sin(angle)*rad];
    },s>0);
  }

  for(const [material,parts] of collectBodyParts(body)) {
    const geometries=parts.map((part)=>{
      part.updateMatrix();
      const g=part.geometry.clone().applyMatrix4(part.matrix);
      for(const key of Object.keys(g.attributes)) if(!['position','normal','uv'].includes(key)) g.deleteAttribute(key);
      if(!g.index) {
        const indexed=mergeVertices(g); g.dispose();
        if(!indexed.getAttribute('uv')) indexed.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(indexed.attributes.position.count*2),2));
        return indexed;
      }
      if(!g.getAttribute('uv')) g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
      return g;
    });
    const merged=mergeGeometries(geometries);
    geometries.forEach((g)=>g.dispose());
    body.remove(...parts);
    if(!merged) throw new Error('Could not merge '+material.name);
    add(body,material,material.name,merged);
  }

  const hull=spec.footprint, n=hull.length;
  const vertices=[.16,.91].flatMap((y)=>hull.map(([x,z])=>[x,y,z]));
  const indices=[];
  for(let i=1;i<n-1;i++) indices.push(0,i,i+1,n,n+i+1,n+i);
  for(let i=0;i<n;i++) {
    const j=(i+1)%n;
    indices.push(i,j,i+n,j,j+n,i+n);
  }
  add(car,shadow,'CollisionHull',geometry(vertices,indices)).userData.collision=true;
  return car;
}

function collectBodyParts(body) {
  const buckets=new Map();
  for(const part of body.children) {
    if(!part.isMesh||part.name==='SteeringWheel') continue;
    if(!buckets.has(part.material)) buckets.set(part.material,[]);
    buckets.get(part.material).push(part);
  }
  return buckets;
}
