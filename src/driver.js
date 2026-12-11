import * as T from 'three';

export function makeDriver(spec,steering) {
  const root=new T.Group();
  root.name='Driver';
  const ovalGeometry=new T.SphereGeometry(1,16,10);
  const sleeveGeometry=new T.CapsuleGeometry(1,1,5,10);
  const material=(color,roughness=.77)=>new T.MeshStandardMaterial({color,roughness});
  const skin=material(0xa96d48), hair=material(0x2a201e), jacket=material(0x426478);
  const trim=material(0x244654), trousers=material(0x30333b), shoes=material(0x252323);
  const eyeWhite=material(0xe9d8c7), eyes=material(0x35251f);
  const oval=(parent,finish,x,y,z,w,h,d)=>{
    const mesh=new T.Mesh(ovalGeometry,finish);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  };
  const x=steering.position.x;
  const headY=spec.roof-(spec.openTop?.145:.215);
  const headZ=spec.offroad?steering.position.z-.38:spec.footprint?-.35:spec.style==='monarch'?.15:-.13;
  const shoulderY=headY-.22, shoulderZ=headZ+.04;
  const hipY=headY-.49, hipZ=headZ+.055;
  const torso=oval(root,jacket,x,headY-.325,headZ+.047,.179,.205,.107);
  torso.rotation.x=.11;
  oval(root,trim,x,headY-.20,headZ+.04,.074,.041,.067);
  oval(root,skin,x,headY-.145,headZ+.016,.044,.072,.044);

  const head=new T.Group();
  head.name='Driver head';
  head.position.set(x,headY,headZ);
  root.add(head);
  oval(head,skin,0,0,0,.091,.119,.091);
  oval(head,skin,0,-.061,.027,.071,.054,.066);
  oval(head,hair,0,.071,-.014,.097,.062,.087);
  oval(head,hair,0,.022,-.046,.092,.079,.052);
  oval(head,skin,0,-.015,.087,.023,.026,.030);
  for(const side of [-1,1]) {
    oval(head,skin,side*.091,-.008,-.008,.018,.028,.018);
    oval(head,eyeWhite,side*.036,.016,.081,.021,.010,.008);
    oval(head,eyes,side*.036,.016,.088,.009,.009,.004);
    oval(head,hair,side*.039,.041,.080,.022,.007,.008);
  }

  const up=new T.Vector3(0,1,0), direction=new T.Vector3();
  function limb(finish) {
    const mesh=new T.Mesh(sleeveGeometry,finish);
    root.add(mesh);
    return mesh;
  }
  function fitLimb(mesh,start,end,radius) {
    direction.subVectors(end,start);
    mesh.position.copy(start).lerp(end,.5);
    mesh.scale.set(radius,direction.length()/3,radius);
    mesh.quaternion.setFromUnitVectors(up,direction.normalize());
  }
  const arms=[-1,1].map((side)=>{
    const shoulder=new T.Vector3(x+side*.144,shoulderY,shoulderZ);
    const hip=new T.Vector3(x+side*.077,hipY,hipZ);
    const knee=new T.Vector3(hip.x+side*.019,hipY-.045,hipZ+.30);
    const ankle=new T.Vector3(knee.x,hipY-.20,knee.z+.11);
    fitLimb(limb(trousers),hip,knee,.065);
    fitLimb(limb(trousers),knee,ankle,.047);
    oval(root,shoes,ankle.x,ankle.y,ankle.z+.053,.048,.041,.097);
    return {side,shoulder,upper:limb(jacket),lower:limb(jacket),hand:oval(root,skin,0,0,0,.041,.046,.031)};
  });
  const grip=new T.Vector3(), elbow=new T.Vector3();
  function pose(steer,cockpit) {
    head.visible=!cockpit;
    head.rotation.y=steer*.19;
    head.rotation.z=steer*.07;
    steering.updateMatrix();
    for(const {side,shoulder,upper,lower,hand} of arms) {
      grip.set(side*.126,.034,-.018).applyMatrix4(steering.matrix);
      elbow.copy(shoulder).lerp(grip,.43);
      elbow.x+=side*.044;
      elbow.y-=.067;
      fitLimb(upper,shoulder,elbow,.051);
      fitLimb(lower,elbow,grip,.041);
      hand.position.copy(grip);
      hand.quaternion.copy(lower.quaternion);
    }
  }
  pose(0,false);
  return {root,pose,dispose(){
    ovalGeometry.dispose();
    sleeveGeometry.dispose();
    [skin,hair,jacket,trim,trousers,shoes,eyeWhite,eyes].forEach((finish)=>finish.dispose());
  }};
}
