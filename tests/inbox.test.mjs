import test from 'node:test';
import assert from 'node:assert/strict';
import { inboxItems, changeInbox, unreadLifetime } from '../components/fitness/inbox.ts';

const now = Date.now();
const base = { title:'Ryven', body:'Text', url:'https://github.com/Wupard/Ryven/releases' };
const old = { ...base, id: 'old', versionCode: 8000, publishedAt: now - 48 * 3600000 };
const latest = { ...base, id: 'latest', versionCode: 9000, publishedAt: now - 60 };
const news = { ...base, id: 'news', publishedAt: now };
const feed = [news, latest, old];

test('a notice ages out of unread exactly at 48 hours, including while pinned', () => {
  const prefs = changeInbox({}, old, 'pin');
  assert.equal(unreadLifetime, 48 * 3600000);
  assert.equal(inboxItems(feed, prefs, [], now-1)[0].unread, true);
  const result = inboxItems(feed, prefs, ['latest'], now);
  assert.deepEqual(result.map(item => item.unread), [false,true,false]);
  assert.deepEqual(result.map(item => item.latest), [false,false,true]);
});

test('pinned snapshots survive feed changes, are refreshed and can be unpinned', () => {
  const prefs = changeInbox({}, old, 'pin');
  const withoutOld = inboxItems([news], prefs, [], now);
  assert.equal(withoutOld[0].notice.id, old.id);
  assert.equal(withoutOld[0].latest, false);
  const updated = inboxItems([...feed, {...old, title:'Updated'}], prefs, [], now);
  assert.equal(updated.length, 3);
  assert.equal(updated[0].notice.title,'Updated');
  assert.equal(updated.filter(row => row.pinned).length,1);
  assert.equal(inboxItems(feed,changeInbox(prefs,old,'unpin'),[],now)[0].notice.id,news.id);
});

test('deleting the newest release removes its pin without promoting an old download', () => {
  const prefs = changeInbox(changeInbox({},latest,'pin'),latest,'delete');
  assert.deepEqual(prefs.announcementPins, []);
  const result = inboxItems(feed, prefs, [], now);
  assert.deepEqual(result.map(row => row.notice.id), ['news','old']);
  assert.ok(result.every(row => !row.latest));
});

test('the inbox includes older releases while Android workers only receive the latest one', async t => {
  const { default: notifications } = await import('../api/notifications.js');
  const release = version => ({
    tag_name: 'android-v0.9.' + version, assets: [{ name: 'Ryven.apk' }],
    published_at: new Date(now - (101 - version) * 1000).toISOString(),
  });
  t.mock.method(globalThis, 'fetch', async url => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith('/issues')) return Response.json([]);
    if (pathname.endsWith('/releases/latest')) return Response.json(release(101));
    return Response.json(searchParams.get('page') === '1'
      ? Array.from({ length: 100 }, (_, i) => release(101 - i))
      : [release(1), { ...release(0), draft: true }]);
  });
  async function load(query) {
    const res = {
      setHeader() {}, status(code) { assert.equal(code, 200); return this; },
      json({ notices }) { return notices.map(n => n.id); },
    };
    return notifications({ method: 'GET', query }, res);
  }
  assert.deepEqual(await load({}), ['android-v0.9.101']);
  const history = await load({ history: '1' });
  assert.equal(history.length, 101);
  assert.equal(history[0], 'android-v0.9.101');
  assert.equal(history.at(-1), 'android-v0.9.1');
});
