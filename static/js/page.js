/* VideoFoundry project page behaviour: hero scene, scroll tour, examples, tables, charts. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const eIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) String(txt).split('\n').forEach((ln, i) => { if (i) e.appendChild(document.createElement('br')); e.appendChild(document.createTextNode(ln)); }); return e; };

  /* ================= scene canvases ================= */
  function sceneCanvas(canvas, getView, getOpts) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, visible = false, raf = 0;
    const t0 = performance.now() / 1000 - 7;
    function resize() {
      const r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, W > 1500 ? 1.5 : 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      frame();
    }
    function frame() {
      const t = reduced ? 8.4 : performance.now() / 1000 - t0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      Foundry.draw(ctx, t, getView(t, W, H), getOpts ? getOpts(t) : {});
    }
    function loop() { raf = 0; if (!visible) return; try { frame(); } catch (e) { console.error(e); } if (!reduced) raf = requestAnimationFrame(loop); }
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf) raf = requestAnimationFrame(loop); }, { rootMargin: '80px' }).observe(canvas);
    window.addEventListener('resize', resize);
    resize();
    return { frame, resize };
  }

  // hero: the hall fills the lower part, the sky (title, chimneys, smoke) the upper part; slow dolly
  function heroView(t, W, H) {
    const hallFrac = H < 740 ? .46 : .5;
    const s = hallFrac * H / 736, visW = W / s, y = 872 - H / (2 * s);
    let x = 1800;
    if (visW < 3640) {
      const xmin = visW / 2 - 20, xmax = 3620 - visW / 2;
      const u0 = clamp((1330 - xmin) / (xmax - xmin)), ph = Math.acos(1 - 2 * u0);
      x = lerp(xmin, xmax, .5 - .5 * Math.cos(t * 2 * Math.PI / 90 + ph));
    }
    return { x, y, s, w: W, h: H };
  }
  const hero = sceneCanvas($('#heroCanvas'), heroView, () => ({ labels: 0 }));

  // tour: camera follows the scroll position through the steps
  const steps = $$('#tourSteps .step'), dots = $('#tourDots');
  steps.forEach(() => dots.appendChild(h('i')));
  let tourIdx = 0;
  function measureTour() {
    const vc = window.innerHeight / 2, cs = steps.map(s => { const r = s.getBoundingClientRect(); return r.top + r.height / 2; });
    let idx = 0;
    if (vc <= cs[0]) idx = 0; else if (vc >= cs[cs.length - 1]) idx = cs.length - 1;
    else for (let i = 0; i < cs.length - 1; i++) if (vc >= cs[i] && vc < cs[i + 1]) { idx = i + (vc - cs[i]) / (cs[i + 1] - cs[i]); break; }
    tourIdx = idx;
    const on = Math.round(idx); [...dots.children].forEach((d, i) => d.classList.toggle('on', i === on));
  }
  function stepView(i, W, H, t) {
    const st = steps[i].dataset, narrow = W < 760, sweep = narrow && st.wide;
    const span = sweep ? 1500 : +st.span * (narrow ? .6 : 1), off = narrow ? 0 : Math.min(470, W * .36);
    let s = (W - off) / span; s = Math.min(s, H / (narrow ? 430 : 540));
    // on a phone the whole line does not fit, so the last step sweeps along it instead
    const x = sweep ? 1800 + Math.sin(t * .22) * 1150 : +st.x;
    return { x: x - (off / 2) / s, y: (sweep ? 560 : +st.y) + (narrow ? H * .2 / s : 0), s };
  }
  function tourView(t, W, H) {
    const i = Math.min(steps.length - 2, Math.floor(tourIdx)), f = eIO(clamp((tourIdx - i - .18) / .64));
    const a = stepView(i, W, H, t), b = stepView(i + 1, W, H, t);
    return { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), f)), w: W, h: H };
  }
  const tour = sceneCanvas($('#tourCanvas'), tourView, () => ({ labels: 1, stage: clamp((tourIdx - 5.5) / .8) * 2 }));
  window.addEventListener('scroll', () => { measureTour(); if (reduced) tour.frame(); $('#nav').classList.toggle('solid', window.scrollY > 40); }, { passive: true });
  measureTour();

  /* ================= reveal + counters ================= */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('.rv').forEach(e => io.observe(e));
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, to = +el.dataset.count, dec = +el.dataset.dec, t0 = performance.now();
    if (reduced) return;
    (function tick() { const p = clamp((performance.now() - t0) / 1300), v = to * (1 - Math.pow(1 - p, 3)); el.textContent = v.toFixed(dec); if (p < 1) requestAnimationFrame(tick); })();
  }), { threshold: .6 });
  $$('[data-count]').forEach(e => cio.observe(e));

  /* ================= crew ================= */
  const CREW = {
    A: [
      ['Collection Guideline Generator', 'blue', 'scroll', 'Derives fixed collection guidelines from the benchmark description: target content, required visual evidence, and suitability criteria.', 'GPT-6 Sol', false],
      ['Query Generator', 'blue', null, 'Turns the guidelines into YouTube search queries and rewrites its search instructions after every round of verifier feedback.', 'GPT-6 Luna', true],
      ['Video Verifier', 'blue', 'paddle', 'Decides whether each candidate, and each trimmed clip, contains the evidence and context needed for annotation. Its feedback drives the next queries.', 'Gemini 3.8 Flash', false],
      ['Video Editor', 'blue', 'scissors', 'Extracts a continuous segment that preserves the necessary evidence and context from videos with suitable intervals.', 'GPT-6 Luna', false],
    ],
    B: [
      ['Annotation Guideline Generator', 'green', 'scroll', 'Derives fixed annotation guidelines: task definitions and output schemas such as temporal grounding, multiple-choice QA or open-ended QA.', 'GPT-6 Sol', false],
      ['Annotation Policy Generator', 'green', 'pen', 'Analyses low-scoring and successful cases and proposes revised annotation policies, two children per refinement step.', 'GPT-6 Luna', true],
      ['Annotation Generator', 'green', 'label', 'Applies the guidelines and the current policy to each video, producing QA pairs with supporting temporal evidence.', 'GPT-6 Luna', false],
      ['Annotation Verifier', 'green', 'clipboard', 'Scores the trained target VideoLLM on validation videos against task-specific criteria and explains every score.', 'GPT-6 Luna', false],
    ],
  };
  const portraits = [];
  for (const k of ['A', 'B']) CREW[k].forEach(([name, team, tool, desc, model, evo], i) => {
    const card = h('div', 'plate agent rv'), cv = h('canvas');
    card.appendChild(cv); card.appendChild(h('h4', null, name));
    const meta = h('div', 'meta');
    meta.appendChild(h('span', 'chip ' + (evo ? (team === 'blue' ? 'red' : 'purple') : 'grey'), evo ? 'Self-evolving' : 'Fixed role'));
    meta.appendChild(h('span', 'chip ' + team, model));
    card.appendChild(meta); card.appendChild(h('p', null, desc));
    $('#crew' + k).appendChild(card); io.observe(card);
    portraits.push({ cv, team, tool, ph: i * 1.7 + (k === 'B' ? 3 : 0) });
  });
  let crewVisible = false;
  function drawCrew() {
    const t = reduced ? 2 : performance.now() / 1000;
    for (const p of portraits) {
      const r = p.cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = Math.round(r.width), H = Math.round(r.height);
      if (p.cv.width !== Math.round(W * dpr)) { p.cv.width = Math.round(W * dpr); p.cv.height = Math.round(H * dpr); }
      const ctx = p.cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const tt = t + p.ph, wave = p.tool == null;
      Foundry.robot(ctx, W / 2, H - 6, {
        team: p.team, s: .98, dir: 1, idle: tt * 2.2, tool: p.tool, blink: (tt / 3.4) % 1 < .05,
        armF: wave ? 2.5 + Math.sin(tt * 5) * .35 : (p.tool === 'pen' ? 1.7 + Math.sin(tt * 8) * .14 : 1.9 + Math.sin(tt * 1.7) * .12),
        toolData: p.tool === 'paddle' ? (Math.floor(tt / 1.6) % 3 !== 0) : (p.tool === 'scissors' ? .5 + .5 * Math.sin(tt * 6) : (p.tool === 'pen' ? Math.sin(tt * 8) : undefined)),
        nod: Math.sin(tt * 1.9) * .8,
      });
    }
    if (crewVisible && !reduced) requestAnimationFrame(drawCrew);
  }
  new IntersectionObserver(es => { const v = es[0].isIntersecting; if (v && !crewVisible) { crewVisible = true; requestAnimationFrame(drawCrew); } crewVisible = v; }, { rootMargin: '100px' }).observe($('#crew'));

  /* ================= feedback examples ================= */
  const FB = [
    { b: 'VALU', d: 'Video anomaly detection',
      q: ['local news video building evacuation smoke visible people responding', 'compilations, and broadcasts whose fragmented footage or persistent answer-revealing graphics could not be repaired by trimming.', 'police bodycam apartment fire evacuation rescue on scene footage', 'Temporally localizing an evacuation needs continuous footage of the incident as it unfolds. News broadcasts cut between fragmented views, so the revised query targets on-scene bodycam footage.'],
      p: ['The man in dark clothing pulls the person in the light shirt over the railing.', 'The person in the light shirt appears to force the man in dark clothing backward over the railing, which matches option C, not A.', 'check every descriptive option claim by claim against those facts, including subject, action, direction, sequence, and outcome.', 'Two options describe the same people at a railing but swap who forces whom over it. The model picked the reversed roles.'] },
    { b: 'ReXSonoVQA', d: 'Medical video understanding',
      q: ['Shoulder ultrasound examination with arm repositioning and probe adjustment across tendon views', 'The video contains no ultrasound image stream, probe operation, or active ultrasound scanning sequence. It consists entirely of an in-office interview and consultation between a physician and patient.', 'Dynamic wrist ultrasound examining the median nerve during wrist movement', 'Questions about probe maneuvers need footage of the examination in progress, so the search shifts to a specific procedure with visible, continuous ultrasound acquisition.'],
      p: ['This is an endoscopic ultrasound (EUS) survey of the pancreas.', 'The answer identifies the examination as an EUS pancreas survey, but the clip shows a transvaginal pelvic examination progressing through uterine and ovarian views.', '… the current protocol phase or step with its broader workflow objective or next logical step.', 'The model named the wrong examination. The revised instruction links the observed examination step to its clinical purpose.'] },
    { b: 'MedVidBench', d: 'Medical video understanding',
      q: ['Robotic-assisted surgery procedure video', 'The media is a promotional overview montage composed of quick cinematic cutaways, staged robot preparation shots, console wide angles, and a brief non-anatomic synthetic suturing demo.', 'Robot-assisted prostatectomy surgical procedure video', 'A broad query returned a promotional montage instead of continuous procedural footage, so the revised query names a specific surgical procedure.'],
      p: ['From <25 seconds> to <35 seconds>.', 'The submitted interval (25–35 s) shows nasal assessment/preparation, not insertion. The visible insertion occurs later, approximately 96–136 s, so the submitted interval does not meaningfully overlap the target action.', 'Check the clip timeline across its full span and confirm that each proposed interval overlaps visible evidence of the named action', 'Asked to localize the insertion of a nasogastric tube, the model returned the preparation that precedes it.'] },
    { b: 'RoboBench-MCQ', d: 'Robotic reasoning',
      q: ['humanoid robot pouring tea between a teapot and cups', 'The recent unrelated results support using more explicit robot-action wording, without treating titles or query wording as evidence.', 'robot gripper aligning and inserting a component into a fixture', 'Manipulation reasoning needs videos that clearly show how a robot moves and interacts with objects, so the query names a specific manipulation sequence.'],
      p: ['Approximately 8–10 seconds', 'The bag is lowered toward and into the open container from approximately 5–8 seconds. The 8–10 second interval mostly shows the bag settling and the gripper releasing it.', 'Do not confuse a later settling, release, or continued state with the queried action.', 'A gripper lowers a bag into a container, then releases it. The model localized the release instead of the lowering.'] },
    { b: 'GroundingYT', d: 'Spatio-temporal grounding',
      q: ['cooking tutorial with pots pans and kitchen tools in use', 'Some cookware-oriented results instead showed equipment explanations, while some recipe results were promotional montages or synthetic imagery.', 'wok cooking lesson with ingredients prepared and stir-fried', 'Temporal grounding needs cooking actions with identifiable start and end times. The revised query asks for ingredients being prepared and stir-fried rather than cookware in general.'],
      p: ['{"point_x":235,"point_y":150,"box":[180,0,300,200]}', 'The box covers part of the bag’s upper body, but misses the nozzle and dispensing area near the bottom center, so it poorly localizes the queried action.', 'Draw the region tightly around the action evidence, not merely a nearby object or a broad part of the scene.', 'A cook pipes a mixture into a steaming pot. The predicted box covers the bag but not the nozzle where the action happens.'] },
    { b: 'V-STaR', d: 'Spatio-temporal grounding',
      q: ['city traffic and vehicles moving through busy intersections video', 'The previous market, dance, wildlife-camera, and city-intersection queries produced useful sources, but these themes are already represented.', 'mechanic changing a tire beside a car video', 'Traffic and dance videos were already covered while object interactions were under-represented, so the Query Generator targets a new activity.'],
      p: ['[15,21]', 'The two men are carrying the container toward the truck by about 12 seconds, and it is inside by about 26 seconds.', 'Set the target interval to cover the full described action: check its onset and completion in the video, and ensure the question does not imply a broader or narrower event than the target.', 'Two men carry a container to a truck and load it. The predicted interval keeps only the middle of the sequence.'] },
  ];
  const ARROW = '<svg viewBox="0 0 14 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 1v15M2 11l5 5 5-5"/></svg>';
  function fbox(cls, lab, txt) { const b = h('div', 'fbox ' + cls); b.appendChild(h('div', 'lab', lab)); b.appendChild(h('div', 'txt', txt)); return b; }
  function loopCard(host, img, title, sub, rows, why) {
    host.textContent = '';
    const hd = h('header'), im = h('img'); im.src = img; im.alt = ''; hd.appendChild(im);
    const tw = h('div'); tw.appendChild(h('h4', null, title)); tw.appendChild(h('small', null, sub)); hd.appendChild(tw); host.appendChild(hd);
    const fl = h('div', 'flow');
    rows.forEach((r, i) => { if (i) { const a = h('div', 'arrow'); a.innerHTML = ARROW; fl.appendChild(a); } fl.appendChild(fbox(r[0], r[1], r[2])); });
    host.appendChild(fl); host.appendChild(h('p', 'why', why));
  }
  function showFB(i) {
    const e = FB[i];
    $$('#fbTabs .tab').forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', k === i); });
    loopCard($('#fbQuery'), 'static/img/robot_collector.png', 'Self-evolving search query', 'Video Verifier feedback → Query Generator',
      [['', 'Previous query', e.q[0]], ['fb', 'Verifier feedback', e.q[1]], ['new blue', 'Revised query', e.q[2]]], e.q[3]);
    loopCard($('#fbPolicy'), 'static/img/robot_annotator.png', 'Self-evolving annotation policy', 'Annotation Verifier feedback → Policy Generator',
      [['', 'Target VideoLLM response', e.p[0]], ['fb', 'Verifier feedback', e.p[1]], ['new green', 'Revised annotation policy', e.p[2]]], e.p[3]);
  }
  FB.forEach((e, i) => { const b = h('button', 'tab'); b.setAttribute('role', 'tab'); b.appendChild(document.createTextNode(e.b)); b.appendChild(h('small', null, e.d)); b.addEventListener('click', () => showFB(i)); $('#fbTabs').appendChild(b); });
  showFB(3);

  /* ================= data (as reported in the paper) ================= */
  const COLS = [['VALU', ['TDG\nmIoU', 'TDG\nmR', 'ALD\nmIoU', 'ALD\nmR', 'ADC\nAcc.']], ['ReXSonoVQA', ['Free', 'MCQ\n(%)']], ['MedVidBench', ['Acc.', 'mIoU', 'F1']], ['RoboBench-MCQ', ['Perc.', 'Aff.', 'Error']], ['GroundingYT', ['Acc.', 'mAP']], ['V-STaR', ['Temporal\nmIoU', 'Spatial\nmIoU', 'mAM\n×100']]];
  const GROUPS = [['Anomaly', 5, 'g1'], ['Medical Grounding', 5, 'g2'], ['Robotic Reasoning', 3, 'g3'], ['Spatio-Temporal Grounding', 5, 'g4']];
  const ROWS = [['Zero-shot', null, null], ['Static engine', false, false], ['Self-evolving collector', true, false], ['Self-evolving annotator', false, true], ['VideoFoundry', true, true]];
  const T1 = {
    'Qwen3.5-2B': [
      [55.7, 56.4, 20.7, 18.0, 57.1, 15.5, 24.5, 19.6, 1.9, 15.5, 30.6, 28.0, 21.5, 61.9, 15.8, 9.9, 1.1, 20.9],
      [64.3, 66.7, 41.5, 41.8, 47.0, 19.1, 26.9, 19.6, 6.6, 17.8, 31.1, 27.5, 21.9, 61.8, 39.7, 15.2, 1.8, 21.7],
      [65.0, 67.7, 54.3, 54.9, 48.0, 21.9, 26.9, 20.2, 8.5, 22.4, 31.9, 28.0, 25.7, 62.6, 40.2, 15.3, 2.4, 22.0],
      [59.9, 61.9, 39.5, 38.0, 51.8, 19.8, 26.1, 19.4, 8.4, 19.9, 31.9, 27.8, 28.6, 62.3, 54.3, 16.3, 2.0, 21.9],
      [67.0, 69.2, 57.9, 58.5, 66.0, 22.3, 27.3, 22.1, 10.9, 22.7, 32.0, 28.1, 27.9, 63.2, 56.4, 20.4, 3.3, 24.4]],
    'InternVL3.5-4B': [
      [37.0, 35.4, 17.9, 15.7, 37.1, 9.3, 20.5, 13.4, 3.7, 5.2, 35.6, 20.2, 28.1, 53.1, 3.9, 5.7, 2.2, 19.9],
      [49.1, 48.4, 38.7, 36.8, 43.4, 13.6, 18.9, 13.1, 8.7, 5.9, 35.5, 23.1, 27.8, 57.4, 50.2, 10.0, 4.0, 23.7],
      [57.6, 58.8, 49.5, 49.3, 43.4, 15.1, 18.5, 13.2, 10.6, 6.0, 35.3, 22.5, 28.8, 54.8, 44.0, 11.8, 4.7, 25.0],
      [55.8, 56.7, 40.8, 40.0, 46.5, 16.3, 18.1, 13.1, 8.8, 5.5, 35.1, 24.1, 27.4, 58.0, 52.3, 15.4, 4.3, 25.8],
      [59.7, 60.7, 57.1, 58.4, 55.8, 17.0, 21.3, 13.6, 9.6, 6.4, 35.8, 21.2, 29.8, 63.8, 53.6, 16.1, 4.4, 27.2]],
  };
  const f1 = v => v.toFixed(1);
  let bb = 'Qwen3.5-2B';
  function renderTable() {
    const tb = $('#resTable'); tb.textContent = '';
    const th = (txt, attrs, cls) => { const e = h('th', cls, txt); for (const k in (attrs || {})) e.setAttribute(k, attrs[k]); return e; };
    const head = h('thead'), r1 = h('tr', 'grp'), r2 = h('tr', 'bn'), r3 = h('tr');
    r1.appendChild(th('Training setting', { rowspan: 3 })); r1.appendChild(th('Self-evolution', { colspan: 2 }));
    GROUPS.forEach(g => r1.appendChild(th(g[0], { colspan: g[1] }, g[2])));
    r2.appendChild(th('Search\nquery', { rowspan: 2 })); r2.appendChild(th('Annotation\npolicy', { rowspan: 2 }));
    COLS.forEach(c => r2.appendChild(th(c[0], { colspan: c[1].length }, 'sep')));
    COLS.forEach(c => c[1].forEach((m, i) => r3.appendChild(th(m, null, i ? '' : 'sep'))));
    head.append(r1, r2, r3); tb.appendChild(head);
    const body = h('tbody'), data = T1[bb];
    const best = data[0].map((_, j) => Math.max(...data.map(r => r[j])));
    ROWS.forEach((row, i) => {
      const tr = h('tr', i === 4 ? 'vf' : ''); tr.appendChild(h('td', null, row[0]));
      for (const v of [row[1], row[2]]) tr.appendChild(h('td', v == null ? 'na' : v ? 'ck' : 'xx', v == null ? '—' : v ? '✓' : '✗'));
      let j = 0;
      COLS.forEach(c => c[1].forEach((m, k) => { const v = data[i][j]; const td = h('td', (k ? '' : 'sep ') + (v === best[j] ? 'best' : ''), f1(v)); tr.appendChild(td); j++; }));
      body.appendChild(tr);
    });
    tb.appendChild(body);
  }

  /* ================= chart helpers ================= */
  const NS = 'http://www.w3.org/2000/svg';
  const S = (tag, attrs, parent, txt) => { const e = document.createElementNS(NS, tag); for (const k in (attrs || {})) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; if (parent) parent.appendChild(e); return e; };
  const CS = getComputedStyle(document.documentElement), col = n => CS.getPropertyValue(n).trim();
  const K = { s1: col('--s1'), s2: col('--s2'), s3: col('--s3'), s4: col('--s4'), neutral: col('--neutral'), surf: col('--surface'), grid: '#223256', axis: '#33497a', t1: '#eef3ff', t2: '#a8b8d8' };
  const tip = $('#tip');
  function showTip(ev, title, rows) {
    tip.textContent = '';
    if (title) tip.appendChild(h('div', 'h', title));
    for (const r of rows) {
      const d = h('div', 'r'), l = h('span');
      if (r.c) { const k = h('i'); k.style.borderColor = r.c; l.appendChild(k); }
      l.appendChild(document.createTextNode(r.n)); d.appendChild(l); d.appendChild(h('b', null, r.v)); tip.appendChild(d);
    }
    const x = Math.min(window.innerWidth - tip.offsetWidth - 12, ev.clientX + 14), y = Math.max(8, ev.clientY - tip.offsetHeight - 12);
    tip.style.left = x + 'px'; tip.style.top = y + 'px'; tip.classList.add('on');
  }
  const hideTip = () => tip.classList.remove('on');
  function hit(node, title, rows) {
    node.setAttribute('tabindex', '0');
    node.addEventListener('pointermove', e => showTip(e, title, rows));
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('focus', () => { const r = node.getBoundingClientRect(); showTip({ clientX: r.left + r.width / 2, clientY: r.top }, title, rows); });
    node.addEventListener('blur', hideTip);
  }
  function dataView(host, heads, rows) {
    heads = heads.map(x => String(x).replace('\n', ' '));
    const d = h('details', 'data'); d.appendChild(h('summary', null, 'View data'));
    const t = h('table'), hr = h('tr'); heads.forEach(x => hr.appendChild(h('th', null, x))); t.appendChild(hr);
    rows.forEach(r => { const tr = h('tr'); r.forEach(x => tr.appendChild(h('td', null, String(x)))); t.appendChild(tr); });
    d.appendChild(t); host.appendChild(d);
  }
  function frame(host, o) {
    host.textContent = '';
    const W = Math.max(300, Math.round(host.clientWidth)), H = o.H || 300, m = Object.assign({ l: 46, r: 18, t: 14, b: 42 }, o.m || {});
    const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.label || '' }, host);
    const X = v => m.l + (v - o.xd[0]) / (o.xd[1] - o.xd[0]) * (W - m.l - m.r), Y = v => H - m.b - (v - o.yd[0]) / (o.yd[1] - o.yd[0]) * (H - m.t - m.b);
    for (const v of o.yt) { S('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: K.grid, 'stroke-width': 1 }, svg); S('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'axt' }, svg, o.yf ? o.yf(v) : v); }
    for (const v of o.xt) S('text', { x: X(v), y: H - m.b + 17, 'text-anchor': 'middle', class: 'axt' }, svg, o.xf ? o.xf(v) : v);
    S('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: K.axis, 'stroke-width': 1 }, svg);
    if (o.xl) S('text', { x: (m.l + W - m.r) / 2, y: H - 6, 'text-anchor': 'middle' }, svg, o.xl);
    if (o.yl) S('text', { x: 12, y: (m.t + H - m.b) / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${(m.t + H - m.b) / 2})` }, svg, o.yl);
    return { svg, X, Y, W, H, m };
  }
  const dot = (svg, x, y, r, fill, ring) => S('circle', { cx: x, cy: y, r, fill, stroke: ring || K.surf, 'stroke-width': 2 }, svg);
  const hollow = (svg, x, y, r) => S('circle', { cx: x, cy: y, r, fill: K.surf, stroke: K.neutral, 'stroke-width': 2 }, svg);

  /* ---- dumbbell: zero-shot -> VideoFoundry ---- */
  const DUMB = [['VALU', 'ALD mIoU', 2], ['ReXSonoVQA', 'Free', 5], ['MedVidBench', 'mIoU', 8], ['RoboBench-MCQ', 'Error', 12], ['GroundingYT', 'mAP', 14], ['V-STaR', 'Temporal mIoU', 15]];
  function chDumb() {
    const host = $('#chDumb'); host.textContent = '';
    const W = Math.max(300, Math.round(host.clientWidth)), narrow = W < 560, rh = narrow ? 56 : 44, ml = narrow ? 8 : 210, mr = 66, H = DUMB.length * rh + 34;
    const svg = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Zero-shot versus VideoFoundry on one metric per benchmark' }, host);
    const X = v => ml + v / 70 * (W - ml - mr), d = T1[bb];
    for (const v of [0, 20, 40, 60]) { S('line', { x1: X(v), x2: X(v), y1: 6, y2: H - 26, stroke: K.grid, 'stroke-width': 1 }, svg); S('text', { x: X(v), y: H - 8, 'text-anchor': 'middle', class: 'axt' }, svg, v); }
    DUMB.forEach(([b, mname, j], i) => {
      const y = 6 + i * rh + (narrow ? rh * .68 : rh / 2), z = d[0][j], v = d[4][j];
      const lab = S('text', { x: narrow ? ml : ml - 14, y: narrow ? y - 17 : y + 4, 'text-anchor': narrow ? 'start' : 'end', class: 'pri' }, svg, b);
      S('tspan', { fill: K.t2, 'font-weight': 400 }, lab, '  ' + mname);
      S('line', { x1: X(z), x2: X(v), y1: y, y2: y, stroke: '#3d5894', 'stroke-width': 4, 'stroke-linecap': 'round' }, svg);
      dot(svg, X(z), y, 5, K.neutral); dot(svg, X(v), y, 6.5, K.s1);
      S('text', { x: X(v) + 12, y: y + 4, class: 'pri' }, svg, f1(v));
      S('text', { x: W - 4, y: y + 4, 'text-anchor': 'end' }, svg, '+' + f1(v - z));
      const hr = S('rect', { x: 0, y: y - rh / 2, width: W, height: rh, fill: 'transparent' }, svg);
      hit(hr, b + ' · ' + mname, [{ c: K.neutral, n: 'Zero-shot', v: f1(z) }, { c: K.s1, n: 'VideoFoundry', v: f1(v) }]);
    });
    dataView(host, ['Benchmark', 'Metric', 'Zero-shot', 'VideoFoundry'], DUMB.map(([b, mname, j]) => [b, mname, f1(d[0][j]), f1(d[4][j])]));
  }

  /* ---- Fig. 6: verifier-benchmark correlation, performance over steps ---- */
  const POL = [['P0', .8162, 55.8, 1, 10, 4], ['P00', .8102, 58.3, 0, -4, 20], ['P01', .8134, 58.8, 0, -10, -10], ['P021', .8156, 59.5, 0, 10, 4], ['P03', .8223, 60.9, 0, -8, 20], ['P02', .8264, 61.5, 1, -8, 20], ['P020', .8300, 63.6, 1, -12, 4]];
  function chCorr() {
    const host = $('#chCorr'), f = frame(host, { xd: [.808, .832], yd: [54.5, 65], xt: [.810, .815, .820, .825, .830], yt: [56, 58, 60, 62, 64], xf: v => v.toFixed(3), xl: 'Verifier score S(P)', yl: 'Average benchmark performance', m: { l: 54, b: 46 }, label: 'Verifier score versus benchmark performance for seven policies' });
    POL.forEach(([n, x, y, sel, dx, dy]) => {
      const px = f.X(x), py = f.Y(y);
      if (sel) dot(f.svg, px, py, 6, K.s1); else hollow(f.svg, px, py, 5);
      S('text', { x: px + dx, y: py + dy, 'text-anchor': dx < 0 ? 'end' : 'start', class: 'pri' }, f.svg, n);
      hit(S('circle', { cx: px, cy: py, r: 14, fill: 'transparent' }, f.svg), n + (sel ? ' · selected' : ' · unselected'), [{ n: 'Verifier score', v: x.toFixed(4) }, { n: 'Benchmark', v: f1(y) }]);
    });
    dataView(host, ['Policy', 'Verifier score', 'Benchmark', 'Selected'], POL.map(p => [p[0], p[1].toFixed(4), f1(p[2]), p[3] ? 'yes' : 'no']));
  }
  function chSteps() {
    const host = $('#chSteps'), f = frame(host, { xd: [-.35, 3.6], yd: [54.5, 65], xt: [0, 1, 2, 3], yt: [56, 58, 60, 62, 64], xl: 'Refinement step', yl: 'Average benchmark performance', m: { l: 54, b: 46 }, label: 'Benchmark performance of the selected policy over refinement steps' });
    const sel = [[0, 55.8, 'P0'], [1, 55.8, 'P0'], [2, 61.5, 'P02'], [3, 63.6, 'P020']], un = [[1, 58.3, 'P00', -10, 4], [1, 58.8, 'P01', 10, -4], [2, 60.9, 'P03', 10, 14], [3, 59.5, 'P021', 10, 4]];
    S('polyline', { points: sel.map(p => f.X(p[0]) + ',' + f.Y(p[1])).join(' '), fill: 'none', stroke: K.s1, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, f.svg);
    un.forEach(([x, y, n, dx, dy]) => { hollow(f.svg, f.X(x), f.Y(y), 5); S('text', { x: f.X(x) + dx, y: f.Y(y) + dy, 'text-anchor': dx < 0 ? 'end' : 'start' }, f.svg, n); hit(S('circle', { cx: f.X(x), cy: f.Y(y), r: 13, fill: 'transparent' }, f.svg), n + ' · unselected, step ' + x, [{ n: 'Benchmark', v: f1(y) }]); });
    sel.forEach(([x, y, n], i) => { dot(f.svg, f.X(x), f.Y(y), 6, K.s1); S('text', { x: f.X(x) + (i === 3 ? 12 : 0), y: f.Y(y) + (i === 3 ? 4 : i < 2 ? 20 : -12), 'text-anchor': i === 3 ? 'start' : 'middle', class: 'pri' }, f.svg, i === 3 ? n + ' · 63.6' : n); hit(S('circle', { cx: f.X(x), cy: f.Y(y), r: 14, fill: 'transparent' }, f.svg), n + ' · selected, step ' + x, [{ n: 'Benchmark', v: f1(y) }]); });
    dataView(host, ['Step', 'Policy', 'Benchmark', 'Selected'], sel.map(p => [p[0], p[2], f1(p[1]), 'yes']).concat(un.map(p => [p[0], p[2], f1(p[1]), 'no'])));
  }

  /* ---- Fig. 7a: cost efficiency ---- */
  const COST = [['VideoFoundry', 27.0, 64.7, 2, -13], ['Collection Evolution', 9.78, 54.5, 11, -6], ['Annotation Evolution', 14.87, 51.2, 11, 4], ['Static Engine', .9, 50.8, 11, 19], ['Human', 277.9, 53.8, -11, 4]];
  function chCost() {
    const host = $('#chCost'), f = frame(host, { xd: [-12, 300], yd: [48, 68.5], xt: [0, 50, 100, 150, 200, 250], yt: [50, 55, 60, 65], xf: v => '$' + v, xl: 'Cost per 100 training videos (USD)', yl: 'Average performance', m: { l: 54, b: 46 }, label: 'Average performance versus data construction cost' });
    const vx = f.X(27), vy = f.Y(64.7), hx = f.X(277.9), hy = f.Y(53.8);
    const mk = S('defs', {}, f.svg); const ar = S('marker', { id: 'arr', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, mk); S('path', { d: 'M0 0L10 5L0 10z', fill: K.t2 }, ar);
    S('line', { x1: hx, y1: hy - 10, x2: hx, y2: vy, stroke: K.t2, 'stroke-width': 1.5, 'marker-end': 'url(#arr)' }, f.svg);
    S('line', { x1: hx, y1: vy, x2: vx + 12, y2: vy, stroke: K.t2, 'stroke-width': 1.5, 'marker-end': 'url(#arr)' }, f.svg);
    S('text', { x: hx - 8, y: (hy + vy) / 2 + 4, 'text-anchor': 'end', class: 'pri' }, f.svg, '+10.9 points');
    S('text', { x: (hx + vx) / 2 + 30, y: vy + 18, 'text-anchor': 'middle', class: 'pri' }, f.svg, '10.3× cheaper');
    COST.forEach(([n, x, y, dx, dy], i) => {
      const px = f.X(x), py = f.Y(y);
      dot(f.svg, px, py, i ? 5 : 7, i ? K.neutral : K.s1);
      const narrowName = f.W < 430 && i && i < 4 ? n.replace(' Evolution', ' Evo.') : n;
      S('text', { x: px + dx, y: py + dy, 'text-anchor': dx < 0 ? 'end' : 'start', class: i ? '' : 'pri' }, f.svg, i === 0 ? narrowName + ' · 64.7' : narrowName);
      hit(S('circle', { cx: px, cy: py, r: 14, fill: 'transparent' }, f.svg), n, [{ n: 'Average performance', v: f1(y) }, { n: 'Cost / 100 videos', v: '$' + x.toFixed(2) }]);
    });
    dataView(host, ['Data source', 'Cost per 100 videos (USD)', 'Average performance'], COST.map(c => [c[0], c[1].toFixed(2), f1(c[2])]));
  }

  /* ---- Fig. 7b: data scalability ---- */
  const NV = [50, 100, 200, 400, 800];
  const SCALE = [['VideoFoundry', K.s1, [62.9, 64.7, 64.8, 67.3, 72.0]], ['Static Engine', K.s2, [53.3, 50.8, 50.4, 48.3, 53.9]], ['Collection Evolution', K.s3, [55.0, 54.5, 57.2, 54.5, 55.3]], ['Annotation Evolution', K.s4, [48.4, 51.2, 59.2, 59.8, 62.1]]];
  function chScale() {
    const host = $('#chScale'), lg = $('#lgScale'); lg.textContent = '';
    SCALE.forEach(s => { const sp = h('span'), k = h('i'); k.style.borderColor = s[1]; sp.appendChild(k); sp.appendChild(document.createTextNode(s[0])); lg.appendChild(sp); });
    const f = frame(host, { xd: [0, 850], yd: [45, 75], xt: NV, yt: [50, 55, 60, 65, 70], xl: 'Number of training videos', yl: 'Average performance', m: { l: 54, b: 46, r: 44 }, label: 'Average performance versus number of training videos' });
    S('line', { x1: f.m.l, x2: f.W - f.m.r, y1: f.Y(47.7), y2: f.Y(47.7), stroke: K.t2, 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }, f.svg);
    S('text', { x: f.W - f.m.r, y: f.Y(47.7) + 15, 'text-anchor': 'end' }, f.svg, 'Zero-shot · 47.7');
    const cross = S('line', { y1: f.m.t, y2: f.H - f.m.b, stroke: K.t2, 'stroke-width': 1, opacity: 0 }, f.svg);
    SCALE.slice().reverse().forEach(([n, c, v]) => {
      S('polyline', { points: v.map((y, i) => f.X(NV[i]) + ',' + f.Y(y)).join(' '), fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, f.svg);
      v.forEach((y, i) => dot(f.svg, f.X(NV[i]), f.Y(y), 4.5, c));
    });
    S('text', { x: f.X(800) + 9, y: f.Y(72) + 4, class: 'pri' }, f.svg, '72.0');
    const ov = S('rect', { x: f.m.l, y: f.m.t, width: f.W - f.m.l - f.m.r, height: f.H - f.m.t - f.m.b, fill: 'transparent', tabindex: 0 }, f.svg);
    const at = ev => { const r = f.svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * f.W; let bi = 0, bd = 1e9; NV.forEach((n, i) => { const d = Math.abs(f.X(n) - x); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const show = (ev, i) => { cross.setAttribute('x1', f.X(NV[i])); cross.setAttribute('x2', f.X(NV[i])); cross.setAttribute('opacity', .6); showTip(ev, NV[i] + ' training videos', SCALE.map(s => ({ c: s[1], n: s[0], v: f1(s[2][i]) }))); };
    ov.addEventListener('pointermove', e => show(e, at(e)));
    ov.addEventListener('pointerleave', () => { cross.setAttribute('opacity', 0); hideTip(); });
    ov.addEventListener('focus', () => { const r = ov.getBoundingClientRect(); show({ clientX: r.right - 40, clientY: r.top + 20 }, 4); });
    ov.addEventListener('blur', () => { cross.setAttribute('opacity', 0); hideTip(); });
    dataView(host, ['Training videos'].concat(SCALE.map(s => s[0])), NV.map((n, i) => [n].concat(SCALE.map(s => f1(s[2][i])))));
  }

  /* ---- Fig. 4a: cluster occupancy before / after ---- */
  const CB = [6, 12, 3, 0, 15, 4, 1, 2, 8, 0, 5, 11, 27, 1, 1, 0, 3, 1, 0, 0], CA = [11, 2, 2, 2, 2, 7, 13, 4, 7, 3, 0, 5, 5, 8, 10, 1, 5, 1, 1, 11];
  const CORD = CB.map((v, i) => i).sort((a, b) => CB[b] - CB[a] || a - b);
  function chClus() {
    const host = $('#chClus'), f = frame(host, { xd: [.3, 20.7], yd: [0, 30], xt: [1, 5, 10, 15, 20], yt: [0, 10, 20, 30], yf: v => v + '%', xl: 'Cluster (sorted by share before self-evolving)', yl: 'Share of videos', m: { l: 54, b: 46 }, label: 'Share of training videos per visual cluster before and after self-evolving' });
    const slot = f.X(2) - f.X(1), bw = Math.max(3, Math.min(10, (slot - 6) / 2)), y0 = f.Y(0);
    const bar = (x, v, c) => { if (v <= 0) return; const y = f.Y(v), r = Math.min(4, bw / 2, (y0 - y)); S('path', { d: `M${x} ${y0}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + bw - r}Q${x + bw} ${y} ${x + bw} ${y + r}V${y0}Z`, fill: c }, f.svg); };
    CORD.forEach((ci, k) => {
      const cx = f.X(k + 1);
      bar(cx - bw - 1, CB[ci], K.neutral); bar(cx + 1, CA[ci], K.s1);
      hit(S('rect', { x: cx - slot / 2, y: f.m.t, width: slot, height: y0 - f.m.t, fill: 'transparent' }, f.svg), 'Cluster ' + (k + 1), [{ c: K.neutral, n: 'Before', v: CB[ci] + '%' }, { c: K.s1, n: 'After', v: CA[ci] + '%' }]);
    });
    S('text', { x: f.X(1) + bw + 6, y: f.Y(27) + 4, class: 'pri' }, f.svg, '27% in one cluster');
    dataView(host, ['Cluster', 'Before (%)', 'After (%)'], CORD.map((ci, k) => [k + 1, CB[ci], CA[ci]]));
  }

  /* ================= small tables ================= */
  function mini(id, heads, rows) {
    const t = $(id); t.textContent = '';
    const hd = h('thead'), hr = h('tr'); heads.forEach((x, i) => hr.appendChild(h('th', i < (heads.left || 1) ? 'l' : '', x))); hd.appendChild(hr); t.appendChild(hd);
    const b = h('tbody');
    rows.forEach(r => { const tr = h('tr', r.cls || ''), off = heads.length - r.c.length; r.c.forEach((x, i) => { const td = h('td', (i + off < (heads.left || 1) ? 'l ' : '') + (r.k && r.k[i] ? r.k[i] : ''), x == null ? '' : String(x)); if (r.span && r.span[i]) td.setAttribute('rowspan', r.span[i]); tr.appendChild(td); }); b.appendChild(tr); });
    t.appendChild(b);
  }
  const V5 = ['TDG\nmIoU', 'TDG\nmR', 'ALD\nmIoU', 'ALD\nmR', 'ADC\nAcc.'];
  mini('#tS2', ['Method'].concat(V5, ['Avg.']), [
    { c: ['Zero-shot', 55.7, 56.4, 20.7, 18.0, 57.1, 41.6].map((v, i) => i ? f1(v) : v) },
    { c: ['DVD', 63.8, 66.3, 47.2, 45.5, 50.0, 54.5].map((v, i) => i ? f1(v) : v) },
    { c: ['MAVEN', 60.4, 62.0, 48.8, 47.8, 62.0, 56.2].map((v, i) => i ? f1(v) : v) },
    { c: ['VideoFoundry', 67.0, 69.2, 57.9, 58.5, 66.0, 63.7].map((v, i) => i ? f1(v) : v), cls: 'vf' }]);
  const T2 = [['Qwen3.5-2B', [['Zero-shot', 55.7, 56.4, 20.7, 18.0, 57.1, 41.6, null], ['Own', 67.0, 69.2, 57.9, 58.5, 66.0, 63.7, 22.1]]],
    ['InternVL3.5-4B', [['Zero-shot', 37.0, 35.4, 17.9, 15.7, 37.1, 28.6, null], ['Own', 59.7, 60.7, 57.1, 58.4, 55.8, 58.3, 29.7], ['Transfer', 57.8, 58.6, 47.1, 46.8, 61.3, 54.3, 25.7]]],
    ['Qwen3.5-4B', [['Zero-shot', 66.7, 69.2, 44.4, 44.4, 65.2, 58.0, null], ['Own', 67.0, 69.4, 61.2, 62.2, 68.6, 65.7, 7.7], ['Transfer', 66.1, 68.8, 53.6, 53.3, 79.7, 64.3, 6.3]]],
    ['VideoChat3-4B', [['Zero-shot', 56.9, 58.6, 38.9, 38.3, 46.8, 47.9, null], ['Own', 63.7, 65.5, 57.0, 57.3, 63.2, 61.3, 13.4], ['Transfer', 61.4, 62.8, 54.5, 54.5, 64.1, 59.4, 11.5]]]];
  const t2rows = []; const t2h = ['Target', 'Data'].concat(V5, ['Avg.', 'Δ']); t2h.left = 2;
  T2.forEach(([tg, rs]) => rs.forEach((r, i) => {
    const c = (i ? [] : [tg]).concat([r[0]], r.slice(1, 7).map(f1), [r[7] == null ? '–' : '↑' + f1(r[7])]);
    const k = {}; if (!i) k[0] = 'grp'; k[c.length - 1] = r[7] == null ? '' : 'up';
    t2rows.push({ c, k, span: i ? null : { 0: rs.length }, cls: r[0] === 'Transfer' ? 'vf' : '' });
  }));
  mini('#tT2', t2h, t2rows);
  const s3h = ['Annotation\nGenerator', 'Policy'].concat(V5, ['Avg.']); s3h.left = 2;
  mini('#tS3', s3h, [
    { c: ['–', 'Zero-shot'].concat([55.7, 56.4, 20.7, 18.0, 57.1, 41.6].map(f1)), k: {} },
    { c: ['GPT-6 Luna', 'Initial'].concat([65.0, 67.7, 54.3, 54.9, 48.0, 58.0].map(f1)), k: { 0: 'grp' }, span: { 0: 2 } },
    { c: ['Evolved'].concat([67.0, 69.2, 57.9, 58.5, 66.0, 63.7].map(f1)), cls: 'vf' },
    { c: ['Qwen3.5-2B', 'Initial'].concat([65.0, 66.7, 41.8, 40.4, 56.9, 54.1].map(f1)), k: { 0: 'grp' }, span: { 0: 2 } },
    { c: ['Evolved'].concat([67.3, 69.3, 52.6, 52.4, 56.4, 59.6].map(f1)), cls: 'vf' }]);

  /* ================= wiring ================= */
  function renderCharts() { chDumb(); chCorr(); chSteps(); chCost(); chScale(); chClus(); }
  $$('#bbSeg button').forEach(b => b.addEventListener('click', () => { bb = b.dataset.bb; $$('#bbSeg button').forEach(x => x.classList.toggle('on', x === b)); renderTable(); chDumb(); }));
  renderTable(); renderCharts();
  let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { renderCharts(); measureTour(); }, 180); });
  document.fonts && document.fonts.ready.then(() => { hero.frame(); tour.frame(); });

  const lb = $('#lightbox');
  $$('[data-zoom]').forEach(e => e.addEventListener('click', () => { $('img', lb).src = e.dataset.zoom; lb.classList.add('on'); }));
  lb.addEventListener('click', () => lb.classList.remove('on'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('on'); });
  $('#copyBib').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#bibText').textContent); $('#copyBib').textContent = 'Copied'; setTimeout(() => $('#copyBib').textContent = 'Copy', 1500); } catch (e) { } });
})();
