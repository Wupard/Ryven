import { useState } from 'react';
import { defaultSettings, readAppearance, useMaterialAppearance } from './fitness/materialAppearance';
import { Icon } from './fitness/ui';
import './launchScreen.css';

const activities = ['dumbbell', 'flame', 'chart', 'person', 'clock', 'food'] as const;

export function LaunchScreen() {
  const [settings] = useState(() => readAppearance() ?? defaultSettings);
  const appearance = useMaterialAppearance(settings);
  return <div className="wfit-design ryven-launch" role="status" aria-label="Ryven yükleniyor"
    data-theme={appearance.theme} data-palette={appearance.palette} style={appearance.colors}>
    <div className="launch-brand">
      <div className="launch-stage" aria-hidden="true">
        <div className="launch-ring">
          {activities.map((name,index) => (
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
