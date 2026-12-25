import React from 'react';

// Same contour as workoutRosette.svg, with less rotation to keep the lines separate.
const ring = "M-13-99Q0-126 13-99Q21-85 38-93Q65-106 61-76Q59-60 77-61Q106-64 93-38Q85-21 99-13Q126 0 99 13Q85 21 93 38Q106 65 76 61Q60 59 61 77Q64 106 38 93Q21 85 13 99Q0 126-13 99Q-21 85-38 93Q-65 106-61 76Q-59 60-77 61Q-106 64-93 38Q-85 21-99 13Q-126 0-99-13Q-85-21-93-38Q-106-65-76-61Q-60-59-61-77Q-64-106-38-93Q-21-85-13-99Z";
const scales = [1, .88, .76, .64, .52, .40];

export function SkyPattern({ evening }: { evening: boolean }) {
  return (
    <svg className="sky-pattern" aria-hidden="true" focusable="false" viewBox="-120 -120 240 240"
      fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round">
      {scales.map((scale, i) => (
        <path key={scale} d={ring} transform={`rotate(${i * 1.5}) scale(${scale})`}
          vectorEffect="non-scaling-stroke" />
      ))}
      {evening
        ? <path d="M8 -27 A28 28 0 1 0 27 8 A24 24 0 0 1 8 -27Z" vectorEffect="non-scaling-stroke" />
        : <circle r="26" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}
