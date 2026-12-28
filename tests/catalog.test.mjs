import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false },
});
after(() => vite.close());

test('catalog page renders once and keeps anatomy visible through multi-selection and details', async () => {
  const { FitnessShell } = await vite.ssrLoadModule('/components/fitness/FitnessWorkspace.tsx');
  const { buildCatalog } = await vite.ssrLoadModule('/components/fitness/exerciseCatalog.ts');
  const { weeklyPlan, accountPlan } = await vite.ssrLoadModule('/components/fitness/workoutPlan.ts');
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://localhost/' });
  window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  Object.assign(globalThis, {
    window, document: window.document, localStorage: window.localStorage,
    getComputedStyle: window.getComputedStyle.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const root = createRoot(document.querySelector('#root'));
  const account = {
    postureProgram: { version: 2, since: '2026-12-01' },
    exerciseCatalog: [{ name: 'Triceps Pushdown (V-Bar)', group: 'Triceps' }],
  };
  const store = { account, data: {}, status: 'ready', saving: false, saveRevision: 0 };
  const catalog = buildCatalog([...weeklyPlan, ...accountPlan()], account.exerciseCatalog);
  try {
    await act(() => root.render(React.createElement(FitnessShell, {
      user: { id: 'catalog-test', name: 'Test', email: 'test@example.test' },
      view: 'catalog', onNavigate() {}, store, initialized: true,
    })));
    assert.equal(document.querySelectorAll('.catalog-page').length, 1);
    const cards = [...document.querySelectorAll('.catalog-page .catalog-grid>button')];
    assert.equal(cards.length, catalog.length);
    assert.equal(cards.filter(card => card.textContent.includes('Triceps Pushdown (V Bar)')).length, 1);
    assert.equal(cards.filter(card => card.textContent.includes('Triceps Pushdown (V-Bar)')).length, 0);
    for (const card of cards) {
      assert.ok(card.querySelector('svg path[fill$="-active)"]'), card.textContent);
    }
    assert.equal(document.querySelector('.catalog-foot'), null);

    const incline = cards.find(card => card.textContent.includes('Smith Machine Incline Bench Press'));
    const raise = cards.find(card => card.textContent.includes('Cable Lateral Raise'));
    assert.equal(incline.querySelector('small').textContent, 'Üst göğüs');
    assert.equal(raise.querySelector('small').textContent, 'Yan omuz');
    act(() => incline.click());
    assert.equal(incline.getAttribute('aria-pressed'), 'true');
    assert.ok(incline.querySelector('svg path[fill$="-active)"]'));
    assert.equal(document.querySelector('.catalog-count strong').textContent, '1');
    act(() => raise.click());
    assert.equal(document.querySelector('.catalog-count strong').textContent, '2');
    assert.equal(document.querySelectorAll('.catalog-foot').length, 1);
    act(() => document.querySelector('.catalog-submit').click());
    assert.equal(document.querySelector('.catalog-target strong').textContent, 'Üst göğüs');
    act(() => document.querySelector('.catalog-submit').click());
    assert.equal(document.querySelector('.catalog-target strong').textContent, 'Yan omuz');
    act(() => document.querySelector('[aria-label="Aramaya dön"]').click());
    const selected = [...document.querySelectorAll('.catalog-grid>button[aria-pressed="true"]')];
    assert.equal(selected.length, 2);
    act(() => selected[0].click());
    assert.equal(document.querySelector('.catalog-count strong').textContent, '1');
    act(() => document.querySelector('.catalog-grid>button[aria-pressed="true"]').click());
    assert.equal(document.querySelector('.catalog-foot'), null);
  } finally {
    await act(() => root.unmount());
    window.close();
  }
});

test('all default movements have bilingual guides, scoped media and effort estimates', async () => {
  const {buildCatalog, englishName, guideFor, searchCatalog}=await vite.ssrLoadModule('/components/fitness/exerciseCatalog.ts');
  const {weeklyPlan}=await vite.ssrLoadModule('/components/fitness/workoutPlan.ts');
  const items=buildCatalog(weeklyPlan);
  assert.equal(items.length,237);
  for (const item of items) {
    const guide=guideFor(item.name);
    assert.ok(guide?.tr && guide.demo && guide.effort>=1 && guide.effort<=10,item.name);
    assert.doesNotMatch(englishName(item.name), /[ğüşıöçİ]|Tek Kol|Düz Bar|\bDB\b/i);
    if(guide.video) assert.ok(guide.author && guide.video.toLowerCase().endsWith('.mp4'));
  }
  for (const q of ['tek kol sırt çekiş','TEK KOL SIRT CEKIS','single arm dumbbell row','tek kol db row']) {
    assert.ok(searchCatalog(items,q).some(e=>englishName(e.name)==='Single Arm Dumbbell Row'),q);
  }
  assert.equal(englishName(searchCatalog(items,'şınav')[0].name),'Push-up');
  assert.equal(guideFor('Bu benim özel hareketim'),undefined);
});
