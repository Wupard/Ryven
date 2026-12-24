import { views } from './muscleAnatomy';

export const heat = [
  ['Çalıştırılmadı','var(--idle-muscle)'], ['Düşük','#F3C4B5'], ['Hafif','#ECA98B'],
  ['Orta','#E8956D'], ['Yüksek','#DA7169'], ['Çok Yüksek','#BF505A'],
];
export function loadLevel(sets:number) {
  return Math.min(5, Math.ceil(Math.max(0,sets)/3));
}

const groupMuscles: Record<string, readonly string[]> = {
  "Göğüs": ["chest", "upperChest", "lowerChest"],
  "Omuz": ["deltoids", "frontDeltoid"],
  "Arka omuz": ["rearDeltoid"],
  "Sırt": ["upperBack", "trapezius", "upperTrapezius", "lowerTrapezius", "rhomboids", "lowerBack"],
  "Triceps": ["triceps"],
  "Biceps": ["biceps"],
  "Bilek": ["forearm"],
  "Karın": ["abs", "obliques", "upperAbs", "lowerAbs"],
  "Ön bacak": ["quadriceps", "innerQuad", "outerQuad"],
  "Arka bacak": ["hamstring"],
  "Kalça": ["gluteal"],
  "Kalf": ["calves"],
  "Arka bacak / Kalça": ["hamstring", "gluteal"],
};

export type BodySide = keyof typeof views;

type VolumeRow = { group: string; done: number; planned: number };
type BodyMapProps = {
  step?: number;
  side: BodySide;
  onSideChange?: (side: BodySide) => void;
  rows: readonly VolumeRow[];
  selected: string;
  onSelect: (group: string) => void;
};

const sides = [['front', 'Ön'], ['back', 'Arka']] as const;
const combinedGroup = 'Arka bacak / Kalça';
const mapGroups = Object.keys(groupMuscles);

export function sideForMuscleGroup(side: BodySide, group: string): BodySide {
  const muscles = groupMuscles[group] ?? [];
  const other = side === 'front' ? 'back' : 'front';
  const visibleCount = (view: BodySide) =>
    muscles.filter(muscle => Object.hasOwn(views[view].paths, muscle)).length;
  return visibleCount(other) > visibleCount(side) ? other : side;
}

export function BodyMap({ step = 3, side, onSideChange, rows, selected, onSelect }: BodyMapProps) {
  const { viewBox, paths } = views[side];

  return <div className="intel-body-map">
    {onSideChange && <div className="intel-body-segments" role="group" aria-label="Vücut görünümü">
      {sides.map(([value, label]) =>
        <button type="button" key={value} aria-pressed={side === value} onClick={() => onSideChange(value)}>
          <span aria-hidden="true">✓</span>{label}
        </button>
      )}
    </div>}
    <svg viewBox={viewBox} role="group" aria-label={side === 'front' ? 'Ön kas haritası' : 'Arka kas haritası'}>
      {Object.entries(paths).map(([muscle, d]) => {
        const primaryGroup = mapGroups.find(group => groupMuscles[group].includes(muscle));
        const matches = rows.filter(row => groupMuscles[row.group]?.includes(muscle));
        const done = matches.reduce((sum, row) => sum + row.done, 0);


        const highlighted = groupMuscles[selected]?.includes(muscle) ?? false;
        const group = highlighted ? selected : matches.find(row => row.group !== combinedGroup)?.group ?? primaryGroup;

        return <path
          key={muscle}
          d={d}
          data-muscle={muscle}
          data-selected={highlighted || undefined}
          style={{fill:heat[loadLevel(done * 3 / step)][1]}}
          {...(group ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': group,
            'aria-pressed': highlighted,
            onClick: () => onSelect(group),
          } : { 'aria-hidden': true })}
          onKeyDown={group ? event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect(group);
            }
          } : undefined}
        />;
      })}
    </svg>
  </div>;
}
