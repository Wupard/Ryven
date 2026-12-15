import React, { useEffect, useState } from 'react';
import { type FitnessStore } from './data';
import { photoVault, resizePhoto, type Photo } from './photo';
import { Feedback } from './ui';

export function PosturePhotos({ store, date }: { store: FitnessStore; date: string }) {
  const [open, setOpen] = useState(false);
  const [view, choose] = useState('Ön');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [pair, select] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const scope = JSON.stringify([store.userId, store.account.resetId]);
  const secret = store.account.posturePhotoKey;
  useEffect(() => {
    if (!open || !secret) return;
    let active = true;
    void (async () => {
      try {
        const saved = await photoVault(scope, secret).list();
        if (active) setPhotos(saved);
      } catch {
        if (active) fail('Fotoğraflar bu cihazda açılamadı.');
      }
    })();
    return () => {
      active = false;
    };
  }, [open, scope, secret]);
  if (store.status !== 'ready') return null;
  const list = photos.filter((x) => x.view === view).sort((a, b) => a.date.localeCompare(b.date));
  async function run(action: () => Promise<void>) {
    setBusy(true);
    fail('');
    try {
      await action();
    } catch {
      fail('Fotoğraf işlemi başarısız. Cihaz depolamasını kontrol et.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="card posture-photos" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Postür fotoğrafları</summary>
      <p>
        Şifreli fotoğraflar yalnızca bu cihazda saklanır. Uygulamayı veya site verilerini silersen
        fotoğrafların kaybolur.
      </p>
      <label>
        Görünüm
        <select
          value={view}
          onChange={(e) => {
            choose(e.target.value);
            select([]);
          }}
        >
          {['Ön', 'Yan', 'Arka'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          void run(async () => {
            const src = await resizePhoto(data.get('photo') as File, 960);
            const key = secret || btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
            if (
              !secret &&
              !(await store.updateAccount((prev) => {
                if (prev.posturePhotoKey) throw Error('Reload account');
                return { posturePhotoKey: key };
              }))
            )
              throw Error('Unavailable');
            const photo = {
              src,
              id: crypto.randomUUID(),
              view,
              date: String(data.get('date')),
              note: String(data.get('note')),
            };
            await photoVault(scope, key).save(photo);
            setPhotos((previous) => [...previous.filter((x) => x.id !== photo.id), photo]);
            form.reset();
          });
        }}
      >
        <label>
          Tarih
          <input name="date" type="date" max={date} defaultValue={date} required />
        </label>
        <label>
          Fotoğraf
          <input type="file" name="photo" required accept="image/jpeg,image/webp,image/png" />
        </label>
        <label>
          Not
          <input name="note" maxLength={300} />
        </label>
        <button className="secondary" disabled={busy || store.saving}>
          Fotoğraf kaydet
        </button>
      </form>
      <Feedback message={error} />
      {!!list.length && <p>Karşılaştırmak için iki tarih seç.</p>}
      {list.map((x) => (
        <article key={x.id}>
          <button
            className="secondary"
            aria-pressed={pair.includes(x.id)}
            onClick={() =>
              select(previous => previous.includes(x.id) ? previous.filter((id) => id !== x.id) : [...previous.slice(-1), x.id])
            }
          >
            {pair.includes(x.id) ? '✓ ' : ''}
            {x.date}
          </button>{' '}
          {x.note}
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (secret && confirm('Bu fotoğraf silinsin mi?'))
                void run(async () => {
                  await photoVault(scope, secret).remove(x.id);
                  setPhotos(photos.filter((item) => item.id !== x.id));
                  select(pair.filter((id) => id !== x.id));
                });
            }}
          >
            Sil
          </button>
        </article>
      ))}
      <div className="routine-fields">
        {list
          .filter((x) => pair.includes(x.id))
          .map((x) => (
            <figure key={x.id}>
              <img src={x.src} alt={view + ' · ' + x.date} />
              <figcaption>{x.date}</figcaption>
            </figure>
          ))}
      </div>
    </details>
  );
}
