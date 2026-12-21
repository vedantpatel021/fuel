// First-run setup (and "recalculate my targets"): profile → activity → goal → targets.
import { html, useState, num, fmt, today, computeTargets, GOALS, goalOf, ACTIVITY, KG_LB, kgToDisplay, displayToKg, weightUnit, round1, APP_NAME } from '../lib.js';
import { db, setProfile, setGoals, setSettings, logWeight, latestWeight } from '../store.js';
import { Icon, Segmented, Field, NumInput } from '../ui.js';

const PACES = {
  imperial: [{ v: 0.5 / KG_LB, label: '½ lb' }, { v: 1 / KG_LB, label: '1 lb' }, { v: 1.5 / KG_LB, label: '1½ lb' }, { v: 2 / KG_LB, label: '2 lb' }],
  metric: [{ v: 0.25, label: '¼ kg' }, { v: 0.5, label: '½ kg' }, { v: 0.75, label: '¾ kg' }, { v: 1, label: '1 kg' }],
};

export function Setup({ onDone, recalc }) {
  const p = db.profile, lw = latestWeight();
  const [step, setStep] = useState(recalc ? 1 : 0);
  const [units, setUnits] = useState(db.settings.units);
  const [f, setF] = useState(() => {
    const inches = p.heightCm ? p.heightCm / 2.54 : null;
    return {
      sex: p.sex || 'male', age: p.age ? String(p.age) : '',
      cm: p.heightCm ? String(Math.round(p.heightCm)) : '', ft: inches ? String(Math.floor(inches / 12)) : '', inch: inches ? String(Math.round(inches % 12)) : '',
      weight: lw ? String(round1(kgToDisplay(lw.kg, db.settings.units))) : '',
      goalWeight: p.goalWeightKg ? String(round1(kgToDisplay(p.goalWeightKg, db.settings.units))) : '',
      activity: p.activity || 1.375, goal: goalOf(p), pace: 1,
    };
  });
  const [t, setT] = useState(null); // editable targets on the last step
  const set = k => v => setF(prev => ({ ...prev, [k]: v }));

  const switchUnits = u => {
    if (u === units) return;
    const conv = (v, fn) => (num(v) > 0 ? String(round1(fn(num(v)))) : '');
    setF(prev => {
      const next = { ...prev };
      if (u === 'metric') {
        next.weight = conv(prev.weight, v => v / KG_LB); next.goalWeight = conv(prev.goalWeight, v => v / KG_LB);
        const inches = (num(prev.ft) || 0) * 12 + (num(prev.inch) || 0);
        next.cm = inches ? String(Math.round(inches * 2.54)) : '';
      } else {
        next.weight = conv(prev.weight, v => v * KG_LB); next.goalWeight = conv(prev.goalWeight, v => v * KG_LB);
        const inches = num(prev.cm) > 0 ? num(prev.cm) / 2.54 : 0;
        next.ft = inches ? String(Math.floor(inches / 12)) : ''; next.inch = inches ? String(Math.round(inches % 12)) : '';
      }
      return next;
    });
    setUnits(u);
  };

  const heightCm = units === 'metric' ? num(f.cm) : ((num(f.ft) || 0) * 12 + (num(f.inch) || 0)) * 2.54;
  const weightKg = displayToKg(num(f.weight), units);
  const age = num(f.age);
  const step1ok = age >= 13 && age <= 100 && heightCm >= 100 && heightCm <= 250 && weightKg >= 30 && weightKg <= 350;
  const rateKg = f.goal === 'lose' ? -PACES[units][f.pace].v : f.goal === 'gain' ? PACES[units][f.pace].v : 0;
  const profile = { sex: f.sex, age, heightCm, weightKg, activity: f.activity, rateKg, goal: f.goal };

  const toTargets = () => {
    const c = computeTargets(profile);
    setT({ kcal: String(c.kcal), protein: String(c.protein), carbs: String(c.carbs), fat: String(c.fat), tdee: c.tdee });
    setStep(4);
  };
  const finish = () => {
    const gw = num(f.goalWeight);
    setProfile({ sex: f.sex, age, heightCm, activity: f.activity, rateKg, goal: f.goal, goalWeightKg: gw > 0 ? displayToKg(gw, units) : null });
    setGoals({ kcal: Math.round(num(t.kcal)), protein: Math.round(num(t.protein)), carbs: Math.round(num(t.carbs)), fat: Math.round(num(t.fat)) });
    if (!lw || Math.abs(lw.kg - weightKg) > 0.05) logWeight(today(), weightKg);
    setSettings({ units, onboarded: true });
    onDone?.();
  };
  const skip = () => { setSettings({ onboarded: true }); onDone?.(); };
  const back = () => (step <= 1 && recalc ? onDone?.() : setStep(step - 1));
  const targetsOk = t && ['kcal', 'protein', 'carbs', 'fat'].every(k => num(t[k]) >= 0) && num(t.kcal) >= 500;
  const macroKcal = t ? (num(t.protein) || 0) * 4 + (num(t.carbs) || 0) * 4 + (num(t.fat) || 0) * 9 : 0;

  if (step === 0) {
    return html`<div class="page setup welcome">
      <div class="welcome-body">
        <img class="welcome-logo" src="icons/icon.svg" alt="" width="96" height="96" />
        <h1>${APP_NAME}</h1>
        <p>Track calories, macros and weight — free, private, and stored on your phone.</p>
        <ul class="welcome-list">
          <li><span><${Icon} name="scan" size=${20} /></span>Scan barcodes or search millions of foods</li>
          <li><span><${Icon} name="target" size=${20} /></span>Daily calorie and macro targets built for you</li>
          <li><span><${Icon} name="chart" size=${20} /></span>See your trends for food and weight</li>
        </ul>
      </div>
      <footer class="page-foot">
        <button class="btn btn-primary" onClick=${() => setStep(1)}>Get started</button>
        <button class="btn btn-ghost" onClick=${skip}>Skip — I'll set my own targets</button>
      </footer>
    </div>`;
  }

  const titles = ['', 'About you', 'How active are you?', 'What’s your goal?', 'Your daily targets'];
  const next = step === 1 ? () => setStep(2) : step === 2 ? () => setStep(3) : step === 3 ? toTargets : finish;
  const canNext = step === 1 ? step1ok : step === 4 ? targetsOk : true;

  return html`<div class="page setup">
    <header class="page-head">
      <div class="page-head-side"><button class="icon-btn" aria-label="Back" onClick=${back}><${Icon} name=${step === 1 && recalc ? 'x' : 'chevL'} /></button></div>
      <div class="steps" aria-label=${`Step ${step} of 4`}>${[1, 2, 3, 4].map(i => html`<i class=${i <= step ? 'on' : ''}></i>`)}</div>
      <div class="page-head-side right"></div>
    </header>
    <div class="page-body">
      <h1 class="setup-title">${titles[step]}</h1>

      ${step === 1 && html`
        <p class="setup-sub">Used once to estimate how many calories you burn. It never leaves this device.</p>
        <div class="form">
          <${Segmented} value=${units} onChange=${switchUnits} options=${[{ value: 'imperial', label: 'lb · ft' }, { value: 'metric', label: 'kg · cm' }]} />
          <${Segmented} value=${f.sex} onChange=${set('sex')} options=${[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
          <${Field} label="Age" suffix="years"><${NumInput} value=${f.age} onInput=${set('age')} /><//>
          ${units === 'metric'
            ? html`<${Field} label="Height" suffix="cm"><${NumInput} value=${f.cm} onInput=${set('cm')} /><//>`
            : html`<div class="grid2">
                <${Field} label="Height" suffix="ft"><${NumInput} value=${f.ft} onInput=${set('ft')} /><//>
                <${Field} label=${html`<span aria-hidden="true">\u00a0</span>`} suffix="in"><${NumInput} value=${f.inch} onInput=${set('inch')} aria-label="Height inches" /><//>
              </div>`}
          <${Field} label="Current weight" suffix=${weightUnit(units)}><${NumInput} value=${f.weight} onInput=${set('weight')} /><//>
        </div>`}

      ${step === 2 && html`
        <p class="setup-sub">Think about a typical week, including your job and workouts.</p>
        <div class="options">
          ${ACTIVITY.map(a => html`<button key=${a.k} class=${'option' + (f.activity === a.k ? ' on' : '')} aria-pressed=${f.activity === a.k} onClick=${() => set('activity')(a.k)}>
            <div><b>${a.label}</b><span>${a.desc}</span></div>
            <i class="radio"><${Icon} name="check" size=${14} sw=${3} /></i>
          </button>`)}
        </div>`}

      ${step === 3 && html`
        <p class="setup-sub">You can change this any time.</p>
        <div class="options">
          ${GOALS.map(({ k, label, desc }) =>
            html`<button key=${k} class=${'option' + (f.goal === k ? ' on' : '')} aria-pressed=${f.goal === k} onClick=${() => set('goal')(k)}>
              <div><b>${label}</b><span>${desc}</span></div><i class="radio"><${Icon} name="check" size=${14} sw=${3} /></i>
            </button>`)}
        </div>
        ${f.goal === 'recomp' && html`<p class="field-hint" style="margin-top:16px">Sets calories about 10% under what you burn and protein near 1 g per pound of body weight. The muscle comes from lifting — the targets support it.</p>`}
        ${(f.goal === 'lose' || f.goal === 'gain') && html`<div class="form" style="margin-top:22px">
          <div><span class="field-label">Pace per week</span>
            <${Segmented} value=${f.pace} onChange=${set('pace')} options=${PACES[units].map((x, i) => ({ value: i, label: x.label }))} />
            <span class="field-hint">${f.pace <= 1 ? 'A steady pace that’s easier to stick with.' : 'Faster, but harder to keep up.'}</span></div>
          <${Field} label="Goal weight (optional)" suffix=${weightUnit(units)}><${NumInput} value=${f.goalWeight} onInput=${set('goalWeight')} placeholder="—" /><//>
        </div>`}`}

      ${step === 4 && t && html`
        <p class="setup-sub">Based on your details you burn about <b>${fmt(t.tdee)} kcal</b> a day. Adjust anything you like.</p>
        <div class="form">
          <div class="target-hero"><${NumInput} value=${t.kcal} onInput=${v => setT({ ...t, kcal: v })} aria-label="Daily calories" /><span>kcal per day</span></div>
          <div class="grid3">
            ${[['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']].map(([k, label]) => html`<${Field} key=${k} label=${html`<i class="dot" style=${`background:var(--${k})`}></i>${label}`} suffix="g">
              <${NumInput} value=${t[k]} onInput=${v => setT({ ...t, [k]: v })} /><//>`)}
          </div>
          <span class="field-hint center">Macros add up to ${fmt(macroKcal)} kcal</span>
        </div>`}
    </div>
    <footer class="page-foot">
      <button class="btn btn-primary" disabled=${!canNext} onClick=${next}>${step === 4 ? (recalc ? 'Save targets' : 'Start tracking') : 'Continue'}</button>
    </footer>
  </div>`;
}
