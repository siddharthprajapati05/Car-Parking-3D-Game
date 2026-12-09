import * as T from 'three';

export function buildLuxuryShell(body,spec,paint,mesh) {
  const helix=spec.style==='helix', w=spec.width/2,l=spec.length/2, axle=spec.base/2;
  // Cross sections are ordered from the tail to the front grille.
  const guides=helix ? [
    [-l,.827,.628,.754],[-l+.19,.934,.666,.779],[-axle,.997,.714,.813],[-.72,.979,.699,.818],
    [-.08,.924,.679,.827],[.76,.937,.691,.842],[axle,.997,.718,.824],[l-.28,.951,.673,.743],[l,.860,.591,.687],
  ] : [
    [-l,.857,.717,.848],[-l+.19,.938,.744,.871],[-axle,.997,.757,.886],[-.74,.987,.746,.870],
    [-.08,.967,.740,.880],[.75,.970,.750,.907],[axle,.997,.773,.895],[l-.29,.966,.752,.845],[l,.893,.697,.793],
  ];
  function profile(z) {
    const i=Math.max(0,guides.findIndex(([edge])=>edge>=z)-1);
    const a=guides[i],b=guides[i+1],p=guides[Math.max(i-1,0)],n=guides[Math.min(i+2,guides.length-1)];
    const t=T.MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1), t2=t*t,t3=t2*t;
    const smooth=(k)=>a[k]*(2*t3-3*t2+1)+(b[k]-p[k])*.5*(t3-2*t2+t)
      +b[k]*(-2*t3+3*t2)+(n[k]-a[k])*.5*(t3-t2);
    return [Math.min(1,smooth(1))*w,smooth(2),smooth(3)];
  }
  const frontDepth=(x,y)=>l-.009-(helix?.128:.103)*(x/w)**2-.014*((y-.57)/.28)**2;
  const rearDepth=(x,y)=>-l+.012+(helix?.10:.062)*(x/w)**2+.016*((y-.58)/.28)**2;
  const depth=(z,x,y)=>z+T.MathUtils.smoothstep(z,l-.35,l)*(frontDepth(x,y)-l)
    +T.MathUtils.smoothstep(-z,l-.30,l)*(rearDepth(x,y)+l);
  function topAt(z,f) {
    const [width,shoulder,crown]=profile(z);
    const x=f*width;
    const bulge=helix
      ?.017*Math.exp(-((Math.abs(f)-.74)**2)/.025)
      :.008*Math.exp(-((Math.abs(f)-.49)**2)/.055);
    const y=shoulder+(crown-shoulder)*(1-Math.abs(f)**(helix?2.45:3.1))+bulge*(1-Math.abs(f));
    return [x,y,depth(z,x,y)];
  }
  function rocker(z) {
    const offset=Math.abs(Math.abs(z)-axle), radius=spec.wheel+.048;
    return offset<radius?spec.wheel+Math.sqrt(radius**2-offset**2):.254;
  }
  function sideAt(z,side,y) {
    const [width,high]=profile(z),floor=Math.min(rocker(z),high-.041);
    const t=T.MathUtils.clamp((y-floor)/(high-floor),0,1);
    const sill=helix?.925:.939;
    const inset=(helix?.078:.038)*Math.sin(Math.PI*t)**2;
    const highlight=.022*Math.sin(2*Math.PI*t)**2*Math.max(0,1-4*Math.abs(t-.73));
    const x=side*width*(sill+(1-sill)*t-inset+highlight);
    return [x,y,depth(z,x,y)];
  }
  function surface(name,rows,columns,sample,flip=false) {
    const positions=[],indices=[];
    for(let i=0;i<=rows;i++) for(let j=0;j<=columns;j++) {
      positions.push(...sample(i/rows,j/columns));
      if(i&&j) {
        const a=(i-1)*(columns+1)+j-1,b=a+columns+1;
        if(flip) indices.push(a,a+1,b,b,a+1,b+1);
        else indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return mesh(body,geometry,paint,name);
  }
  surface(helix?'Fastback clamshell':'Long sedan hood and deck',106,30,(u,v)=>topAt((u*2-1)*l,v*2-1));
  for(const side of [-1,1]) {
    surface(helix?'Inset fastback flanks':'Executive shoulder panels',136,15,(u,v)=>{
      const z=(u*2-1)*l, [,high]=profile(z);
      const bottom=Math.min(rocker(z),high-.041);
      return sideAt(z,side,T.MathUtils.lerp(bottom,high,v));
    },side>0);
    for(const end of [-1,1]) {
      surface('Inward wheel-arch lip',32,3,(u,v)=>{
        const z=end*axle+Math.cos(Math.PI*u)*(spec.wheel+.046);
        const [,high]=profile(z);
        const [x,y,pz]=sideAt(z,side,Math.min(rocker(z),high-.041));
        return [x-side*.034*v,y-.006*v,pz];
      },side<0);
    }
  }
  for(const end of [-1,1]) {
    const z=end*l;
    const cap=[];
    for(let j=0;j<=24;j++) cap.push(topAt(z,j/12-1));
    cap.push(sideAt(z,1,.258),sideAt(z,-1,.258));
    const triangles=T.ShapeUtils.triangulateShape(cap.map(([x,y])=>new T.Vector2(x,y)),[]);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(cap.flat(),3));
    geometry.setIndex(triangles.flatMap(([a,b,c])=>{
      const [x,y]=cap[a], [bx,by]=cap[b], [cx,cy]=cap[c];
      return ((bx-x)*(cy-y)-(by-y)*(cx-x))*end>0?[a,b,c]:[a,c,b];
    }));
    geometry.computeVertexNormals();
    mesh(body,geometry,paint,end>0?'Curved front apron':'Curved rear apron');
  }
  return {topAt,sideAt,frontDepth,rearDepth};
}
