import test from 'node:test';
import assert from 'node:assert/strict';
import { androidRelease, downloadMetrics } from '../services/updatePolicy.ts';
import { tutorial, timerCue } from '../components/fitness/postureHelp.ts';

const stable = { tag_name:'android-v1.10.2', published_at:'2026-02-01T12:00:00Z', body:'## Yeni\n- Özellik',
  assets:[{name:'Ryven.apk',size:500},{name:'Ryven.apk.sha256'}] };
test('only newer Android builds are offered', () => {
  assert.equal(androidRelease(stable,1009999).update,'1.10.2');
  assert.equal(androidRelease(stable,1010002).update,null);
  assert.equal(androidRelease(stable,1010003).update,null);
  assert.equal(androidRelease(stable,1).notes,stable.body);
});
test('untrusted or incomplete releases fail closed', () => {
  for (const patch of [{draft:true},{prerelease:true},{tag_name:'android-v1.010.2'},{assets:[]},
    {assets:stable.assets.slice(0,1)},{published_at:'invalid'}])
    assert.throws(() => androidRelease({...stable,...patch},1));
});
test('exercise, hold and rest cues fire once, never on pause, reset, cancellation or stale restore', () => {
  let count = 0;
  const tick = timerCue(() => count++);
  tick(10,0);
  for (const deadline of [20,30,40]) {
    tick(deadline,3); tick(deadline,1); tick(deadline,0); tick(deadline,0);
  }
  tick(50,2); tick(undefined,2); tick(50,0);
  tick(60,1); tick(70,2); tick(undefined,0);
  assert.equal(count,3);
});
test('YouTube search preserves Turkish and custom exercise names', () => {
  const url = new URL(tutorial('  Çene & Omuz + Sırt #2  '));
  assert.equal(url.origin+url.pathname,'https://www.youtube.com/results');
  assert.equal(url.searchParams.get('search_query'),'Çene & Omuz + Sırt #2 nasıl yapılır');
});

test('download percentage and ETA use the same measured bytes', () => {
  assert.deepEqual(downloadMetrics({bytes: 1023, size: 4096, speed: 512}),
    {done:1023, percent:24, seconds:7});
  assert.deepEqual(downloadMetrics({bytes: 4096, size: 4096, speed: 100}),
    {done:4096, percent:100, seconds:0});
  assert.equal(downloadMetrics({bytes: 1023, size: 4096, speed: 0}).seconds, undefined);
});
