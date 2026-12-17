import {dayKey} from './data';
import { useEffect, useRef, useState } from 'react';
import type { FitnessStore, RoutinePeriod } from './data';
import { completedPosture, completedSets, migratePosture, templates, postureRoutine, type Step } from './postureModel';
import { useWorkoutDraft } from './workoutDraft';

type Account = FitnessStore['account'];
export type SetRecord = {
  date: string;
  period: RoutinePeriod;
  exercise: number;
  target: string;
  count: number;
  session?: { source: string; steps: Step[]; completedAt: number; createdAt: number; baseline: Record<number, number> };
};

export function setRecord(date: string, period: RoutinePeriod, x: Step, count: number): SetRecord {
  const target = JSON.stringify([x.name, x.sets, x.seconds, x.reps, x.hold, x.sides]);
  return { date, period, exercise: x.exercise, target, count };
}

export function validDate(date: string, today: string) {
  return date >= '2000-01-01' && date <= today && dayKey(new Date(date+'T12:00:00')) === date;
}

function saveSession(account: Account, {date, period, session}: SetRecord, today: string) {
  if (!session || !validDate(date, today)) return account;
  const {source, steps, completedAt, createdAt, baseline} = session;
  const fitness = account.fitness ?? {};
  const days = {...fitness.days};
  const target = days[date] ?? {};
  const original = days[source] ?? {};
  if (!steps.length) return account;
  const saved = target.postureSessions?.[period];
  if (saved && (saved.createdAt >= createdAt || steps.every(step=>completedSets(target,period,step)===step.sets))) return account;
  if (source !== date) {
    const scheduled = postureRoutine(account, period, date);
    if (scheduled.length && scheduled.every(step => completedSets(target,period,step) === step.sets)) return account;
    if (!original.postureSessions?.[period]) {
      const counts = {...original.postureSets?.[period]};
      const ids = new Set(completedPosture(original, period));
      for (const step of steps) {
        counts[step.exercise] = baseline[step.exercise] ?? 0;
        if (counts[step.exercise] < step.sets) ids.delete(step.exercise);
      }
      days[source] = {...original, postureSets: {...original.postureSets, [period]: counts},
        postureRoutines: {...original.postureRoutines, [period]: [...ids]}};
    }
  }
  // Avoid storing a full copy of the default instructions in the user document every day.
  const snapshot = JSON.stringify(steps) === JSON.stringify(templates[period]) ? {templateVersion:2} : {steps};
  days[date] = {...target,
    postureSessions: {...target.postureSessions, [period]: {...snapshot, completedAt, createdAt}},
    postureSets: {...target.postureSets, [period]: {...target.postureSets?.[period], ...Object.fromEntries(steps.map(s => [s.exercise,s.sets]))}},
    postureRoutines: {...target.postureRoutines, [period]: [...new Set([...completedPosture(target,period), ...steps.map(s=>s.exercise)])]}};
  return {...account, postureSince: account.postureSince ?? date, fitness: {...fitness, days}};
}

// Replay absolute counts against the latest document, never increment on retry.
export function mergeSets(previous: Account, today: string, records: SetRecord[]) {
  const since = records.filter(r => !r.session).reduce((first, r) => r.date < first ? r.date : first, today);
  let account = migratePosture(previous, since);
  // Another device may have migrated later while this one was offline.
  if (account.postureProgram?.version === 2 && since < account.postureProgram.since &&
      records.some(r => r.date === since && r.exercise >= 20 && r.exercise <= 34)) {
    account = { ...account, postureProgram: { version: 2, since } };
  }
  for (const record of records) {
    if (record.session) {
      account = saveSession(account, record, today);
      continue;
    }
    const {date,period,exercise,target,count} = record;
    const step = postureRoutine(account, period, date).find(x => x.exercise === exercise);
    if (!step || target !== setRecord(date, period, step, count).target || !Number.isInteger(count) ||
        count < 1 || count > step.sets) continue;
    const fitness = account.fitness ?? {};
    const day = fitness.days?.[date] ?? {};
    if (completedSets(day, period, step) >= count) continue;
    const next = {
      ...day,
      postureSets: { ...day.postureSets, [period]: { ...day.postureSets?.[period], [exercise]: count } },
      ...(count === step.sets && { postureRoutines: { ...day.postureRoutines,
        [period]: [...completedPosture(day, period), exercise] } }),
    };
    account = { ...account, postureSince: account.postureSince ?? date,
      fitness: { ...fitness, days: { ...fitness.days, [date]: next } } };
  }
  return account;
}

export type PostureStore = ReturnType<typeof usePostureSync>;

export function usePostureSync(store: FitnessStore, scope: string, date: string) {
  const [rest, setRest] = useWorkoutDraft<{ deadline: number; owner: string }>(scope + ':posture-rest');
  const [queue, save] = useWorkoutDraft<SetRecord[]>(scope + ':posture-queue');
  const busy = useRef(false);
  const [retry, tick] = useState(0);
  const needsMigration = (store.account.postureProgram?.version ?? 0) < 2;
  const pending = !!queue?.length || needsMigration;
  useEffect(() => {
    if (store.status !== 'ready' || !pending) return;
    // A transaction can finish before onSnapshot publishes its counts. Keep
    // applying the local records until the account itself covers them.
    const confirmed = (record: SetRecord) => mergeSets(store.account, date, [record]) === store.account;
    if (queue?.some(confirmed)) {
      save(current => {
        const remaining = current?.filter(record => !confirmed(record));
        return remaining?.length ? remaining : undefined;
      });
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const batch = queue ?? [];
    void store.updateAccount(previous => {
      const merged = mergeSets(previous, date, batch);
      return {
        postureProgram: merged.postureProgram,
        ...(merged.fitness !== previous.fitness && { fitness: merged.fitness, postureSince: merged.postureSince }),
      };
    }, { enqueue: true }).finally(() => {
      busy.current = false;
    });
  }, [store.status, store.account, queue, date, retry, pending, save]);
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => tick(n => n + 1), 15000);
    return () => window.clearInterval(id);
  }, [pending]);

  const account = mergeSets(store.account, date, queue ?? []);
  useEffect(() => {
    if (!rest || store.status === 'loading') return;
    const [day, slot, id] = rest.owner.split(':');
    if (completedPosture(account.fitness?.days?.[day] ?? {}, slot as RoutinePeriod).includes(Number(id)))
      setRest(() => undefined);
  }, [rest, account, store.status, setRest]);
  return { ...store, account, rest, setRest, data: account.fitness ?? {},
    recordSet: (record: SetRecord) => save(list => [
      ...(list ?? []).filter(r => !record.session || r.session || r.date !== record.session.source || r.period !== record.period),
      record,
    ]) };
}
