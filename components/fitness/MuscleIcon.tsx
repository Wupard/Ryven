import { useId } from 'react';
import { views } from './muscleAnatomy';

const front = ['neck','trapezius','deltoids','biceps','triceps','chest','obliques','abs','forearm'] as const;
const back = ['neck','trapezius','upperBack','lowerBack','rotatorCuff','forearm','triceps','deltoids','rearDeltoid'] as const;
const frontLeg = ['quadriceps','adductors','knees','tibialis'] as const;
const backLeg = ['gluteal','adductors','hamstring','calves','ankles'] as const;
const profiles = {
  torso: {side:'front', parts:front, box:'148 238 436 436'},
  back: {side:'back', parts:back, box:'864 238 436 436'},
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
]);

// Shared MuscleMap anatomy (MIT). See public/THIRD_PARTY_NOTICES.
export function MuscleIcon({ muscle }: { muscle: string }) {
  const id = useId();
  const [profile, ...active] = groups.get(muscle.trim().toLocaleLowerCase('tr')) ?? ['torso'] as const;
  const {side, parts, box} = profiles[profile];
  const paths: Record<string,string> = views[side].paths;
  return <svg aria-hidden="true" width="56" height="56" viewBox={box}>
    <defs>
      <linearGradient id={id+'-active'} x2=".28" y2="1">
        <stop stopColor="#ffc692"/><stop offset=".48" stopColor="var(--muscle-orange, #f59351)"/><stop offset="1" stopColor="#d36332"/>
      </linearGradient>
      <linearGradient id={id+'-idle'} x2=".2" y2="1">
        <stop stopColor="#b69a85"/><stop offset=".6" stopColor="#967968"/><stop offset="1" stopColor="#735b50"/>
      </linearGradient>
    </defs>
    {parts.map(key => <path key={key} d={paths[key]}
      fill={`url(#${id}-${active.includes(key) ? 'active' : 'idle'})`}
      stroke="#342922" strokeWidth="1.8" strokeLinejoin="round"/>)}
  </svg>;
}
