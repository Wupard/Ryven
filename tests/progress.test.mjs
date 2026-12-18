import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
});
after(() => vite.close());
const load = (file) => vite.ssrLoadModule('/components/fitness/' + file);
const { performanceHistory } = await load('performance.ts');
const { series, insight, summarize, total, volume } = await load('progressSeries.ts');
const { ProgressPlot, geometry, nearest } = await load('ProgressPlot.tsx');
const date = '2026-12-31';
const workout = (kg, reps = 8) => ({
  name: 'Çekiş',
  lifts: [{ name: 'Lat Pulldown', group: 'Sırt', sets: [{ number: 1, kg, reps }] }],
});
function get(days, mode) {
  const movement = [...performanceHistory(days, date).movements.values()][0];
  return series(days, movement, mode, date);
}

test('calendar boundaries, invalid measurements, goals and neutral direction', () => {
  const days = Object.fromEntries(
    ['2026-01-02', '2026-10-03', '2026-12-02', '2026-12-25', date].map((d, i) => [
      d,
      { measurement: { weight: 100 - i } },
    ]),
  );
  days['2026-12-29'] = { measurement: { weight: 'NaN' } };
  days['2027-01-01'] = { measurement: { weight: 80 } };
  const points = get(days, 'body');
  assert.deepEqual(
    [7, 30, 90, 0].map((range) => summarize(points, 'body', date, range).points.length),
    [2, 3, 4, 5],
  );
  assert.equal(summarize(points, 'body', date, 0).direction, 0);
  assert.equal(summarize(points, 'body', date, 0, 94).direction, 4);
  assert.equal(summarize(points, 'body', date, 0, 104).direction, -4);
  assert.equal(summarize(points, 'body', date, 0).percent, -4);
  assert.equal(summarize([], 'body', date, 7), undefined);
  assert.equal(
    summarize(
      [
        { date, value: 0 },
        { date, value: 1 },
      ],
      'body',
      date,
      7,
    ).percent,
    undefined,
  );
  assert.equal(insight(points.slice(0, 1), 'body'), undefined);
});

test('workouts on one day remain distinct, records include older history and ignore unfinished sets', () => {
  const latest = workout(70);
  latest.lifts[0].sets.push({ kg: 70, reps: 6 }, { kg: 70, reps: 6 }, { kg: 120, reps: 4, completed: false });
  const days = {
    '2025-11-11': { workouts: [workout(65)] },
    [date]: { workouts: [workout(60), { ...workout(100), inProgress: true }, latest] },
  };
  const points = get(days, 'kg');
  const result = summarize(points, 'kg', date, 7);
  assert.equal(result.points.length, 2);
  assert.equal(result.points[0].result.records.length, 0);
  assert.equal(result.last.session, 2);
  assert.equal(result.achievement.result.records.length, 2);
  assert.equal(result.achievement.result.records[0].prior.kg, 65);
  assert.equal(volume(result.last.result), 1400);
  assert.equal(total(result.last.result), 20);
  assert.equal(summarize(get(days, 'reps'), 'reps', date, 7).stats[2][1], '28');
  assert.match(insight(get(days, 'reps'), 'reps'), /aynı yükte/);
  assert.equal(get(days, 'max').at(-1).value, 70 * (1 + 8 / 30));
  assert.equal(result.percent, (10 / 60) * 100);
});

test('repetition records compare the same load and incomplete entries never produce estimates', () => {
  const days = { [date]: { workouts: [workout(50), workout(50, 9), workout(50, 11)] } };
  const reps = get(days, 'reps');
  assert.equal(summarize(reps, 'reps', date, 7).achievement.result.records[0].kind, 'Tekrar');
  assert.match(insight(reps, 'reps'), /8 → 11/);
  assert.equal(get(days, 'max').length, 2);
  assert.equal(get({ [date]: { workouts: [workout(50, 0)] } }, 'body').length, 0);
});

test('large, flat and sparse series have finite coordinates and hit testing respects dates', () => {
  const points = Array.from({ length: 10000 }, () => ({ date, value: 1e300 }));
  const { coords, path } = geometry(points, 'kg');
  assert.doesNotMatch(path, /NaN|Infinity/);
  assert.equal(nearest(coords, coords[5123].x), 5123);
  const sparse = geometry(
    [
      { date: '2026-12-01', value: 3 },
      { date: '2026-12-02', value: 4 },
      { date, value: 8 },
    ],
    'body',
  );
  assert.equal(nearest(sparse.coords, 60), 1);
  assert.equal(geometry(points.slice(0, 1), 'kg').coords[0].x, 126);
});

test('chart previews on drag, opens only on tap or Enter, supports keyboard selection', async () => {
  const { window } = new JSDOM('<div id="root"></div>');
  Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const root = createRoot(document.querySelector('#root'));
  const opened = [];
  const points = [
    { date: '2026-12-01', value: 10 },
    { date, value: 20 },
  ];
  await act(() =>
    root.render(
      React.createElement(ProgressPlot, { points, mode: 'body', open: (p) => opened.push(p.value) }),
    ),
  );
  const plot = document.querySelector('svg');
  plot.setPointerCapture = () => {};
  plot.getBoundingClientRect = () => ({ width: 300, left: 0 });
  function send(type, x, key) {
    const e = key
      ? new window.KeyboardEvent(type, { bubbles: true, key })
      : new window.MouseEvent(type, { bubbles: true, clientX: x });
    Object.defineProperty(e, 'isPrimary', { value: true });
    act(() => {
      plot.dispatchEvent(e);
    });
  }
  send('pointerdown', 220);
  send('pointermove', 12);
  send('pointerup', 12);
  assert.deepEqual(opened, []);
  assert.equal(plot.getAttribute('aria-valuenow'), '1');
  send('keydown', 0, 'ArrowRight');
  send('keydown', 0, 'Enter');
  send('pointerdown', 12);
  send('pointerup', 12);
  assert.deepEqual(opened, [20, 10]);
  act(() => root.unmount());
  window.close();
});
