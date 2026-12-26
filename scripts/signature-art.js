import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { combineStaticBody } from './premium-art.js';

const {lerp,clamp,smoothstep}=T.MathUtils;
const {sin,cos,PI,abs,exp,sqrt}=Math;
const sides=[-1,1];
const samples=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const bell=(x,center,scale)=>exp(-(((x-center)/scale)**2));

// Interpolate the width and height stations with horizontal tangents at extrema.
function loft(rows,z){
  const i=clamp(rows.findIndex(p=>p[0]>=Math.min(z,rows.at(-1)[0]))-1,0,rows.length-2);
  const a=rows[i],b=rows[i+1],span=b[0]-a[0],t=clamp((z-a[0])/span,0,1);
  return a.slice(1).map((y,index)=>{
    const k=index+1;
    const slope=(p,q)=>(q[k]-p[k])/(q[0]-p[0]);
    const tangent=(j)=>{
      if(!rows[j-1]||!rows[j+1])return slope(a,b);
      const u=slope(rows[j-1],rows[j]),v=slope(rows[j],rows[j+1]);
      return u*v<=0?0:2*u*v/(u+v);
    };
    return lerp(y,b[k],t*t*(3-2*t))+span*t*(1-t)*((1-t)*tangent(i)-t*tangent(i+1));
  });
}

export function sculptSignature(spec){
  const car=new T.Group(),body=new T.Group();
  body.name='SprungBody';car.add(body);
  const rs=spec.style==='falco',lux=spec.style==='regent',gt=spec.style==='vesper',muscle=spec.style==='havoc';
  const w=spec.width/2,l=spec.length/2,r=spec.wheel,F=l-spec.frontOverhang,R=F-spec.base;
  const [rear,back,top,front]=spec.cabin;
  const finish=(name,color,metalness=.25,roughness=.35,extra={})=>
    new T.MeshStandardMaterial({name,color,metalness,roughness,...extra});
  const paint=finish('Paint',spec.color,.55,.17),trim=finish('Piano black',0x0c1219,.52,.19);
  const inset=finish('Duct lining',0x04070b,0,.78),metal=finish('Brightwork',0xc8d0d5,.91,.17);
  const gunmetal=finish('Titanium',0x434c59,.77,.26),lens=finish('Lamp housing',0x0c1924,.38,.15);
  const glass=finish('Glass',0x213443,.28,.10,{side:T.DoubleSide,transparent:true,opacity:.78});
  const seat=finish('Seat upholstery',0x261e21,.03,.58),dash=finish('Nappa',0x131820,.05,.64);
  const light=(name,color,emissive)=>finish(name,color,.14,.18,{emissive,emissiveIntensity:.46});
  const led=light('Headlight',0xf0fbff,0xb9e0ff),red=light('BrakeLight',0xc70a1e,0xff1026);
  const white=light('ReverseLight',0xc9d1dd,0xfffaff);
  const blink=sides.map(s=>light(s>0?'LeftIndicator':'RightIndicator',0xd66616,0xff8300));
  const rubber=finish('Rubber',0x111318,.02,.75),rim=finish('Alloy',0x939ead,.85,.24);
  const rotor=finish('Brake rotor',0x383c44,.76,.43),caliper=finish('Ceramic calipers',gt?0xd8e329:lux?0x252e3f:0xd4161c,.37,.27);
  const add=(m,g,x=0,y=0,z=0,parent=body,name=m.name)=>{
    const obj=new T.Mesh(g,m);obj.name=name;obj.position.set(x,y,z);parent.add(obj);return obj;
  };
  function box(m,x,y,z,a,b,d,round=.01,parent=body,name){
    const geo=new RoundedBoxGeometry(a,b,d,1,round);
    geo.deleteAttribute('uv');
    return add(m,mergeVertices(geo),x,y,z,parent,name);
  }
  function oval(m,x,y,z,a,b,d,parent=body){
    const part=add(m,new T.SphereGeometry(1,24,12),x,y,z,parent);
    part.scale.set(a,b,d);return part;
  }
  function line(m,points,radius=.006,loop=false){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),loop);
    return add(m,new T.TubeGeometry(path,Math.max(5,points.length*2),radius,6,loop));
  }
  function patch(m,n,k,fn,flip=false){
    const vertices=[],indices=[];
    for(let i=0;i<=n;i++) for(let j=0;j<=k;j++){
      vertices.push(...fn(i/n,j/k));
      if(i*j===0)continue;
      const a=(i-1)*(k+1)+j-1,b=a+k+1;
      if(flip)indices.push(a,a+1,b,b,a+1,b+1);
      else indices.push(a,b,a+1,b,b+1,a+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setIndex(indices);g.computeVertexNormals();return add(m,g);
  }

  // Body stations are [depth, half-width fraction, shoulder height, hood height].
  const stations=[
    [-l,muscle?.92:lux?.86:.80,muscle?.82:lux?.80:gt?.705:.68,muscle?.91:lux?.89:gt?.823:.765],
    [-l+.24,muscle?.98:.951,muscle?.874:lux?.846:.775,muscle?.94:lux?.923:.837],
    [R,1,muscle?.875:lux?.88:gt?.817:.83,muscle?.954:lux?.94:.866],
    [-.62,muscle?.967:lux?.958:.917,muscle?.83:lux?.818:.722,muscle?.94:lux?.918:.828],
    [.31,muscle?.964:lux?.949:.917,muscle?.822:lux?.804:.708,muscle?.946:lux?.937:.835],
    [F,.996,muscle?.844:lux?.852:gt?.779:.766,muscle?.949:lux?.948:gt?.858:.751],
    [l-.35,muscle?.986:lux?.966:.926,muscle?.792:lux?.773:gt?.721:.646,muscle?.877:lux?.865:gt?.735:.609],
    [l,muscle?.925:lux?.871:gt?.843:.797,muscle?.728:lux?.702:gt?.652:.49,muscle?.82:lux?.799:gt?.641:.523]
  ];
  function section(z){
    const profile=loft(stations,z);
    // Roll the last 15 cm around each corner into the bumper.
    const t=clamp((l-abs(z))/.15,0,1);
    profile[0]+=(muscle?.036:.067)*(sqrt(t)-t);
    return profile;
  }
  const apron=(s,x,y)=>s*(l-.013-(x/w)**2*(muscle?.074:lux?.117:s>0?.226:.14)
    -.038*((y-.48)/.36)**2+.009*bell(y,.384,.051));
  const endZ=(z,x,y)=>z+(apron(Math.sign(z),x,y)-Math.sign(z)*l)*smoothstep(abs(z),l-.54,l);
  function crown(z,f){
    const [width,shoulder,h]=section(z),x=f*width*w;
    const roll=abs(f),arch=bell(z,F,.65)+bell(z,R,.54);
    const y=lerp(h,shoulder,roll**(muscle?7:lux?4:2.6))+.024*(1-roll**16)
      +bell(roll,.774,.17)*(1-roll**8)*((rs?.112:gt?.068:.026)*arch+.021)
      +bell(roll,muscle?.39:.48,.056)*smoothstep(z,.72,1.09)*smoothstep(l-z,0,.37)*.016;
    return [x,y,endZ(z,x,y)];
  }
  const archRadius=r+.036;
  function sill(z){
    const gap=Math.min(abs(z-F),abs(z-R));
    if(gap<archRadius)return r+sqrt(archRadius**2-gap**2);
    return .163+.025*smoothstep(abs(z),l-.49,l);
  }
  function sideAt(s,z,t,extra=0){
    const [width,shoulder]=section(z),y=lerp(sill(z),shoulder,t);
    const door=bell(z,0,.94);
    const x=s*(width*w*(.922+.078*t+.029*sin(PI*t)-door*(gt?.072:rs?.05:.03)*sin(PI*t)**2)
      +.009*bell(t,.84,.083)-.014*t**14+.014*t+extra);
    return [x,y,endZ(z,x,y)];
  }
  patch(paint,96,48,(u,v)=>crown((u*2-1)*l,v*2-1));
  // Include both vertical edges in the arch samples to keep the wheel gaps clean.
  const rows=[];
  let start=-l;
  for(const axle of [R,F]){
    rows.push(...samples(27,t=>lerp(start,axle-archRadius,t)));
    rows.push(...samples(40,t=>axle-(archRadius-.00001)*cos(t*PI)));
    start=axle+archRadius;
  }
  rows.push(...samples(22,t=>lerp(start,l,t)));
  for(const s of sides){
    patch(paint,rows.length-1,12,(u,v)=>sideAt(s,rows[Math.round(u*(rows.length-1))],v),s>0);
    for(const axle of [R,F]){
      const arc=u=>sideAt(s,axle-(archRadius-.00001)*cos(u*PI),0);
      patch(inset,40,3,(u,v)=>{
        const [x,y,z]=arc(u);return [x-s*v*.29,y-.008,z];
      },s<0);
      line(paint,samples(32,arc),.012);
      const well=add(inset,new T.CircleGeometry(archRadius,36),s*(w-.31),r,axle);
      well.rotation.y=s*PI/2;
    }
    const belt=(z,t)=>sideAt(s,z,t,.003);
    const dz=R+archRadius+.065,ez=F-archRadius-.079;
    line(trim,[belt(dz,.99),belt(dz+.038,.57),belt(dz+.089,.21),...samples(14,u=>belt(lerp(dz+.133,ez-.107,u),.136)),belt(ez-.035,.22),belt(ez,.6),belt(ez-.016,.99)],.0035);
    line(lux?metal:trim,samples(22,u=>belt(lerp(dz-.038,ez+.045,u),.046)),lux?.011:.023);
    line(lux?metal:gunmetal,samples(6,u=>sideAt(s,dz+.12+.18*u,.898,.012)),.014);
    for(let j=0;j<(gt?3:lux?1:0);j++){
      line(j?gunmetal:metal,samples(8,t=>belt(ez-.34*t,.78-.047*j-.052*t)),.009);
    }
    line(inset,samples(28,u=>{
      const [x,y,z]=crown(lerp(front+.065,l-.135,u),s*(rs?.565-.12*u:.72-.135*u));
      return [x,y+.003,z];
    }),.003);
  }
  for(const s of sides){
    patch(paint,48,16,(u,v)=>{
      const f=u*2-1,[x,y]=crown(l*s,f),height=lerp(sill(l*s),y,v);
      const xx=x*(.922+.078*v+.029*sin(PI*v)-.014*v**14+.014*v);
      return [xx,height,apron(s,xx,height)];
    },s<0);
    patch(trim,38,5,(u,v)=>{
      const x=(u*2-1)*w*(muscle?.87:.777);
      return [x,.155+.04*v,apron(s,x,.184)+s*(.03-.028*v)];
    },s<0);
  }
  box(inset,0,.176,0,w*1.55,.09,spec.length-.38,.038);

  // Shared window edges keep the windscreens, pillars and roof rail flush.
  const hip=w*(muscle?.854:lux?.824:.788),rail=w*(muscle?.718:lux?.674:.64);
  const peak=spec.roof;
  const windowBase=muscle?.888:lux?.867:rs?.809:.79;
  function roofEdge(t){
    return [rail+.047*sin(t*PI),peak-.087+(muscle?.036:.052)*sin(t*PI),lerp(back,top,t)];
  }
  function roof(u,f){
    const [radius,height,z]=roofEdge(u);
    return [radius*f,height+.033*(1-f*f),z+.046*(2*u-1)*(1-f*f)];
  }
  function screen(end,t,f){
    const hood=end>0?front:rear;
    const [x,y,z]=roof(end>0?1:0,f);
    return [lerp(hip*f,x,t),lerp(windowBase+.016*(1-f*f),y,t)+
      (end<0&&rs?.065:.02)*sin(PI*t),lerp(hood+end*.082*(1-f*f),z,t)+end*.022*sin(PI*t)];
  }
  patch(muscle?trim:paint,28,30,(u,v)=>roof(u,v*2-1));
  for(const end of sides){
    patch(glass,16,30,(t,v)=>screen(end,t,v*2-1),end>0);
    line(trim,samples(20,t=>screen(end,0,t*2-1)),.013);
    line(paint,samples(20,t=>screen(end,1,t*2-1)),.013);
    // Fill the gap between the curved cowl and the glass.
    patch(paint,28,5,(u,v)=>{
      const [x,y,z]=screen(end,0,u*2-1);
      const h=crown(z,x/(section(z)[0]*w))[1];
      return [x,lerp(h-.02,y,v),z+end*(1-v)*.095];
    },end<0);
  }
  for(const s of sides){
    const sideWindow=(u,v)=>{
      const a=screen(-1,v,s),b=screen(1,v,s);
      const [width,h]=roofEdge(u);
      return [s*(lerp(hip,width,v)+.033*sin(v*PI)*sin(u*PI)),
        lerp(a[1],b[1],u)+(h-peak+.087)*v-.012*sin(PI*u)*(1-v),lerp(a[2],b[2],u)];
    };
    const panelEnd=muscle?.242:lux?.164:gt?.202:.15;
    patch(paint,12,12,(u,v)=>sideWindow(panelEnd*u,v),s>0);
    patch(glass,28,14,(u,v)=>sideWindow(lerp(panelEnd,1,u),v),s>0);
    patch(paint,44,6,(u,v)=>{
      const [x,y,z]=sideWindow(u,0);
      const edge=crown(z,s*.94);
      return [lerp(x,edge[0],v),lerp(y,edge[1]-.013,v)+.012*sin(v*PI),z];
    },s<0);
    line(paint,samples(22,u=>sideWindow(u,1)),.027);
    line(paint,samples(14,v=>sideWindow(0,v)),.028);
    line(paint,samples(14,v=>sideWindow(1,v)),.031);
    for(const v of [0,1])line(lux?metal:trim,samples(24,t=>sideWindow(lerp(panelEnd,1,t),v)),v?.013:.011);
    line(trim,samples(12,v=>sideWindow(.477-.038*v,v)),lux?.013:.021);
    line(lux?metal:trim,samples(12,v=>sideWindow(panelEnd,v)),.012);
    const mz=front-.241;
    line(trim,[[s*hip,windowBase,mz],[s*w*.946,windowBase+.013,mz],[s*w*1.04,windowBase+.083,mz]],.022);
    oval(gt?trim:paint,s*(w+.045),windowBase+.09,mz,.129,.061,.088);
    oval(trim,s*(w+.045),windowBase+.075,mz-.024,.128,.049,.079);
    oval(metal,s*(w+.045),windowBase+.082,mz-.088,.103,.037,.019);
  }

  // End panels use the same depth function as the bumper. Raised bezels and
  // horizontal vanes follow its curvature all the way to the outer corners.
  const point=(end,x,y,out=.012)=>[x,y,apron(end,x,y)+end*out];
  function panel(end,m,outline,out=.012,rimMat=null,radius=.008){
    const points=new T.CatmullRomCurve3(outline.map(([x,y])=>new T.Vector3(x,y,0)),true);
    const center=points.points.reduce((acc,p)=>acc.add(p),new T.Vector3()).divideScalar(outline.length);
    const contour=u=>points.getPoint(u);
    const clockwise=T.ShapeUtils.isClockWise(outline.map(([x,y])=>new T.Vector2(x,y)));
    patch(m,48,8,(u,v)=>{
      const p=contour(u).lerp(center,v);
      return point(end,p.x,p.y,out);
    },clockwise===(end>0));
    if(rimMat)line(rimMat,samples(47,u=>{
      const p=contour(u*47/48);return point(end,p.x,p.y,out+.006);
    }),radius,true);
  }
  const face=(end,m,xy,d=.03,radius=.008)=>line(m,xy.map(([x,y])=>point(end,x,y,d)),radius);
  function ring(end,x,y,a,b,m,d,rad){
    line(m,samples(31,t=>point(end,x+a*cos(t*PI*31/16),y+b*sin(t*PI*31/16),d)),rad,true);
  }
  function projector(x,y,size,halo){
    const z=apron(1,x,y)-.019;
    const yaw=Math.atan((muscle?.14:.27)*x);
    oval(inset,x,y,z+.014,size*1.13,size*1.13,.043).rotation.y=yaw;
    oval(lens,x,y,z+.034,size*.9,size*.9,.038).rotation.y=yaw;
    ring(1,x,y,size,size,gunmetal,.048,.011);
    ring(1,x,y,size*.81,size*.81,halo?led:metal,.067,.006);
    if(lux||rs){
      for(let j=0;j<4;j++){
        const a=j*PI/2+PI/4;
        oval(led,x+cos(a)*size*.47,y+sin(a)*size*.47,z+.074,.016,.013,.009);
      }
    }else oval(led,x,y,z+.074,.025,.025,.009);
  }
  const grille=lux?[[0,.735],[.344,.715],[.399,.659],[.34,.392],[.267,.35],[0,.343]]:
    gt?[[0,.606],[.39,.585],[.62,.521],[.53,.341],[.32,.26],[0,.254]]:
    muscle?[[0,.719],[.745,.712],[.799,.665],[.756,.501],[.62,.481],[0,.475]]:
    [[0,.411],[.281,.418],[.38,.384],[.325,.256],[.23,.238],[0,.244]];
  panel(1,inset,[...grille,...grille.slice(1,-1).reverse().map(([x,y])=>[-x,y])],.016,lux||gt?metal:trim,lux?.014:.01);
  if(lux){
    for(const d of sides)for(let i=-12;i<=12;i++){
      const xAt=y=>i*.053+d*(y-.53)*.8;
      const path=samples(28,t=>.363+t*.332)
        .filter(y=>abs(xAt(y))<.32+.17*(y-.36))
        .map(y=>point(1,xAt(y),y,.031));
      if(path.length>1)line(metal,[path[0],path[Math.floor(path.length/2)],path.at(-1)].filter((p,j)=>j!==1||path.length>2),.0034);
    }
    panel(1,trim,[[-.38,.296],[-.31,.227],[.31,.227],[.38,.296],[0,.303]],.018,metal,.005);
  }else{
    for(let i=0;i<(gt?8:4);i++){
      const y=gt?.295+i*.038:muscle?.526+i*.047:.276+i*.036;
      const span=gt?.366+.192*sin((i+.5)*PI/8):muscle?.408:.299;
      line(gt?gunmetal:trim,samples(14,t=>point(1,(t*2-1)*span,y,.031)),gt?.009:.007);
    }
  }
  if(muscle){
    panel(1,inset,[[-.58,.369],[-.48,.222],[.48,.222],[.58,.369],[0,.403]],.018,trim,.014);
    for(const s of sides){
      patch(trim,26,5,(u,v)=>{
        const [x,y,z]=crown(lerp(front+.09,l-.02,u),s*(.041+.204*v));return [x,y+.005,z];
      },s<0);
      patch(trim,18,4,(u,v)=>{
        const [x,y,z]=crown(lerp(-l,rear-.086,u),s*(.041+.204*v));return [x,y+.005,z];
      },s<0);
    }
    box(trim,0,.956,1.5,.491,.086,.497,.041);
    box(inset,0,.954,1.745,.388,.052,.015);
  }
  if(rs){
    for(let i=0;i<8;i++){
      const z=-l+.118+.041*i;
      line(trim,samples(10,t=>{
        const [x,y,pz]=crown(z,.81*(t-.5));return [x,y+.009,pz];
      }),.011);
    }
  }
  if(!muscle){
    const p=crown(l-(rs?.437:.194),0);
    oval(metal,p[0],p[1]+.01,p[2],.052,.011,.036);
    oval(trim,p[0],p[1]+.016,p[2],.032,.009,.022);
  }
  for(const s of sides){
    const turn=blink[s<0?0:1];
    const half=points=>points.map(([x,y])=>[x*s,y]);
    if(rs){
      // Upright oval lamps sit on inclined, raised fender pods.
      const x=s*.578,y=.661,z=l-.285;
      const tilt=-.84;
      const optic=(m,a,b,d,offset)=>{
        const part=oval(m,x,y-sin(tilt)*offset,z+cos(tilt)*offset,a,b,d);
        part.rotation.x=tilt;
      };
      optic(paint,.176,.246,.111,-.056);
      optic(trim,.142,.19,.054,-.004);
      optic(lens,.126,.169,.039,.02);
      const lensPoint=(u,v,h)=>[x+u,y+cos(tilt)*v-sin(tilt)*h,z+sin(tilt)*v+cos(tilt)*h];
      line(led,samples(31,t=>lensPoint(.118*cos(PI*31*t/16),.153*sin(PI*31*t/16),.044)),.008,true);
      for(const a of sides)for(const b of sides){
        const p=lensPoint(a*.049,b*.067,.062);
        oval(led,...p,.022,.016,.01).rotation.x=tilt;
      }
    }else if(lux){
      projector(s*.527,.618,.107,true);projector(s*.728,.623,.072,true);
    }else if(muscle){
      projector(s*.519,.6,.086,true);projector(s*.707,.6,.086,true);
    }else{
      const outline=half([[.386,.596],[.56,.676],[.798,.674],[.747,.589],[.52,.559]]);
      panel(1,lens,outline,.018,trim);
      face(1,led,half([[.409,.597],[.583,.656],[.757,.655],[.704,.611]]),.044,.011);
      for(let i=0;i<3;i++)oval(led,...point(1,s*(.554+i*.05),.607+i*.004,.04),.019,.014,.014);
    }
    const inlet=rs?[[.428,.423],[.707,.423],[.684,.254],[.466,.248]]:
      lux?[[.421,.457],[.765,.446],[.703,.251],[.469,.241]]:
      gt?[[.636,.454],[.772,.492],[.72,.267],[.584,.261]]:
      [[.604,.38],[.799,.405],[.755,.25],[.626,.232]];
    panel(1,inset,half(inlet),.016,lux?metal:trim);
    for(let i=0;i<3;i++){
      const y=.277+.042*i;
      face(1,gunmetal,half([[inlet[3][0]+.018+i*.008,y],[inlet[2][0]-.006,y+.005]]),.034,.008);
    }
    face(1,turn,half([[.558,rs?.449:.466],[.709,rs?.452:.47]]),.036,.006);
  }

  // Distinct lamp signatures stay visible behind the car in chase view.
  if(rs||muscle){
    const y=rs?.619:.657;
    const bar=rs?.718:.821;
    panel(-1,lens,[[-bar,y],[-bar+.05,y-.047],[0,y-.049],[bar-.05,y-.047],[bar,y],[bar-.033,y+.056],[0,y+.052],[-bar+.033,y+.056]],.019,trim);
    if(rs)line(red,samples(38,t=>point(-1,(2*t-1)*bar,y+.018*cos((t-.5)*PI),.044)),.012);
  }
  if(muscle)box(trim,0,.93,-l+.077,1.714,.076,.159,.032);
  if(gt||rs)line(gt?trim:paint,samples(36,t=>{
    const [x,y,z]=crown(-l+.049,(t*2-1)*.967);
    return [x,y+.013,z];
  }),gt?.029:.018);
  const valance=[[-.761,.322],[-.705,.193],[0,.187],[.705,.193],[.761,.322],[.489,.359],[0,.312],[-.489,.359]];
  panel(-1,trim,valance,.016,lux?metal:gunmetal,.009);
  box(trim,0,.48,-l-.008,.471,.138,.038,.016);
  for(const s of sides){
    const half=points=>points.map(([x,y])=>[s*x,y]);
    if(lux){
      const px=.591*s;
      oval(lens,...point(-1,px,.66,.016),.177,.091,.039).rotation.y=-.14*s;
      for(const a of [1,.69])ring(-1,px,.66,.147*a,.063*a,red,.061,.009);
      face(-1,metal,half([[.064,.701],[.295,.69],[.41,.662]]),.03,.006);
    }else if(gt){
      panel(-1,lens,half([[.09,.673],[.513,.707],[.769,.68],[.709,.601],[.577,.59],[.482,.639]]),.022,trim,.005);
      face(-1,red,half([[.049,.676],[.393,.686],[.701,.679],[.742,.654],[.639,.608],[.568,.611]]),.043,.012);
    }else if(muscle){
      const d=.448*s;
      line(red,samples(39,t=>{
        const a=t*39*PI/20;
        const pow=v=>Math.sign(v)*abs(v)**.42;
        return point(-1,d+.319*pow(cos(a)),.66+.038*pow(sin(a)),.039);
      }),.012,true);
    }else{
      face(-1,red,half([[.438,.61],[.666,.604],[.706,.624]]),.042,.012);
    }
    face(-1,blink[s<0?0:1],half([[.572,.565],[.719,.567]]),.032,.006);
    face(-1,white,half([[.479,.565],[.55,.565]]),.032,.005);
    const pipes=lux?[.595]:rs?[.208]:[.514,.648];
    for(const d of pipes){
      const a=lux?.112:rs?.06:.053,b=lux?.049:a*.91;
      const [x,y,z]=point(-1,s*d,.267,.033);
      oval(inset,x,y,z,a,b,.019);
      const pipe=add(metal,new T.TorusGeometry(b,.008,8,32),x,y,z-.017);
      pipe.scale.x=a/b;
    }
    if(!lux)for(const d of [.084,.328,.395])box(trim,s*d,.221,-l+.065,.015,.078,.155,.006);
    // Wrap a reflector and the valance crease around the quarter panel.
    for(const end of sides){
      const quarter=t=>sideAt(s,end*(l-.019-t*.398),t*.107+.227,.004);
      line(lux?metal:trim,samples(10,quarter),.006);
      line(end===1?blink[s<0?0:1]:red,samples(6,t=>sideAt(s,end*(l-.09-t*.132),.382+.063*t,.004)),.009);
    }
  }
  // Enamel diamond badges with swept wings for the two tourers.
  for(const end of sides){
    const y=end<0?(rs?.736:muscle?.793:.77):lux?.74:muscle?.60:rs?.486:.596;
    const depth=end<0?.029:.043;
    line(metal,[[0,y+.032],[.042,y],[0,y-.032],[-.042,y]].map(([x,h])=>point(end,x,h,depth)),.007,true);
    if(gt||lux)for(const s of sides)for(const h of [0,.012])
      face(end,metal,[[s*.042,y+h],[s*.089,y+.009+h],[s*.132,y+.026+h]],depth,.005);
  }

  // Stitched buckets, instrument binnacle and a separate steering wheel pivot.
  // A dark parcel shelf keeps body paint out of the cabin through tinted glass.
  box(dash,0,windowBase+.015,-1.105,1.30,.062,.75,.02);
  const dashY=windowBase+.011;
  box(dash,0,dashY,front-.18,1.43,.139,.354,.064);
  box(lux?metal:gunmetal,0,dashY+.007,front-.355,1.268,.017,.025);
  box(trim,0,.746,-.108,.213,.164,1.133,.05);
  const screenMat=light('Instruments',0x0c1d28,0x254e65);
  box(trim,-.347,dashY+.075,front-.291,.409,.145,.085,.033);
  box(screenMat,-.347,dashY+.075,front-.337,.372,.104,.014,.015);
  box(screenMat,.045,dashY+.033,front-.371,.28,.135,.02);
  for(const s of sides){
    box(seat,s*.36,.591,-.315,.465,.164,.548,.072);
    box(seat,s*.36,.84,-.574,.429,.536,.158,.075).rotation.x=-.20;
    box(seat,s*.36,peak-.258,-.655,.234,.209,.147,.062);
    for(const a of sides){
      box(dash,s*.36+a*.182,.828,-.511,.089,.467,.167,.043).rotation.x=-.22;
      line(seat,[[s*.36+a*.182,.698,-.392],[s*.36+a*.182,.934,-.443],[s*.36+a*.16,1.059,-.505]],.005);
    }
    box(seat,s*.351,.819,-1.241,.525,.293,.221,.088);
  }
  const steering=new T.Group();steering.name='SteeringWheel';
  steering.position.set(-.347,dashY+.049,Math.min(.4,front-.455));steering.rotation.x=-.23;
  body.add(steering);
  add(dash,new T.TorusGeometry(.144,.017,10,36),0,0,0,steering);
  box(gunmetal,0,0,0,.267,.034,.032,.009,steering);
  box(gunmetal,0,-.071,0,.03,.136,.025,.008,steering);
  oval(dash,0,0,-.013,.059,.053,.026,steering);
  for(const s of sides)for(const axle of [F,R]){
    const pivot=new T.Group(),rolling=new T.Group();
    pivot.name='Wheel_'+(axle===F?'F':'R')+(s<0?'L':'R');rolling.name='Rolling';
    car.add(pivot);pivot.add(rolling);
    pivot.position.set(s*spec.track[axle===F?0:1]/2,r,axle);
    const half=axle===F?.132:.144;
    const lathe=(material,profile)=>{
      const geo=new T.LatheGeometry(profile.map(([a,h])=>new T.Vector2(a*r,h*half)),56);
      geo.rotateZ(-PI/2);return add(material,geo,0,0,0,rolling);
    };
    lathe(rubber,[[.716,-.87],[.79,-1],[.917,-.985],[.979,-.86],[1,-.68],[1,.68],[.979,.86],[.917,.985],[.79,1],[.716,.87]]);
    lathe(trim,[[.04,-.58],[.696,-.58],[.704,.58],[.04,.58]]);
    const hoop=(radius,tube,material,offset)=>add(material,new T.TorusGeometry(radius,tube,7,48),s*offset,0,0,rolling).rotation.y=PI/2;
    hoop(r*.739,.013,rim,half*.94);hoop(r*.776,.004,gunmetal,half*.99);
    hoop(r*.86,.003,rubber,half);
    add(rotor,new T.CylinderGeometry(r*.596,r*.596,.026,48),s*.083,0,0,rolling).rotation.z=PI/2;
    box(caliper,s*.101,.029,r*.482,.048,r*.403,r*.167,.017,pivot);
    const count=lux?20:rs?10:gt?14:5;
    for(let i=0;i<count;i++){
      const angle=2*PI*(lux||muscle?i/count:Math.floor(i/2)*2/count);
      const spread=muscle||lux?0:(i%2?1:-1);
      const spoke=box(rim,s*half*.881,r*.45*cos(angle+spread*.146),r*.45*sin(angle+spread*.146),
        .027,r*.584,muscle?.083:lux?.023:.033,.009,rolling,'Spoke');
      spoke.rotation.x=angle+spread*(gt?.27:.208)+(lux?s*.13:0);
    }
    add(rim,new T.CylinderGeometry(.072,.072,.043,32),s*half*.884,0,0,rolling).rotation.z=PI/2;
    hoop(.039,.004,metal,half+.009);
    for(let i=0;i<5;i++){
      const a=PI*i*.4;
      add(gunmetal,new T.CylinderGeometry(.008,.009,.011,6),s*(half+.007),.055*cos(a),.055*sin(a),rolling).rotation.z=PI/2;
    }
    add(trim,new T.CylinderGeometry(.04,.04,.019,24),s*(half+.007),0,0,rolling).rotation.z=PI/2;
  }
  combineStaticBody(body);
  return car;
}
