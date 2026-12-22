import './launchScreen.css';

function Waves({ top = false }: { top?: boolean }) {
  return <svg aria-hidden="true" className={top ? 'launch-waves top' : 'launch-waves'}
    viewBox="0 0 360 280" preserveAspectRatio="none">
    {Array.from({ length: 64 }, (_, i) => {
      const u = i / 63;
      return <path key={i} opacity={0.09 + 0.24 * Math.exp(-((i - 19) ** 2) / 80)}
        d={`M-25 ${126 + 192*u} C118 ${262 - 124*u} 200 ${92 + 245*u} 385 ${8 + 240*u}`} />;
    })}
  </svg>;
}

export function LaunchScreen() {
  return <div className="ryven-launch" role="status" aria-label="Ryven yükleniyor">
    <Waves top /><Waves />
    <div className="launch-brand">
      <svg viewBox="0 0 74 119" aria-hidden="true">
        <defs>
          <linearGradient id="rv-cap"><stop stopColor="#e2884e"/><stop offset="1" stopColor="#ffad69"/></linearGradient>
          <linearGradient id="rv-fold" x2="0" y2="1"><stop stopColor="#a34823"/><stop offset="1" stopColor="#ffe5bb"/></linearGradient>
          <linearGradient id="rv-leg"><stop stopColor="#c45624"/><stop offset="1" stopColor="#ffdbab"/></linearGradient>
          <clipPath id="rv-silhouette"><path d="M0 16L27 0L74 30V60L49 75V44ZM0 47L25 32V62L74 92V119L25 89V118L0 103Z"/></clipPath>
          <linearGradient id="rv-light">
            <stop stopColor="#fff7df" stopOpacity="0"/>
            <stop offset=".5" stopColor="#fff7df" stopOpacity=".85"/>
            <stop offset="1" stopColor="#fff7df" stopOpacity="0"/>
          </linearGradient>
        </defs>
        <path fill="url(#rv-cap)" d="M0 16L27 0L74 30L49 44Z"/>
        <path fill="url(#rv-fold)" d="M49 44L74 30V60L49 75Z"/>
        <path fill="#ffbd80" d="M0 47L25 32V118L0 103Z"/>
        <path fill="url(#rv-leg)" d="M25 62L74 92V119L25 89Z"/>
        <g clipPath="url(#rv-silhouette)">
          <g className="launch-shine"><rect width="36" height="119" transform="skewX(-18)" fill="url(#rv-light)"/></g>
        </g>
      </svg>
      <strong>RYVEN</strong>
      <small>FITNESS &amp; PERSONAL DEVELOPMENT</small>
      <div className="launch-track" aria-hidden="true" />
    </div>
    <span className="launch-credit">by Wupard</span>
  </div>;
}
