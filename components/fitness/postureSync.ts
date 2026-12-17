import { useEffect, useRef, useState } from 'react';
import type { FitnessStore, RoutinePeriod } from './data';
import { completedPosture, completedSets, migratePosture, postureRoutine, type Step } from './postureModel';
import { useWorkoutDraft } from './workoutDraft';

type Account = FitnessStore['account'];
export type SetRecord = {
  date: string;
  period: RoutinePeriod;
  exercise: number;
  target: string;
  count: number;
};

export function setRecord(date: string, period: RoutinePeriod, x: Step, count: number): SetRecord {
  const target = JSON.stringify([x.name, x.sets, x.seconds, x.reps, x.hold, x.sides]);
  return { date, period, exercise: x.exercise, target, count };
}

// Replay absolute counts against the latest document, never increment on retry.
export function mergeSets(previous: Account, today: string, records: SetRecord[]) {
  const since = records.reduce((first, r) => r.date < first ? r.date : first, today);
  let account = migratePosture(previous, since);
  // Another device may have migrated later while this one was offline.
  if (account.postureProgram?.version === 2 && since < account.postureProgram.since &&
      records.some(r => r.date === since && r.exercise >= 20 && r.exercise <= 34)) {
    account = { ...account, postureProgram: { version: 2, since } };
  }
  for (const { date, period, exercise, target, count } of records) {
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
    recordSet: (record: SetRecord) => save(list => [...(list ?? []), record]) };
}
