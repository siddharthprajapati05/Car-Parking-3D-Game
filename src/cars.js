export const cars = {
  0: { name: 'Dune Scout', type: 'Two-door off-roader', offroad: 'scout', color: 0x7a888f, cost: 0, width: 1.91, length: 4.47, roof: 1.78, wheel: .405, base: 2.64, mass: 1660, power: 4.65 },
  3: { name: 'Ridge 4×4', type: 'Compact utility 4×4', offroad: 'ridge', color: 0xc3cbc6, cost: 220, width: 1.79, length: 4.09, roof: 1.72, wheel: .38, base: 2.49, mass: 1390, power: 4.55 },
  4: { name: 'Summit Overland', type: 'Expedition pickup', offroad: 'summit', color: 0x404b61, cost: 350, width: 1.84, length: 4.35, roof: 1.76, wheel: .39, base: 2.60, mass: 1850, power: 3.9 },
  5: { name: 'Boreal GT', type: 'Performance coupé', style: 'boreal', color: 0x14181e, cost: 390,
    width: 1.887, length: 4.794, roof: 1.393, wheel: .35, base: 2.857, mass: 1725, cabin: [-1.82, -1.04, .23, .87], power: 5.6,
    track: [1.617, 1.605], frontOverhang: .860, defaultWheels: 1, defaultTint: 1,
    footprint: [[-.754,-2.397],[.754,-2.397],[.9435,-1.91],[.9435,1.905],[.745,2.397],[-.745,2.397],[-.9435,1.905],[-.9435,-1.91]], },
  6: { name: 'Helix Sportback', type: 'Sport fastback', style: 'helix', color: 0x42687f, cost: 490, width: 1.95, length: 4.79, roof: 1.43, wheel: .365, base: 2.83, mass: 1790, cabin: [-1.99, -1.05, .27, 1.02], power: 5.05 },
  7: { name: 'Monarch Executive', type: 'Executive sport sedan', style: 'monarch', color: 0x3f314a, cost: 590, width: 1.96, length: 4.98, roof: 1.48, wheel: .365, base: 2.95, mass: 1940, cabin: [-1.67, -.78, .74, 1.39], power: 4.75 },
};
cars[8]={...cars[5],name:'Boreal GT Cabriolet',type:'Open-top performance',openTop:true,cost:450,mass:1830};
cars[9]={...cars[5],name:'Apex Club',type:'Career special',apex:true,color:0xb6222c,power:6.15,cost:0};
// Keep the numerical IDs stable across saves, vehicle files and recorded runs.
cars[10]={name:'Falco RS',type:'Rear-engine sports coupé',style:'falco',color:0xd41d29,cost:0,
  width:1.88,length:4.48,roof:1.31,wheel:.343,base:2.50,mass:1440,power:5.35,
  cabin:[-1.875,-.85,.18,1.04],frontOverhang:.94,defaultWheels:1,defaultTint:1};
cars[11]={name:'Regent W12',type:'Luxury grand tourer',style:'regent',color:0x203559,cost:850,
  width:1.96,length:4.94,roof:1.435,wheel:.374,base:2.86,mass:2240,power:5.20,
  cabin:[-1.97,-.92,.15,.96],frontOverhang:.96,defaultSeats:1,defaultTint:1};
cars[12]={name:'Vesper GT',type:'V12 sport tourer',style:'vesper',color:0x076151,cost:950,
  width:1.95,length:4.77,roof:1.30,wheel:.356,base:2.75,mass:1690,power:6.00,
  cabin:[-1.94,-1.03,-.04,.78],frontOverhang:.91,defaultSeats:2,defaultTint:1};
cars[13]={name:'Havoc 440',type:'Supercharged muscle car',style:'havoc',color:0xf45a12,cost:675,
  width:1.96,length:4.98,roof:1.445,wheel:.36,base:2.92,mass:1925,power:5.85,
  cabin:[-1.74,-.93,.29,1.09],frontOverhang:.99,defaultWheels:1,defaultTint:1};
export const luxuryIds=[10,11,12,13];
export const starterCar=10;
for(const id of luxuryIds){
  const car=cars[id],w=car.width/2,l=car.length/2;
  car.luxury=true;
  car.track=[car.width-.283,car.width-.30];
  const cut=id===13?.09:.19;
  car.footprint=[[-w+cut,-l],[w-cut,-l],[w,-l+.36],[w,l-.43],[w-cut,l],[-w+cut,l],[-w,l-.43],[-w,-l+.36]];
}
export const carIds = [...luxuryIds,...Object.keys(cars).map(Number).filter(id=>!cars[id].luxury)];
export const trafficCarIds = [0, 5, 6, 3, 4];
export const paintColors = [0xb6222c, 0xe0e4e7, 0x222633, 0x2559a4, 0x608064, 0xb98141, 0x345ba2, 0x9cabb0, 0x286057, 0xc5a474, 0x74484c, 0x7a888f, 0xaf612e, 0xc3cbc6, 0x404b61, 0x14181e, 0x42687f, 0x3f314a, 0x48ffe2, ...luxuryIds.map(id=>cars[id].color)];
export const glowColors = [0, 0x53e0ff, 0xc056ff, 0x50ffd0, 0xff534d];

export function restoreGarage(saved) {
  const owned=carIds.filter(id=>id===starterCar||saved.owned.includes(id));
  const selected=owned.includes(saved.selected)?saved.selected:0;
  const kits=Object.fromEntries(carIds.filter((id)=>saved.kits?.[id]).map((id)=>[id,saved.kits[id]]));
  return {owned,selected,kits};
}
