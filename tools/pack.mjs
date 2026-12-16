// Slims the Blender exports for the web: drops constant tracks, resamples, quantises, meshopt-compresses.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, resample, quantize, reorder } from '@gltf-transform/functions'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const A = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/'); await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const n of ['Player', 'Hoop', 'Ball', 'Fan']) {
  const d = await io.read(A.replace(/assets\/$/, 'models/') + n + '.glb'), root = d.getRoot();
  for (const a of root.listAnimations()) {
    let t0 = Infinity; for (const s of a.listSamplers()) t0 = Math.min(t0, s.getInput().getScalar(0));
    const seen = new Set(); for (const s of a.listSamplers()) { const i = s.getInput(); if (seen.has(i)) continue; seen.add(i); const v = i.getArray().slice(); for (let k = 0; k < v.length; k++) v[k] -= t0; i.setArray(v); }
    for (const c of a.listChannels()) { const name = c.getTargetNode()?.getName() || '', p = c.getTargetPath(); if (p === 'scale' || p === 'weights' || /Hand(Thumb|Index|Middle|Ring|Pinky)\d/.test(name) || (p === 'translation' && !/Hips$|^Ball$/.test(name)) || (name === 'Ball' && p !== 'translation')) c.dispose(); }
    for (const s of a.listSamplers()) if (!s.listParents().some(p => p.propertyType === 'AnimationChannel')) s.dispose();
  }
  await d.transform(resample({ tolerance: 2e-4 }), dedup(), prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeWeight: 8, quantizationVolume: 'scene' }));
  d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(A + n + '.glb', d); console.log(n, root.listAnimations().length, 'clips', (fs.statSync(A + n + '.glb').size / 1024 | 0) + ' KB, skins ' + root.listSkins().length);
}
