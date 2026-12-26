import { writeFile, mkdir } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { cars, trafficCarIds } from '../src/cars.js';
import { sculptCar } from './car-art.js';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);
await mkdir(new URL('../public/models/', import.meta.url), { recursive: true });
for (const [index, spec] of Object.entries(cars)) {
  const car=sculptCar(spec);
  await save(index,car);
  if(trafficCarIds.includes(Number(index))) await save('traffic-'+index,trafficModel(car));
}

// Parked cars never articulate. Bake transforms, batch by material and compact
// the simplified vertex buffers before compression to avoid work during loading.
function trafficModel(car){
  const groups=new Map(),root=new T.Group();
  car.updateMatrixWorld(true);
  car.traverse(part=>{
    if(!part.isMesh||part.name==='CollisionHull')return;
    const geo=part.geometry.clone().applyMatrix4(part.matrixWorld);
    for(const attr of Object.keys(geo.attributes)) if(!['position','normal'].includes(attr))geo.deleteAttribute(attr);
    if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
    if(!groups.has(part.material))groups.set(part.material,[]);
    groups.get(part.material).push(geo);
  });
  for(const [material,parts] of groups){
    const geometry=mergeGeometries(parts);
    const indices=Uint32Array.from(geometry.index.array);
    const [reduced]=MeshoptSimplifier.simplify(indices,geometry.attributes.position.array,3,Math.max(3,Math.floor(indices.length*.065)*3),.03,['Permissive']);
    if(!reduced.length) continue;
    const [mapping,count]=MeshoptSimplifier.compactMesh(reduced);
    for(const [name,attribute] of Object.entries(geometry.attributes)){
      const output=new T.BufferAttribute(new Float32Array(count*3),3);
      mapping.forEach((to,from)=>{if(to<count)output.copyAt(to,attribute,from)});
      geometry.setAttribute(name,output);
    }
    geometry.setIndex(Array.from(reduced));
    root.add(new T.Mesh(geometry,material));
  }
  return root;
}
async function save(index,model){
  const input = Buffer.from(await new GLTFExporter().parseAsync(model, { binary: true }));
  const jsonLength = input.readUInt32LE(12);
  const gltf = JSON.parse(input.toString('utf8', 20, 20 + jsonLength));
  const source = input.subarray(28 + jsonLength);
  const compressed = [];
  let offset = 0;
  // Accessors exported here each own their buffer view.
  for (const accessor of gltf.accessors) {
    const view = gltf.bufferViews[accessor.bufferView];
    if (view.extensions) continue;
    const mode = view.target === 34963 ? 'TRIANGLES' : 'ATTRIBUTES';
    const stride = mode==='TRIANGLES' ? (accessor.componentType===5123?2:4) : view.byteStride;
    view.byteLength=stride*accessor.count;
    const start=view.byteOffset||0;
    const bytes=source.subarray(start,start+view.byteLength);
    const data = Buffer.from(MeshoptEncoder.encodeGltfBuffer(bytes, accessor.count, stride, mode, 0));
    view.extensions = { EXT_meshopt_compression: { buffer: 0, byteOffset: offset, byteLength: data.length, byteStride: stride, count: accessor.count, mode } };
    view.buffer = 1;
    compressed.push(data);
    offset += data.length;
  }
  gltf.extensionsUsed = [...(gltf.extensionsUsed || []), 'EXT_meshopt_compression'];
  gltf.extensionsRequired = [...(gltf.extensionsRequired || []), 'EXT_meshopt_compression'];
  const padded = (n) => Math.ceil(n / 4) * 4;
  gltf.buffers = [{ byteLength: padded(offset) }, { byteLength: source.length, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  const json = Buffer.from(JSON.stringify(gltf));
  const jsonBytes = padded(json.length);
  const out = Buffer.alloc(28 + jsonBytes + padded(offset));
  out.write('glTF'); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonBytes, 12); out.write('JSON', 16);
  out.fill(32, 20, 20 + jsonBytes); json.copy(out, 20);
  out.writeUInt32LE(padded(offset), 20 + jsonBytes); out.write('BIN\0',24 + jsonBytes);
  Buffer.concat(compressed).copy(out, 28 + jsonBytes);
  await writeFile(new URL(`../public/models/${index}.glb`, import.meta.url), out);
  console.log(index, out.length, 'bytes');
}
