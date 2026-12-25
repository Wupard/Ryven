import React, { useId } from 'react';
import { views } from './muscleAnatomy';

const front = ['neck','trapezius','deltoids','biceps','triceps','chest','obliques','abs','forearm'] as const;
const back = ['neck','trapezius','upperBack','lowerBack','rotatorCuff','forearm','triceps','rearDeltoid'] as const;
const frontLeg = ['quadriceps','adductors','knees','tibialis'] as const;
const backLeg = ['gluteal','adductors','hamstring','calves','ankles'] as const;
const profiles = {
  torso: {side:'front', parts:front, box:'148 238 436 436'},
  back: {side:'back', parts:back, box:'864 238 436 436'},
  extensors: {side:'back', parts:[...back,'hands'], box:'794 305 582 582'},
  core: {side:'front', parts:[...front,'hipFlexors'], box:'164 342 404 404'},
  forearms: {side:'front', parts:[...front,'hands'], box:'75 305 582 582'},
  thighs: {side:'front', parts:frontLeg, box:'147 620 438 438'},
  posterior: {side:'back', parts:backLeg, box:'865 600 438 438'},
  calves: {side:'back', parts:backLeg, box:'902 920 360 360'},
} as const;
type Target = readonly [keyof typeof profiles, ...string[]];
const groups = new Map<string, Target>([
  ['göğüs',['torso','chest']], ['sırt',['back','trapezius','upperBack','lowerBack']],
  ['omuz',['torso','deltoids']], ['arka omuz',['back','rearDeltoid']],
  ['biceps',['torso','biceps']], ['triceps',['back','triceps']],
  ['bilek',['forearms','forearm']], ['karın',['torso','abs','obliques']],
  ['ön bacak',['thighs','quadriceps']], ['arka bacak',['posterior','hamstring']],
  ['kalça',['posterior','gluteal']], ['arka bacak / kalça',['posterior','hamstring','gluteal']],
  ['kalf',['calves','calves']],
  ['üst göğüs',['torso','upperChest']], ['orta göğüs',['torso','midChest']], ['alt göğüs',['torso','lowChest']],
  ['ön omuz',['torso','frontDeltoid']], ['yan omuz',['torso','sideDeltoid']],
  ['kanat',['back','lats']], ['orta sırt',['back','rhomboids','teres']],
  ['kanat ve orta sırt',['back','lats','rhomboids']], ['üst trapez',['back','upperTrapezius']],
  ['bel',['back','lowerBack']], ['triceps · uzun baş',['back','longHead']],
  ['biceps ve ön kol',['forearms','hammer']], ['ön kol · ekstansörler',['extensors','forearm']],
  ['ön kol · fleksörler',['forearms','forearm']], ['üst karın',['core','upperAbs']],
  ['alt karın ve kalça fleksörleri',['core','lowerAbs','hipFlexors']], ['yan karın',['core','obliques']],
  ['karın ve yan karın',['core','abs','obliques']], ['kuadriseps',['thighs','quadriceps']],
  ['iç bacak',['thighs','adductors']], ['hamstring',['posterior','hamstring']],
  ['arka bacak ve kalça',['posterior','hamstring','gluteal']], ['baldır',['calves','calves']],
]);

// Paired left/right contours in the shared anatomical drawing.
function contours(path: string, ...indices: number[]) {
  const pieces = path.split(/(?=M)/);
  return indices.map(i => pieces[i]).join('');
}

const frontPaths = views.front.paths;
const backPaths = views.back.paths;
const details: Record<string, string> = {
  lats: contours(backPaths.upperBack, 0, 3),
  teres: contours(backPaths.upperBack, 1, 2),
  longHead: contours(backPaths.triceps, 1, 4),
  hammer: contours(frontPaths.forearm, 0, 3) + frontPaths.biceps,
  midChest: frontPaths.chest,
  lowChest: frontPaths.chest,
  sideDeltoid: frontPaths.deltoids + frontPaths.frontDeltoid,
};

// Shared MuscleMap anatomy (MIT). See public/THIRD_PARTY_NOTICES.
export function MuscleIcon({ muscle }: { muscle: string }) {
  const id = useId();
  const [profile, ...active] = groups.get(muscle.trim().toLocaleLowerCase('tr')) ?? ['torso'] as const;
  const {side, parts, box} = profiles[profile];
  const paths: Record<string,string> = views[side].paths;
  const band = active.includes('midChest') ? [348, 54] : active.includes('lowChest') ? [391, 52] : undefined;
  return <svg aria-hidden="true" width="56" height="56" viewBox={box}>
    <defs>
      {band && <clipPath id={id+'-band'}><rect x="240" y={band[0]} width="250" height={band[1]}/></clipPath>}
      <linearGradient id={id+'-active'} x2=".28" y2="1">
        <stop stopColor="#ffc692"/><stop offset=".48" stopColor="var(--muscle-orange, #f59351)"/><stop offset="1" stopColor="#d36332"/>
      </linearGradient>
      <linearGradient id={id+'-idle'} x2=".2" y2="1">
        <stop stopColor="#b69a85"/><stop offset=".6" stopColor="#967968"/><stop offset="1" stopColor="#735b50"/>
      </linearGradient>
    </defs>
    {parts.map(key => <path key={key} d={paths[key]} fill={`url(#${id}-idle)`}
      stroke="#342922" strokeWidth="1.8" strokeLinejoin="round"/>)}
    {active.map(key => <path key={key} d={details[key] ?? paths[key]} fill={`url(#${id}-active)`}
      fillRule={key === 'sideDeltoid' ? 'evenodd' : 'nonzero'}
      clipPath={band ? `url(#${id}-band)` : undefined}
      stroke="#342922" strokeWidth="1.8" strokeLinejoin="round"/>)}
  </svg>;
}
