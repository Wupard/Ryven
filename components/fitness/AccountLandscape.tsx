import { useId } from 'react';

// Keep the sun circular while the landscape fills wide and narrow profile cards.
export function AccountLandscape() {
  const id = useId();
  const pine = '#' + id + 'pine';
  return <svg className="pref-landscape" viewBox="0 0 440 190" aria-hidden="true" preserveAspectRatio="xMaxYMid slice">
    <defs>
      <linearGradient id={id + 'sky'} x2="0" y2="1">
        <stop stopColor="#211933" />
        <stop offset=".32" stopColor="var(--sky)" />
        <stop offset=".65" stopColor="var(--horizon)" />
      </linearGradient>
      <path id={id + 'pine'} d="M0 0l-4 13 2-1-5 10 4-2-6 12 5-2-7 12 10-2v6h2v-6l10 2-7-12 5 2-6-12 4 2-5-10 2 1z" />
    </defs>
    <path fill={`url(#${id}sky)`} d="M0 0h440v190H0z" />
    <g fill="#fff5dc">
      <circle cx="327" cy="76" r="69" opacity=".06" />
      <circle cx="327" cy="76" r="50" opacity=".12" />
      <circle cx="327" cy="76" r="32" />
      <path opacity=".8" d="M117 33l1.4 5 5 1.4-5 1.4-1.4 5-1.4-5-5-1.4 5-1.4zM240 15l1 4 4 1-4 1-1 4-1-4-4-1 4-1z" />
      <path stroke="#fff" strokeWidth="1.6" strokeLinecap="round" d="M65 42h0m83-20h0m35 35h0m28-21h0m69-9h0m84 4h0m37 12h0m-256 17h0m-55-43h0" />
      <path opacity=".45" d="M169 79l60-5 10 2 39 1-64 3zM337 62l56-2 34 3-52 1zM287 67l23-2 17 2z" />
    </g>
    <path fill="var(--ridge)" d="M0 89l105-22 44 14 34-11 58 33 32-13 13 2 26-12 18 8 16-6 36 17 58-9v100H0z" />
    <path fill="var(--peak)" d="M0 66l58 18 49-31 23 14 11-1 46 28 33 8 54 17 23-10 25-4 46-31 8 1 28-25 36 18v122H0z" />
    <path fill="var(--horizon)" opacity=".52" d="M404 50l-7 16-10 4-15 17-4-13 8 1zM107 53l14 21-13-9-15 6z" />
    <path fill="#251932" opacity=".7" d="M0 44l71 37 60 9 70 26 69 12 82-15 88-46v123H0z" />
    <g fill="#171324">
      <path d="M0 83Q115 99 211 136T440 93v97H0z" />
      {[[4,25,2],[24,46,1.7],[46,62,1.4],[59,89,.78],[84,76,1.3],[113,91,1],[158,103,.85],
        [298,130,.58],[314,121,.75],[339,107,1],[351,115,.65],[368,91,1.3],[384,99,1],[402,70,1.8],
        [419,76,1.2],[436,35,2.2]].map(([x,y,s]) =>
        <use key={x} href={pine} transform={`translate(${x} ${y}) scale(${s})`} />)}
    </g>
  </svg>;
}
