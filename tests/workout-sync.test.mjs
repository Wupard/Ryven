import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyWorkoutQueue, readWorkoutQueue, saveWorkoutChange, writableWorkoutChanges,
} from '../components/fitness/workoutSync.ts';

function device(initial = []) {
  const rows = new Map(initial);
  return {
    get length() { return rows.size; },
    key(index) { return [...rows.keys()][index] ?? null; },
    setItem(key, value) { rows.set(key, value); },
    getItem(key) { return rows.get(key) ?? null; },
    entries() { return [...rows]; },
  };
}

const date = '2026-12-04';
const scope = 'account-and-reset';
const program = { day: 'Cuma', name: 'Program' };
const saveSet = (number, kg, reps, workoutId = 'local-workout') => ({
  date, workoutId, program, lift: { name: 'Squat', group: 'Bacak', sets: [{ number, kg, reps }] },
});

test('saved sets survive browser restart and repeated replay without duplicate workouts or sets', () => {
  const storage = device();
  saveWorkoutChange(scope, saveSet(1, 52.5, 8), storage);
  saveWorkoutChange(scope, saveSet(2, 57.5, 6), storage);
  saveWorkoutChange(scope, saveSet(1, 55, 9), storage);
  saveWorkoutChange('other-reset', saveSet(3, 60, 5), storage);
  const reopened = device(storage.entries());
  const queued = readWorkoutQueue(scope, reopened);
  assert.equal(queued.length, 3);
  const first = applyWorkoutQueue({}, queued);
  const replay = applyWorkoutQueue(first, queued);
  assert.deepEqual(replay, first);
  assert.equal(first.days[date].workouts.length, 1);
  assert.deepEqual(first.days[date].workouts[0].lifts[0].sets, [
    { number: 1, kg: 55, reps: 9 }, { number: 2, kg: 57.5, reps: 6 },
  ]);
});

test('merges with another device’s workout and preserves older records and unrelated data', () => {
  const storage = device();
  saveWorkoutChange(scope, saveSet(2, 65, 6), storage);
  saveWorkoutChange(scope, { date, workout: { id: 'manual', name: 'Yürüyüş', minutes: 15 } }, storage);
  const queue = readWorkoutQueue(scope, storage);
  const old = { days: { [date]: { water: true, workouts: [{
    id: 'web-workout', name: program.name, programDay: program.day,
    lifts: [{ name: 'Squat', group: 'Bacak', sets: [{ number: 1, reps: 7, kg: 55 }] }],
  }] } } };
  const result = applyWorkoutQueue(old, writableWorkoutChanges(old, queue));
  const [merged, manual] = result.days[date].workouts;
  assert.equal(result.days[date].water, true);
  assert.equal(merged.id, 'web-workout');
  assert.equal(manual.id, 'manual');
  assert.deepEqual(merged.lifts[0].sets, [{ number: 1, reps: 7, kg: 55 }, { number: 2, kg: 65, reps: 6 }]);
  assert.deepEqual(applyWorkoutQueue(result, queue), result);
});

test('keeps pending changes when the server workout format is unreadable', () => {
  const storage = device();
  saveWorkoutChange(scope, saveSet(1, 50, 8), storage);
  const queue = readWorkoutQueue(scope, storage);
  const old = { days: { [date]: { workouts: 'invalid' } } };
  assert.deepEqual(writableWorkoutChanges(old, queue), []);
  assert.deepEqual(applyWorkoutQueue(old, queue), old);
  assert.equal(readWorkoutQueue(scope, storage).length, 1);
});
