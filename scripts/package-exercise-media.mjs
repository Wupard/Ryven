// Only copy the referenced CC0 assets. Never execute code from the media repository.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { guides } from '../components/fitness/exerciseGuides.ts';

const source = process.argv[2];
const dest = 'android/app/src/main/assets/public/exercise-media';
const {license,exercises} = JSON.parse(readFileSync(join(source,'exercises.json'),'utf8'));
if (license !== 'CC0-1.0') throw Error('Unexpected exercise media license');
const demos = new Set(Object.values(guides).map(g=>g.demo));
for (const id of demos) {
  const info = exercises.find(item=>item.id===id);
  if (!info || !/^[a-z0-9-]+$/.test(id)) throw Error('Unknown demo '+id);
  mkdirSync(join(dest,id), {recursive:true});
  for (const pose of id==='plank'?['hold']:['start','end']) {
    const file = join(id,pose+'.webp');
    copyFileSync(join(source,'images',file),join(dest,file));
  }
}
copyFileSync(join(source,'LICENSE'),join(dest,'CC0.txt'));
console.log('Bundled exercise demonstrations:', demos.size);
