import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { combineStaticBody } from './premium-art.js';

export function sculptOffroad(spec,{material,mesh,box,oval,skin}) {
  const root=new T.Group(), body=new T.Group();
  body.name='SprungBody';
  root.add(body);

  const paint=material('Paint',spec.color,.65,.31);
  const trim=material('Bumper polymer',0x202427,.12,.65);
  const dark=material('Chassis',0x101419,.30,.49);
  const roof=material('Gloss black roof',0x161d24,.41,.24);
  const metal=material('Satin metal',0xa2a9ae,.82,.31);
  const seat=material('Seat upholstery',0x48403a,.02,.67);
  const rubber=material('Rubber',0x17191b,.04,.86);
  const alloy=material('Alloy',0xb7bfc6,.82,.32);
  const rotor=material('Rotor',0x666a6d,.70,.43);
  const glass=material('Glass',0x657f90,.15,.17,{transparent:true,opacity:.40,depthWrite:false,side:T.DoubleSide});
  const head=material('Headlight',0xd8edff,.16,.22,{emissive:0xaed7ff,emissiveIntensity:.28});
  const brake=material('BrakeLight',0xa61b24,.19,.27,{emissive:0xff1525,emissiveIntensity:.48});
  const reverse=material('ReverseLight',0xddeaf3,.16,.26,{emissive:0xe9f4ff,emissiveIntensity:.04});
  const indicators=[-1,1].map((side)=>material(side>0?'LeftIndicator':'RightIndicator',0xd88719,.22,.3,{emissive:0xff9c20,emissiveIntensity:.06}));

  const w=spec.width/2,l=spec.length/2,r=spec.wheel, axle=spec.base/2;
  const short=spec.offroad==='scout'||spec.offroad==='ridge';
  const pickup=spec.offroad==='summit';
  const linkedLights=spec.offroad==='scout';
  const angular=spec.offroad==='ridge';
  const belt=r+.69;
  const roofY=spec.roof;
  const pillarsFront=axle-.46;
  const pillarsRear=pickup?-.79:-l+.33;
  const glassBottom=belt+.075, glassTop=roofY-.115;
  const cabinWidth=w*.835;

  function rounded(parent,mat,name,x,y,z,width,height,depth,radius=.033) {
    const g=new RoundedBoxGeometry(width,height,depth,2,radius);
    g.deleteAttribute('uv');
    const geometry=mergeVertices(g);
    g.dispose();
    return mesh(parent,geometry,mat,name,x,y,z);
  }
  function tube(parent,mat,name,points,radius) {
    const curve=new T.CurvePath();
    for(let i=1;i<points.length;i++) curve.add(new T.LineCurve3(new T.Vector3(...points[i-1]),new T.Vector3(...points[i])));
    return mesh(parent,new T.TubeGeometry(curve,Math.max(5,(points.length-1)*3),radius,7,false),mat,name);
  }
  function pane(name,points) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
    g.setIndex([0,1,2,0,2,3]);
    g.computeVertexNormals();
    return mesh(body,g,glass,name);
  }
  // Shape the flanks around all four tires and keep a visible, separate chassis.
  const profile=[];
  const halfShell=l-.115;
  for(let i=0;i<=72;i++) {
    const z=T.MathUtils.lerp(-halfShell,halfShell,i/72);
    const offset=Math.abs(Math.abs(z)-axle);
    const arch=r+.043;
    const low=offset<arch?r+Math.sqrt(arch**2-offset**2):.46;
    const taper=Math.max(0,(Math.abs(z)-(l-.49))/.375);
    const shoulder=Math.exp(-((offset/.43)**2));
    profile.push([z,w*(.924+shoulder*.059-taper*.14),Math.min(low,belt-.084),belt-taper*.051]);
  }
  skin(body,paint,'Bodywork',profile);
  rounded(body,dark,'Frame',0,.425,0,w*1.37,.14,spec.length*.81,.04);
  const nose=l-.014, tail=-l+.015, faceY=r+.394;
  const gloss=material('Gloss black trim',0x111922,.45,.22);
  const lensGlass=material('Smoked lamp covers',0x253443,.48,.18);
  const screen=material('Dashboard displays',0x1e3c52,.1,.26,{emissive:0x1d506a,emissiveIntensity:.65});
  rounded(body,paint,'Painted front apron',0,r+.103,nose-.10,w*1.87,.197,.195,.067);
  rounded(body,paint,'Painted rear apron',0,r+.080,tail+.10,w*1.90,.187,.200,.065);
  rounded(body,trim,'Lower front diffuser',0,r-.007,nose-.025,w*1.64,.112,.064,.029);
  rounded(body,trim,'Rear aero valance',0,r-.015,tail+.020,w*1.68,.125,.061,.028);
  rounded(body,metal,'Satin skid plate',0,r-.021,nose+.003,w*.88,.042,.023,.012);
  const hoodDepth=l-.13-pillarsFront;
  rounded(body,paint,'Power-dome hood',0,belt-.018,pillarsFront+hoodDepth*.5,w*1.73,.148,hoodDepth,.073);
  for(const side of [-1,1]) {
    const crease=rounded(body,paint,'Hood shoulder',side*w*.38,belt+.033,pillarsFront+hoodDepth*.59,w*.31,.053,hoodDepth*.68,.021);
    crease.rotation.y=side*.038;
  }

  rounded(body,gloss,'Black visor grille',0,faceY+.034,nose-.025,w*1.83,.247,.072,.047);
  const blades=pickup?5:3;
  // A brushed grille surround, painted arches and matching rear corner trims.
  rounded(body,metal,'Upper grille surround',0,faceY+.158,nose+.012,w*1.733,.016,.015,.006);
  rounded(body,metal,'Lower grille surround',0,faceY-.082,nose+.011,w*1.711,.016,.015,.006);
  for(const s of [-1,1]){
    tube(body,metal,'Grille corner',[[s*w*.869,faceY+.151,nose+.012],
      [s*w*.897,faceY+.122,nose+.012],[s*w*.897,faceY-.059,nose+.012],[s*w*.854,faceY-.082,nose+.012]],.009);
    for(let i=0;i<4;i++)rounded(body,gloss,'Side hood vent',s*w*.937,belt-.104,axle-.32+.049*i,.027,.105,.022,.01).rotation.x=-.32;
    rounded(body,metal,'Window sill brightwork',s*cabinWidth,belt+.115,(pillarsRear+pillarsFront)/2,.145,.013,pillarsFront-pillarsRear,.006);
    rounded(body,gloss,'Black exhaust recess',s*w*.646,r-.014,tail-.018,.281,.094,.059,.032);
    rounded(body,metal,'Satin tailpipe',s*w*.646,r-.014,tail-.049,.219,.062,.012,.023);
    rounded(body,dark,'Tailpipe interior',s*w*.646,r-.014,tail-.056,.185,.042,.01,.016);
  }
  const badge=mesh(body,new T.TorusGeometry(.047,.009,8,32),metal,'Grille badge',0,faceY+.011,nose+.039);
  badge.scale.x=1.13;
  oval(body,gloss,'Badge inset',0,faceY+.011,nose+.037,.054,.046,.009);
  tube(body,metal,'Crest',[[.027,faceY+.024,nose+.05],[0,faceY-.011,nose+.05],[-.027,faceY+.024,nose+.05]],.006);
  for(let i=0;i<blades;i++) {
    const y=faceY-.012+i*.019;
    rounded(body,metal,'Satin grille blade',0,y,nose+.012,w*(.90-i*.069),.008,.012,.003);
  }
  if(linkedLights) {
    rounded(body,head,'Continuous front LED',0,faceY+.123,nose+.017,w*1.49,.019,.024,.007);
  } else if(pickup) {
    rounded(body,head,'Upper pickup light bar',0,faceY+.131,nose+.018,w*1.44,.019,.024,.007);
    rounded(body,head,'Lower pickup light bar',0,faceY+.099,nose+.019,w*1.29,.012,.018,.005);
  }

  for(const side of [-1,1]) {
    const x=side*w*.716;
    const indicator=indicators[side<0?0:1];
    rounded(body,lensGlass,'Slim lamp module',x,faceY+.045,nose+.006,w*.352,.105,.040,.021);
    for(let i=0;i<3;i++) {
      const offset=(i-1)*w*.078;
      rounded(body,head,'Pixel projector',x+offset,faceY+.032,nose+.031,.043,.033,.014,.006);
    }
    if(angular) {
      tube(body,head,'Angled daytime blade',[
        [side*w*.51,faceY+.112,nose+.033],[side*w*.85,faceY+.112,nose+.033],
        [side*w*.893,faceY+.052,nose+.033],
      ],.012);
    }
    rounded(body,indicator,'Slim front turn signal',x,faceY-.016,nose+.027,w*.25,.015,.016,.004);
    rounded(body,gloss,'Corner air inlet',side*w*.71,r+.129,nose-.006,w*.315,.101,.039,.025);
    rounded(body,head,'Corner fog module',side*w*.71,r+.125,nose+.017,.086,.022,.014,.008);

    rounded(body,lensGlass,'Smoked rear cluster',side*w*.746,belt-.208,tail+.020,w*.302,.221,.066,.028);
    const tailTop=belt-.143;
    if(angular) {
      tube(body,brake,'Rear LED return',[
        [side*w*.598,tailTop,tail-.024],[side*w*.846,tailTop,tail-.024],
        [side*w*.846,tailTop-.117,tail-.024],
      ],.010);
    } else {
      for(let i=0;i<2;i++) {
        rounded(body,brake,'Stacked tail blade',side*w*.744,tailTop-i*.035,tail-.024,w*.174,.015,.019,.005);
      }
    }
    rounded(body,indicator,'Slim rear signal',side*w*.745,tailTop-.09,tail-.024,w*.146,.015,.017,.005);
    rounded(body,reverse,'Reverse blade',side*w*.745,tailTop-.119,tail-.024,w*.137,.015,.017,.005);
  }
  const frontTop=pillarsFront-.247;
  const rearTop=pillarsRear+.143;
  pane('Windshield',[[-cabinWidth,glassBottom,pillarsFront+.006],[cabinWidth,glassBottom,pillarsFront+.006],
    [cabinWidth*.95,glassTop,frontTop],[-cabinWidth*.95,glassTop,frontTop]]);
  tube(body,trim,'Windscreen frame',[[-cabinWidth,glassBottom,pillarsFront],[cabinWidth,glassBottom,pillarsFront],
    [cabinWidth*.95,glassTop,frontTop],[-cabinWidth*.95,glassTop,frontTop],[-cabinWidth,glassBottom,pillarsFront]],.029);
  rounded(body,roof,'Roof panel',0,roofY-.051,(frontTop+rearTop)/2,cabinWidth*2.10,.132,frontTop-rearTop+.21,.065);
  // A closed belt rail and broad rear quarters tie the hardtop to the tub.
  rounded(body,paint,'Cowl',0,belt+.012,pillarsFront,w*1.69,.174,.18,.055);
  rounded(body,paint,'Tailgate shoulder',0,belt+.016,pillarsRear-.095,w*1.74,.21,.36,.068);
  rounded(body,gloss,'Roof spoiler',0,roofY-.067,rearTop-.087,cabinWidth*2.01,.095,.219,.041);
  rounded(body,brake,'High brake strip',0,roofY-.084,rearTop-.201,.53,.023,.014,.006);
  rounded(body,trim,'Rear bumper',0,r+.01,tail+.065,w*1.91,.184,.17,.068);
  rounded(body,metal,'Rear skid plate',0,r-.044,tail-.02,.82,.112,.047,.022);
  rounded(body,trim,'Front bumper',0,r+.01,nose-.06,w*1.91,.162,.16,.069);
  rounded(body,trim,'Air intake',0,r+.15,nose-.01,.79,.13,.04,.018);
  for(let i=-4;i<=4;i++) rounded(body,metal,'Grille fin',i*.081,r+.15,nose+.016,.012,.096,.013,.005);
  for(const side of [-1,1]) {
    const sx=side*cabinWidth;
    const span=pillarsFront-pillarsRear;
    const mid=(pillarsFront+pillarsRear)/2;
    rounded(body,paint,'Shoulder rail',sx,belt-.01,mid,.174,.225,span+.21,.071);
    rounded(body,trim,'Window gasket',sx,belt+.097,mid,.112,.042,span+.12,.018);
    rounded(body,paint,'Rear quarter',sx*.982,(glassBottom+glassTop)/2,pillarsRear+.106,
      .138,glassTop-glassBottom+.133,pickup?.145:.333,.049).rotation.x=.20;
    rounded(body,gloss,'B pillar',sx*.98,(glassBottom+glassTop)/2,mid+(short?-.22:0),
      .093,glassTop-glassBottom+.058,.101,.025);
    tube(body,paint,'A pillar',[[sx,glassBottom,pillarsFront],[sx*.95,glassTop,frontTop]],.049);
    if(!pickup) {
      rounded(body,trim,'Roof runner',sx*.79,roofY+.018,mid-.08,.059,.057,span*.78,.025);
      rounded(body,gloss,'Rear glass seal',sx*.934,glassBottom-.008,pillarsRear-.025,.18,.07,.04,.018);
    }
    const doorX=side*w*.927;
    rounded(body,paint,'Door skin',doorX-side*.039,belt-.248,0,.077,.547,axle*1.21,.038);
    for(const z of [-axle*.60,axle*.60]) rounded(body,trim,'Door seam',doorX,belt-.215,z,.014,.54,.012,.005);
    rounded(body,metal,'Handle',doorX+side*.027,belt-.092,-.585,.048,.044,.204,.017);
    rounded(body,gloss,'Lower cladding',doorX,belt-.456,0,.072,.109,axle*1.19,.027);
    for(const offset of [-.159,.159]) rounded(body,seat,'Seat bolster',side*.37+offset,belt+.17,pillarsFront-.741,.082,.424,.15,.041).rotation.x=-.12;
    for(const end of [-1,1]) {
      rounded(body,dark,'Damper',side*w*.722,.466,end*axle,.089,.35,.09,.03);
      rounded(body,metal,'Axle housing',side*w*.38,r,end*axle,w*.78,.096,.096,.04);
    }
  }
  pane('Rear glass',[[-cabinWidth,glassBottom,pillarsRear],[cabinWidth,glassBottom,pillarsRear],
    [cabinWidth*.95,glassTop,rearTop],[-cabinWidth*.95,glassTop,rearTop]]);
  rounded(body,dark,'Dashboard',0,glassBottom+.010,pillarsFront-.12,cabinWidth*1.73,.112,.23,.027);
  rounded(body,dark,'Center console',0,belt-.06,pillarsFront-.63,.238,.19,.66,.028);
  const cluster=rounded(body,screen,'Digital instrument display',-.345,glassBottom+.090,pillarsFront-.221,.384,.071,.024,.014);
  const infotainment=rounded(body,screen,'Touchscreen',.105,glassBottom+.087,pillarsFront-.216,.294,.116,.028,.014);
  cluster.rotation.x=-.17;
  infotainment.rotation.x=-.12;
  rounded(body,metal,'Cabin dash trim',0,glassBottom-.012,pillarsFront-.241,cabinWidth*1.44,.012,.019,.004);
  const wheel=mesh(body,new T.TorusGeometry(.144,.019,8,25),dark,'SteeringWheel',-.348,glassBottom+.066,pillarsFront-.325);
  wheel.rotation.x=-.29;

  for(const side of [-1,1]) {
    const x=side*cabinWidth;
    const rakedX=x*.95;
    const mid=(pillarsFront+pillarsRear)/2+(short?-.22:0);
    pane('Front door window',[[x,glassBottom,pillarsFront],[x,glassBottom,mid+.024],
      [rakedX,glassTop,mid+.023],[rakedX,glassTop,frontTop]]);
    pane('Rear side window',[[x,glassBottom,mid-.024],[x,glassBottom,pillarsRear],
      [rakedX,glassTop,rearTop],[rakedX,glassTop,mid-.024]]);
    for(const [z,top] of [[pillarsFront,frontTop],[mid,mid],[pillarsRear,rearTop]]) {
      tube(body,trim,'Cabin pillar',[[x,glassBottom-.035,z],[rakedX,glassTop,top]],.034);
    }
    tube(body,trim,'Roof rail',[[rakedX,glassTop,frontTop],[rakedX,glassTop,rearTop]],.026);
    tube(body,trim,'Window beltline',[[x,glassBottom,pillarsFront],[x,glassBottom,pillarsRear]],.016);
    rounded(body,paint,'Mirror shell',side*w*.988,glassBottom+.11,pillarsFront+.034,.169,.102,.114,.037);
    rounded(body,metal,'Mirror glass',side*w*.998,glassBottom+.11,pillarsFront-.018,.126,.073,.013,.006);

    const seatZ=pillarsFront-.55;
    rounded(body,seat,'Seat cushion',side*.37,belt-.056,seatZ,.43,.115,.38,.042);
    const back=rounded(body,seat,'Seat back',side*.37,belt+.173,seatZ-.209,.39,.43,.115,.043);
    back.rotation.x=-.12;
    rounded(body,seat,'Head restraint',side*.37,belt+.423,seatZ-.232,.20,.13,.104,.039);
    if(!pickup) {
      if(side<0) rounded(body,dark,'Cargo lining',0,belt+.019,pillarsRear+.65,1.35,.06,1.23,.023);
      rounded(body,seat,'Rear bench',side*.34,belt+.037,pillarsRear+.71,.65,.135,.42,.046);
      rounded(body,seat,'Rear backrest',side*.34,belt+.168,pillarsRear+.46,.665,.301,.111,.038).rotation.x=-.15;
      rounded(body,seat,'Rear headrest',side*.38,belt+.352,pillarsRear+.425,.224,.137,.112,.051);
    }
    for(const z of short?[mid+.11]:[mid+.16,pillarsRear+.21]) {
      rounded(body,gloss,'Flush door handle',side*w*.917,belt-.074,z,.018,.024,.131,.007);
    }
    rounded(body,trim,'Integrated sill',side*w*.914,.492,0,.095,.118,2*(axle-.45),.028);
    rounded(body,metal,'Satin sill insert',side*w*.966,.512,0,.014,.022,2*(axle-.59),.005);
    for(const end of [-1,1]) {
      const z=end*axle;
      const points=[],indices=[];
      const arcs=16;
      for(let i=0;i<=arcs;i++) {
        const theta=Math.PI*i/arcs;
        const sy=Math.sin(theta),cz=Math.cos(theta);
        const archY=r+Math.min(sy,.96)*(r+.098);
        points.push(side*w*.975,archY,z+cz*(r+.113));
        points.push(side*w*.997,r+Math.min(sy,.96)*(r+.061),z+cz*(r+.072));
        points.push(side*w*.959,r+Math.min(sy,.96)*(r+.047),z+cz*(r+.061));
        if(i>0) for(let strip=0;strip<2;strip++) {
          const a=3*(i-1)+strip,b=a+3;
          if(side>0) indices.push(a,a+1,b,b,a+1,b+1);
          else indices.push(a,b,a+1,b,b+1,a+1);
        }
      }
      const fender=new T.BufferGeometry();
      fender.setAttribute('position',new T.Float32BufferAttribute(points,3));
      fender.setIndex(indices);
      fender.computeVertexNormals();
      mesh(body,fender,pickup?trim:paint,'Integrated wheel arch');
      tube(body,trim,'Arch seal',Array.from({length:17},(_,i)=>{
        const t=i*Math.PI/16;
        return [side*w*.996,r+Math.min(Math.sin(t),.96)*(r+.056),z+Math.cos(t)*(r+.068)];
      }),.012);
      const joint=new T.Group(), rolling=new T.Group();
      joint.name=`Wheel_${end>0?'F':'R'}${side<0?'L':'R'}`;
      joint.position.set(side*w*.86,r,z);
      rolling.name='Rolling';joint.add(rolling);root.add(joint);
      tire(rolling,side,r,{rubber,trim,alloy,rotor});
    }
  }

  if(pickup) {
    const end=-l+.145;
    const middle=(end+pillarsRear)/2;
    rounded(body,dark,'Cargo bed liner',0,belt-.047,middle,w*1.38,.102,pillarsRear-end,.033);
    for(const side of [-1,1]) {
      box(body,trim,'Bed rail',side*w*.829,belt+.049,middle,.083,.073,pillarsRear-end);
      tube(body,metal,'Expedition rack',[[side*w*.69,belt+.07,end+.12],[side*w*.69,belt+.51,pillarsRear-.21],[side*w*.69,belt+.07,pillarsRear-.13]],.026);
    }
  } else {
    rounded(body,paint,'Flush liftgate',0,belt-.142,tail+.035,w*1.24,.36,.064,.043);
    rounded(body,gloss,'Liftgate light trim',0,belt-.144,tail-.002,w*1.28,.065,.024,.016);
    rounded(body,brake,'Full-width tail light',0,belt-.139,tail-.018,w*1.26,.018,.012,.005);
    rounded(body,trim,'Number plate recess',0,belt-.295,tail-.005,.32,.104,.021,.010);
  }
  if(pickup) {
    rounded(body,paint,'Tailgate panel',0,belt-.147,tail+.031,w*1.38,.365,.081,.041);
    rounded(body,brake,'Tailgate LED strip',0,belt-.128,tail-.018,w*1.37,.017,.013,.005);
  }

  for(const side of [-1,1]){
    rounded(body,metal,'Rear bumper molding',side*w*.694,r+.157,tail-.009,.355,.018,.012,.005);
    rounded(body,trim,'Bumper corner',side*w*.839,r+.129,tail+.04,.115,.151,.171,.026);
    rounded(body,brake,'Vertical reflectors',side*w*.839,r+.135,tail-.051,.039,.106,.018,.008);
  }
  rounded(body,gloss,'Liftgate handle',0,belt-.214,tail-.019,.259,.042,.044,.015);
  rounded(body,trim,'Plate frame',0,belt-.335,tail-.018,.485,.152,.047,.019);
  combineStaticBody(body);
  return root;

  function tire(group,side,radius,materials) {
    const {rubber,trim,alloy,rotor}=materials;
    const gauge=.145;
    const profile=[[.54,-.137],[.70,-.15],[.86,-.147],[.956,-.106],[.985,-.068],
      [.985,.068],[.956,.106],[.86,.147],[.70,.15],[.54,.137]];
    const carcass=mesh(group,new T.LatheGeometry(profile.map(([r,x])=>new T.Vector2(r*radius,x)),32),rubber,'All-terrain tire');
    carcass.rotation.z=Math.PI/2;
    const tread=[];
    for(let row=0;row<2;row++) {
      for(let i=0;i<25;i++) {
        const angle=(i+.48*row)*Math.PI*2/25;
        const block=new T.BoxGeometry(.128,.017,.064);
        block.rotateY(row?-.26:.26); block.rotateX(angle);
        block.translate((row-.5)*.136,Math.cos(angle)*radius*.982,Math.sin(angle)*radius*.982);
        delete block.attributes.uv;
        tread.push(block);
      }
    }
    mesh(group,mergeGeometries(tread),rubber,'Tread blocks');
    tread.forEach((part)=>part.dispose());
    const barrel=mesh(group,new T.CylinderGeometry(radius*.61,radius*.61,.21,22),trim,'Wheel barrel');
    barrel.rotation.z=Math.PI/2;
    const disc=mesh(group,new T.CylinderGeometry(radius*.52,radius*.52,.02,22),rotor,'Brake rotor',side*.107);
    disc.rotation.z=Math.PI/2;
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5;
      rounded(group,trim,'Lug',side*.166,.061*Math.cos(a),.061*Math.sin(a),.012,.021,.021,.005);
    }
    const rim=mesh(group,new T.TorusGeometry(radius*.594,.010,7,32),alloy,'Machined rim',side*gauge);
    rim.rotation.y=Math.PI/2;
    for(let i=0;i<10;i++) {
      const a=Math.floor(i/2)*Math.PI/2.5+(i%2?.115:-.115);
      const spoke=rounded(group,alloy,'Spoke',side*(gauge-.006),Math.cos(a)*radius*.354,Math.sin(a)*radius*.354,
        .018,radius*.456,.032,.006);
      spoke.rotation.x=a+side*(i%2?.17:-.17);
    }
    const hub=mesh(group,new T.CylinderGeometry(radius*.225,radius*.225,.031,16),alloy,'Wheel hub',side*gauge);
    hub.rotation.z=Math.PI/2;
  }
}
