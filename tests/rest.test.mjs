import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const bridge = {
  async cancel({ notifications }) {
    events.push(['cancel', notifications[0].id]);
  },
  async checkPermissions() {
    return { display: permission };
  },
  async checkExactNotificationSetting() {
    return { exact_alarm: 'granted' };
  },
  async createChannel() {},
  async schedule({ notifications: [item] }) {
    events.push(['schedule', item.id, item.schedule.at.getTime(), item.schedule.allowWhileIdle]);
  },
};
const events = [];
let permission = 'granted';
globalThis.ryvenTestNotifications = bridge;
const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
  plugins: [
    {
      name: 'mock-native-bridge',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/restNotification.ts')) return;
        return code
          .replace(
            "import { Capacitor, registerPlugin } from '@capacitor/core';",
            "const Capacitor={getPlatform:()=> 'android',isPluginAvailable:name=>name==='LocalNotifications'||!!globalThis.nativeAlarm}; const registerPlugin=()=>({update:options=>globalThis.nativeAlarm.update(options),finish:options=>globalThis.nativeAlarm.finish(options)});",
          )
          .replace(
            "import { LocalNotifications } from '@capacitor/local-notifications';",
            'const LocalNotifications=globalThis.ryvenTestNotifications;',
          );
      },
    },
  ],
});
after(async () => {
  delete globalThis.ryvenTestNotifications;
  await vite.close();
});
const { updateRestNotification: update } = await vite.ssrLoadModule(
  '/components/fitness/restNotification.ts',
);
test('one alarm per deadline, including exact resume, extension, replacement and cancellation', async () => {
  const end = Date.now() + 60000;
  await update(end);
  await update(end);
  await update(end, true);
  await update(end + 15000);
  await update();
  assert.deepEqual(events, [
    ['cancel', 42],
    ['schedule', 42, end, true],
    ['cancel', 42],
    ['schedule', 42, end + 15000, true],
    ['cancel', 42],
  ]);
});
test('superseded, expired and permission-denied alarms never schedule', async () => {
  events.length = 0;
  const first = update(Date.now() + 60000);
  await update(Date.now() - 100);
  await first;
  permission = 'denied';
  await update(Date.now() + 90000);
  assert.deepEqual(events, [
    ['cancel', 42],
    ['cancel', 42],
  ]);
});
test('posture alarms deduplicate independently and cancel on pause or skip', async () => {
  permission = 'granted';
  events.length = 0;
  const { postureAlarm } = await vite.ssrLoadModule('/components/fitness/restNotification.ts');
  const end = Date.now() + 60000;
  await postureAlarm.updateRestNotification(end);
  await postureAlarm.updateRestNotification(end);
  await postureAlarm.updateRestNotification(end, true);
  await postureAlarm.updateRestNotification();
  assert.deepEqual(events, [['cancel',43], ['schedule',43,end,true], ['cancel',43]]);
});

test('Android receives the deadline immediately and owns delivery, replacement and skip', async t => {
  const calls = [];
  globalThis.nativeAlarm = {
    async update({ deadline }) { calls.push(deadline); return { exact: true }; },
    async finish({ deadline }) { calls.push(['finish', deadline]); return { handled: true }; },
  };
  t.after(() => { delete globalThis.nativeAlarm; });
  const { alertRestEnded } = await vite.ssrLoadModule('/components/fitness/restNotification.ts');
  const end = Date.now() + 120000;
  const first = update(end);
  assert.deepEqual(calls, [end]);
  await first;
  await update(end, true);
  await update(end + 15000);
  await alertRestEnded(end);
  await alertRestEnded(end + 15000);
  await alertRestEnded(end + 15000);
  await update();
  assert.deepEqual(calls, [end, end + 15000, ['finish', end + 15000], 0]);
});

test('countdown shows progress, final cue and hides at expiry', async t => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { RestCountdown } = await vite.ssrLoadModule('/components/fitness/RestAlert.tsx');
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const render = seconds => renderToStaticMarkup(createElement(RestCountdown, {
    startedAt: now - 60000, deadline: now + seconds * 1000,
  }));
  assert.match(render(60), /stroke-dashoffset="50"/);
  assert.match(render(60), /1:00/);
  assert.match(render(10), /Hazırlan/);
  assert.equal(render(0), '');
});

test('rest duration displays minutes and seconds without rounding', async () => {
  const { restLabel } = await vite.ssrLoadModule('/components/fitness/restNotification.ts');
  assert.equal(restLabel(0), 'Kapalı');
  assert.equal(restLabel(57), '57 sn');
  assert.equal(restLabel(125), '2 dk 5 sn');
  assert.equal(restLabel(3600), '60 dk');
});
