import React, { useMemo, useState } from 'react';
import { Layers3, Trash2 } from 'lucide-react';
import { clearedWorkoutHistory, type FitnessStore } from './data';
import { Feedback, FormDialog, Icon } from './ui';
import { MotionList } from './MotionList';
import { accountPlan } from './workoutPlan';
import { LiftHistory } from './WorkoutProgram';
import { shiftDate } from './trainingMetrics';
import { historyRecords, searchHistory, sessionStats, type HistoryRecord } from './workoutHistoryModel';
import { ReportPanel } from './IntelligencePanels';
import { HistoryDialog } from './HistoryDialog';
import './workoutHistory.css';

const month = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' });
const weekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });
const shortDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const localDate = (date: string) => new Date(date + 'T12:00:00');

function HistorySummary({ records, date }: { records: HistoryRecord[]; date: string }) {
  const start = shiftDate(date, -29);
  const recent = records.filter(item => item.source !== 'historyLog' && item.date >= start && item.date <= date);
  const active = new Set(recent.map(item => item.date));
  let minutes = 0, sets = 0;
  for (const item of recent) {
    const stats = sessionStats(item);
    minutes += stats.minutes;
    sets += stats.sets;
  }
  return <section className="history-summary">
    <svg className="history-peaks" viewBox="0 0 260 155" aria-hidden="true">
      <circle cx="172" cy="68" r="62" fill="none" stroke="currentColor" opacity=".18" />
      <circle cx="172" cy="68" r="52" fill="none" stroke="currentColor" opacity=".35" />
      <circle cx="172" cy="68" r="42" fill="var(--md-tertiary)" />
      <path fill="var(--md-primary)" d="M0 125 67 93 88 95 117 66 135 78 151 63 181 87 224 43 260 62V155H0Z"/>
      <path fill="var(--md-primary-container)" d="m117 66-5 22 22 25 13-10-13-22Zm107-23-9 23 14 15 31 15V62Z"/>
      <path fill="var(--md-secondary-container)" d="m0 140 81-28 22-14 29 5 39-29 18 13 17 7 54-23v84H0Z"/>
      <path fill="var(--md-on-primary)" d="m0 149 93-26 19-1 48-15 23 5 52-27 25-4v74H0Z"/>
      <path fill="var(--card)" d="m0 149 58-13 48 2 42-13 59-8 53-18v56H0Z"/>
    </svg>
    <div className="history-period">Son 30 gün</div>
    <h2><strong>{recent.length}</strong> antrenman</h2>
    <p>{sets} set{minutes > 0 && <> · {minutes >= 60 && Math.floor(minutes / 60) + ' sa '}{minutes % 60 > 0 && minutes % 60 + ' dk'}</>}</p>
    <div className="history-days" aria-hidden="true">
      {Array.from({ length: 30 }, (_, i) => <i key={i} data-active={active.has(shiftDate(start, i))} />)}
    </div>
    <div className="history-dates"><span>{shortDate.format(localDate(start))}</span>
      <b>{active.size} aktif gün</b><span>Bugün</span></div>
  </section>;
}

function SessionInfo({ record }: { record: HistoryRecord }) {
  if (record.source === 'historyLog') return <small>{record.original.details || 'Kayıt'}</small>;
  const { minutes, lifts, sets } = sessionStats(record);
  return <span className="history-stats">
    {minutes > 0 && <span><Icon name="clock" size={15}/>{minutes} dk</span>}
    {lifts.length > 0 && <>
      <span><Icon name="dumbbell" size={15}/>{lifts.length} hareket</span>
      <span><Layers3 size={14} aria-hidden="true"/>{sets} set</span>
    </>}
    {!minutes && !lifts.length && 'Tamamlandı'}
  </span>;
}

export function WorkoutHistory({ store, date, showReport = false }: { store: FitnessStore; date: string; showReport?: boolean }) {
  const [clearing, setClearing] = useState(false);
  const [selected, setSelected] = useState<HistoryRecord>();
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const ready = store.status === 'ready';
  const records = useMemo(() => historyRecords(store.data.days, store.account.historyLog), [store.data.days, store.account.historyLog]);
  const months = [...new Set(records.map(record => record.date.slice(0, 7)))];
  const period = months.includes(filter) ? filter : '';
  const visible = searchHistory(records, period, query);

  return <div className="history-view">
    <HistorySummary records={records} date={date} />
    <details className="history-lifts">
      <summary><Icon name="dumbbell" size={22}/> Kaldırış geçmişi <Icon name="chevron" size={20}/></summary>
      <LiftHistory days={store.data.days} date={date} plan={accountPlan(store.account.workoutPlan)} />
    </details>
    <section className="history-feed">
      <div className="history-heading">
        <h2>Antrenman geçmişi</h2>
        {months.length > 1 && <label><Icon name="calendar" size={18}/>
          <select aria-label="Aya göre filtrele" value={period} onChange={e => setFilter(e.target.value)}>
            <option value="">Tümü</option>
            {months.map(key => <option value={key} key={key}>{month.format(localDate(key + '-01'))}</option>)}
          </select>
        </label>}
      </div>
      {records.length > 0 && <label className="history-search">
        <Icon name="search" size={20} />
        <input type="search" aria-label="Antrenman geçmişinde ara" placeholder="Seans, hareket veya kas grubu ara"
          value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      {query.trim() && <p className="history-search-count" role="status">{visible.length} seans bulundu</p>}
      <MotionList rows={visible.map(({ record, matchedLifts }, i) => {
        const { title, date, source, id } = record;
        const day = localDate(date);
        const first = date.slice(0, 7) !== visible[i - 1]?.record.date.slice(0, 7);
        return <div key={JSON.stringify([source, date, id])} data-motion-version={title}>
          {first && <h3 className="history-month">{month.format(day)}</h3>}
          <button type="button" className="history-entry" aria-haspopup="dialog" onClick={() => setSelected(record)}>
            <time dateTime={date}><b>{date.slice(-2)}</b>{weekday.format(day)}</time>
            <span className="history-name"><strong>{title}</strong>
              {record.source === 'workouts' && record.original.programId?.startsWith('today:') && <small>{date.split('-').reverse().join('.')}</small>}
              <SessionInfo record={record} />
              {matchedLifts.length > 0 && <small className="history-match">
                {matchedLifts.slice(0, 2).map(lift => lift.name).join(' · ')}
                {matchedLifts.length > 2 && ` +${matchedLifts.length - 2}`}
              </small>}
            </span>
            <Icon name="chevron" size={21}/>
          </button>
        </div>;
      })} empty={<p className="empty">{records.length ? 'Bu filtrelere uyan antrenman bulunamadı.' : 'İlk antrenmanını tamamladığında burada göreceksin.'}</p>} />
      {records.length > 0 && <button type="button" className="history-remove danger-action" disabled={!ready || store.saving}
        onClick={() => setClearing(true)}><Trash2 size={16}/>Geçmişi temizle</button>}
    </section>
    {selected && <HistoryDialog record={selected} store={store} date={date} onClose={() => setSelected(undefined)}>
      <SessionInfo record={selected}/>
      {showReport && selected.source === 'workouts' && <details className="ep-report">
        <summary>Seans raporu</summary>
        <ReportPanel workout={selected.original} store={store} date={selected.date}/>
      </details>}
    </HistoryDialog>}
    <FormDialog open={clearing} title="Antrenman geçmişi temizlensin mi?" submitLabel="Geçmişi sil"
      onClose={() => setClearing(false)} saving={store.saving} submitDisabled={!ready} onSave={() => store.updateAccount(clearedWorkoutHistory)}>
      <p>Tüm aylardaki antrenman ve kaldırış kayıtları hesabından kalıcı olarak silinecek.</p>
      <Feedback message={store.error} />
    </FormDialog>
  </div>;
}