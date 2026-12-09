import { writeFile, mkdir } from 'node:fs/promises';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { MeshoptEncoder } from 'meshoptimizer';
import { cars } from '../src/cars.js';
import { sculptCar } from './car-art.js';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
await MeshoptEncoder.ready;
await mkdir(new URL('../public/models/', import.meta.url), { recursive: true });
for (const [index, spec] of Object.entries(cars)) {
  const input = Buffer.from(await new GLTFExporter().parseAsync(sculptCar(spec), { binary: true }));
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
  console.log(spec.name, out.length, 'bytes');
}
