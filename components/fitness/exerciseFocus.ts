// Visual emphasis only. The saved group remains the key for history and volume.
const rules: Record<string, readonly [RegExp, string][]> = {
  'gogus': [
    [/incline|low to high|ust gogus|yukari egimli/, 'Üst göğüs'],
    [/decline|high to low|dips?|alt gogus/, 'Alt göğüs'],
    [/chest press|bench press|floor press|squeeze press|duz press|fly|pec deck|sinav|push up/, 'Orta göğüs'],
  ],
  'omuz': [
    [/rear delt|reverse fly|reverse pec|face pull|arka omuz/, 'Arka omuz'],
    [/lateral raise|side raise|yana acis|yan omuz/, 'Yan omuz'],
    [/shoulder press|overhead press|military press|omuz press|arnold press|front raise|one kaldiris|on omuz/, 'Ön omuz'],
  ],
  'arka omuz': [[/rear delt|reverse fly|reverse pec|face pull/, 'Arka omuz']],
  'sirt': [
    [/rear delt|reverse fly|face pull/, 'Arka omuz'],
    [/shrug|omuz silkme/, 'Üst trapez'],
    [/back extension|hyperextension|bel ekstansiyon/, 'Bel'],
    [/wide grip.*row|chest supported.*row|yatay cekis|genis tutus.*row/, 'Orta sırt'],
    [/low row|tek kol.*row|one arm.*row|single arm.*row|dumbbell row|meadows row/, 'Kanat ve orta sırt'],
    [/pull ?down|pull ?up|chin ?up|barfiks|pullover/, 'Kanat'],
    [/\brow\b|kurek/, 'Orta sırt'],
  ],
  'triceps': [
    [/overhead|bas ustu|french press|skull crusher/, 'Triceps · Uzun baş'],
    [/push ?down|press ?down|dips?/, 'Triceps'],
  ],
  'biceps': [
    [/hammer|cekic|reverse curl/, 'Biceps ve ön kol'],
    [/curl|bukme/, 'Biceps'],
  ],
  'bilek': [
    [/ust bilek|reverse wrist|wrist extension/, 'Ön kol · Ekstansörler'],
    [/wrist curl|alt bilek/, 'Ön kol · Fleksörler'],
    [/reverse curl/, 'Biceps ve ön kol'],
  ],
  'karin': [
    [/side plank|twist|oblique|yan plank|woodchop|bicycle crunch|pallof press/, 'Yan karın'],
    [/leg raise|knee raise|reverse crunch|bacak kaldirma/, 'Alt karın ve kalça fleksörleri'],
    [/crunch|mekik/, 'Üst karın'],
    [/plank|ab wheel|rollout|dead bug/, 'Karın ve yan karın'],
  ],
  'on bacak': [
    [/adductor|ic bacak/, 'İç bacak'],
    [/extension|squat|leg press|cokmel|lunge|split squat|step up|reverse nordic/, 'Kuadriseps'],
  ],
  'kalf': [[/calf|kalf|baldir/, 'Baldır']],
};

const posterior: readonly [RegExp, string][] = [
  [/romanian|\brdl\b|rumen|stiff leg|good morning|pull through/, 'Arka bacak ve kalça'],
  [/hip thrust|glute bridge|kalca koprusu|kickback|hip abduction|lateral band walk|frog pump/, 'Kalça'],
  [/leg curl|hamstring|nordic curl|glute ham raise/, 'Hamstring'],
];

function normalize(text: string) {
  return text.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('ı', 'i').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function exerciseFocus(group: string, name: string) {
  const key = normalize(group);
  const options = ['arka bacak', 'kalca', 'arka bacak kalca'].includes(key) ? posterior
    : Object.hasOwn(rules, key) ? rules[key] : undefined;
  const movement = normalize(name);
  return options?.find(([pattern]) => pattern.test(movement))?.[1] ?? group;
}
