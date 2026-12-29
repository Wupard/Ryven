import { useLayoutEffect, useState } from 'react';
import { defaultSettings, readAppearance, useMaterialAppearance } from './fitness/materialAppearance';
import { Icon } from './fitness/ui';
import './launchScreen.css';

const scenes = [
  ['dumbbell', 'flame', 'chart', 'person', 'clock', 'food'],
  ['run', 'pulse', 'steps', 'speed', 'bike', 'bolt'],
  ['meditate', 'moon', 'spa', 'water', 'person', 'pulse'],
  ['trophy', 'muscle', 'gym', 'flame', 'martial', 'clock'],
  ['fruit', 'weight', 'water', 'food', 'chart', 'spa'],
  ['hike', 'bolt', 'bike', 'steps', 'trophy', 'run'],
] as const;
const sceneKey = 'ryven:launch-scene';
function nextScene() {
  try {
    const previous = Number(localStorage.getItem(sceneKey) ?? -1);
    if (Number.isInteger(previous) && previous >= 0) return (previous + 1) % scenes.length;
  } catch { /* Storage may be disabled. */ }
  return Math.floor(Math.random() * scenes.length);
}

export function LaunchScreen() {
  const [scene] = useState(nextScene);
  useLayoutEffect(() => {
    try { localStorage.setItem(sceneKey, String(scene)); } catch { /* Optional preference. */ }
  }, [scene]);
  const [settings] = useState(() => readAppearance() ?? defaultSettings);
  const appearance = useMaterialAppearance(settings);
  return <div className="wfit-design ryven-launch" role="status" aria-label="Ryven yükleniyor"
    data-scene={scene} data-theme={appearance.theme} data-palette={appearance.palette} style={appearance.colors}>
    <div className="launch-brand">
      <div className="launch-stage" aria-hidden="true">
        <div className="launch-ring">
          {scenes[scene].map((name,index) => (
            <span key={name} style={{transform:'rotate('+index*60+'deg)'}}>
              <span style={{transform:'rotate('+(-index*60)+'deg)'}}><Icon name={name}/></span>
            </span>
          ))}
        </div>
        <div className="launch-badge">
          <svg viewBox="0 0 74 119" fill="currentColor">
            <path d="M0 16L27 0L74 30L49 44Z M0 47L25 32V118L0 103Z"/>
            <path opacity=".75" d="M49 44L74 30V60L49 75Z M25 62L74 92V119L25 89Z"/>
          </svg>
        </div>
      </div>
      <strong>RYVEN</strong>
      <div className="launch-track" aria-hidden="true"/>
    </div>
    <span className="launch-credit">by Wupard</span>
  </div>;
}
