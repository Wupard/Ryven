import React, { useEffect, useRef, useState } from 'react';
import { recordedNumber } from './trainingMetrics';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Check, Search, Trophy } from 'lucide-react';
import { DialogClose, DismissibleDialog } from './ui';
import type { FitnessStore } from './data';
import type { Movement, Effort } from './performance';
import {
  type Point,
  type Mode,
  dateLabel,
  display,
  signed,
  unit,
  total,
  volume,
  recordMode,
} from './progressSeries';

export function Sheet({
  title,
  close,
  children,
}: React.PropsWithChildren<{ title: string; close: () => void }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<number>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    if (Capacitor.getPlatform() !== 'android') return;
    const sub = App.addListener('backButton', () => dialog.close());
    return () => {
      void sub.then((h) => h.remove());
    };
  }, []);
  function finish(y?: number) {
    const dialog = ref.current!;
    if (start.current === null) return;
    if (y !== undefined && y - start.current > 64) dialog.close();
    dialog.style.translate = '';
    start.current = null;
  }
  return (
    <DismissibleDialog ref={ref} className="gp-sheet" aria-label={title} onClose={close}>
      <div
        className="gp-handle"
        onPointerDown={(e) => {
          if ((e.target as Element).closest('button')) return;
          start.current = e.clientY;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (start.current !== null)
            ref.current!.style.translate = '0 ' + Math.max(0, e.clientY - start.current) + 'px';
        }}
        onPointerCancel={() => finish()}
        onPointerUp={(e) => finish(e.clientY)}
      >
        <h2>{title}</h2>
        <DialogClose onClick={() => ref.current?.close()} />
      </div>
      {children}
    </DismissibleDialog>
  );
}

export const category = (group: string) =>
  group === 'Arka omuz' ? 'Omuz' : /bacak|kalf|kalça/i.test(group) ? 'Bacak' : group || 'Diğer';
const normalize = (s: string) =>
  s.toLocaleLowerCase('tr-TR').replaceAll('ı', 'i').normalize('NFD').replace(/\p{M}/gu, '');

export function Picker({
  catalog,
  current,
  recent,
  select,
}: {
  catalog: Map<string, Movement>;
  current: string;
  recent: string[];
  select: (key: string) => void;
}) {
  const [query, search] = useState('');
  const [filter, group] = useState('');
  const entries = [...catalog];
  const term = normalize(query.trim());
  const groups = [...new Set(entries.map(([, m]) => category(m.group)))];
  const matches = entries.filter(
    ([, m]) => (!filter || category(m.group) === filter) && normalize(m.name).includes(term),
  );
  const top = recent.filter((k) => !filter && !query && catalog.has(k));
  function row(id: string) {
    const m = catalog.get(id)!;
    return (
      <button key={id} aria-pressed={current === id} onClick={() => select(id)}>
        <span>
          {m.name}
          <small>{m.group}</small>
        </span>
        {current === id && <Check size={20} />}
      </button>
    );
  }
  return (
    <>
      <label className="gp-search">
        <Search size={18} />
        <input
          type="search"
          aria-label="Hareket ara"
          placeholder="Hareket ara"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="gp-chips">
        {['', ...groups].map((g) => (
          <button key={g} aria-pressed={filter === g} onClick={() => group(g)}>
            {g || 'Tümü'}
          </button>
        ))}
      </div>
      <div className="gp-scroll gp-list" key={filter + ':' + query}>
        {!!top.length && (
          <>
            <small>Son görüntülenenler</small>
            {top.map(row)}
            <small>Diğer hareketler</small>
          </>
        )}
        {matches.filter(([id]) => !top.includes(id)).map(([id]) => row(id))}
        {!matches.length && <p role="status">Eşleşen hareket yok.</p>}
      </div>
    </>
  );
}

export function setText(s: Effort) {
  return (s.kg === undefined ? '' : display(s.kg) + ' kg × ') + display(s.reps) + ' tekrar';
}

export function Details({
  point,
  mode,
  store,
  movement,
  high,
  allHigh,
}: {
  point: Point;
  mode: Mode;
  store: FitnessStore;
  movement: Movement;
  high: number;
  allHigh: number;
}) {
  const { result: r, previous } = point;
  const measurement = store.data.days?.[point.date]?.measurement;
  const note = store.account.exerciseNotes?.[JSON.stringify([movement.group, movement.name])];
  const max = r?.sets.reduce((n, s) => Math.max(n, s.max ?? 0), 0);
  const weight = r?.sets.some((s) => s.kg !== undefined);
  return (
    <div className="gp-scroll gp-details">
      <strong>
        {r ? movement.name : 'Vücut ağırlığı'} · {display(point.value)} {unit(mode)}
      </strong>
      {r ? (
        <>
          <small>
            {r.workout} · Günün {point.session}. hareket kaydı
          </small>
          <table>
            <thead>
              <tr>
                <th>Set</th>
                <th>Ağırlık</th>
                <th>Tekrar</th>
              </tr>
            </thead>
            <tbody>
              {r.sets.map((s, i) => (
                <tr key={i}>
                  <td>
                    {String(s.number ?? i + 1).padStart(2, '0')}{' '}
                    {r.records.some((rec) => rec.set === s && rec.prior) && <Trophy size={14} />}
                  </td>
                  <td>{s.kg === undefined ? '—' : display(s.kg) + ' kg'}</td>
                  <td>{display(s.reps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            Toplam set · {r.sets.length}
            <br />
            Toplam tekrar · {display(total(r))}
            <br />
            {weight && <>Kayıtlı hacim · {display(volume(r))} kg</>}
          </div>
          {!!max && (
            <div>
              Tahmini 1RM · {display(max)} kg
              <small>
                Epley · 2–10 tekrarda kg × (1 + tekrar / 30). Tek tekrarda kayıtlı ağırlık kullanılır.
              </small>
            </div>
          )}
          {r.records
            .filter((rec) => rec.prior)
            .map((rec, i) => (
              <div key={i}>
                <Trophy size={15} /> {rec.kind} rekoru · {setText(rec.set)}
                <small>
                  Önceki rekor · {display(rec.prior![recordMode(rec)])} {unit(recordMode(rec))} ·{' '}
                  {dateLabel(rec.prior!.date)}
                </small>
              </div>
            ))}
          {note && <div>Hareket notu · {note}</div>}
          {store.account.restSeconds != null && (
            <div>Güncel dinlenme ayarı · {store.account.restSeconds} sn</div>
          )}
          {/\bDB\b|Dumbbell/i.test(movement.name) && (
            <small>Tek dambılın ağırlığı kullanılır. Hacim ikiyle çarpılmaz.</small>
          )}
        </>
      ) : (
        Object.entries({ waist: 'Bel çevresi', fat: 'Yağ', muscle: 'Kas' }).map(([k, title]) => {
          const n = recordedNumber(measurement?.[k as keyof typeof measurement]);
          return (
            n != null && (
              <div key={k}>
                {title} · {display(n)} {k === 'waist' ? 'cm' : '%'}
              </div>
            )
          );
        })
      )}
      {previous && (
        <div>
          Önceki kayda göre · {signed(point.value - previous.value)} {unit(mode)}
          <small>
            {dateLabel(previous.date)} ·{' '}
            {previous.best ? 'En iyi set · ' + setText(previous.best) : display(previous.value) + ' kg'}
          </small>
        </div>
      )}
      <small>
        Dönem zirvesi · {display(high)} {unit(mode)}
        <br />
        Tüm zamanların en yükseği · {display(allHigh)} {unit(mode)}
      </small>
    </div>
  );
}
