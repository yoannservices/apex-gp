// Menus en DOM, « Point de Corde » (ancien nom : Apex GP). Poste d'ingénieur sobre : accueil et pause = tracé du circuit au trait fin
// (secteurs), une courbe de télémétrie, les modes et les actions, sans défilement ; réglages, championnat, configuration et records =
// pages à pied fixe. Même API qu'avant (init, hide, main, setup, settings, records, champ, pause, results, summary).
(function () {
  const A = (globalThis.AGP = globalThis.AGP || {});
  const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const KINDS = { race: 'Course', tt: 'Contre-la-montre', champ: 'Championnat', practice: 'Essais libres' };
  // quality.js : URL absolue depuis la page (import() d'un script classique se résout par rapport au fichier, pas à la page)
  const QUALITY_URL = () => new URL('../../assets/quality.js', document.baseURI).href;

  // Tracé du circuit (A.expandOps) : trait fin, trois secteurs. labels : repères S1 S2 S3 et point de départ.
  function trackSvg(def, cls, labels) {
    let pts = []; try { pts = A.expandOps(def).pts; } catch (e) { pts = []; }
    const S = 200, box = `<svg class="${cls}" viewBox="0 0 ${S} ${S}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`;
    if (pts.length < 3) return box + '</svg>';
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    pts.forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
    const M = labels ? 14 : 10, k = (S - 2 * M) / Math.max(x1 - x0, z1 - z0, 1), ox = (S - (x1 - x0) * k) / 2, oz = (S - (z1 - z0) * k) / 2;
    const P = p => [(p[0] - x0) * k + ox, (p[1] - z0) * k + oz];
    const n = pts.length, cut = [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n];
    let out = box;
    for (let s = 0; s < 3; s++) {
      const seg = []; for (let i = cut[s]; i <= cut[s + 1] && i < n; i++) seg.push(P(pts[i]));
      if (seg.length < 2) continue;
      out += `<path class="sec-${s + 1}" vector-effect="non-scaling-stroke" d="${seg.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ')}"/>`;
      if (labels) { const q = seg[Math.floor(seg.length / 2)]; out += `<text class="tk-lbl" x="${(q[0] + 4).toFixed(1)}" y="${(q[1] - 4).toFixed(1)}">S${s + 1}</text>`; }
    }
    const s0 = P(pts[0]);
    out += `<circle class="tk-start" cx="${s0[0].toFixed(1)}" cy="${s0[1].toFixed(1)}" r="${labels ? 3.5 : 2.5}" vector-effect="non-scaling-stroke"/>`;
    return out + '</svg>';
  }

  // Courbe de télémétrie d'exemple (illustrative, pas une donnée réelle)
  function telemetryCurve(parent) {
    const wrap = el('div', 'curve', parent), c = el('canvas', '', wrap); c.width = 640; c.height = 240;
    const g = c.getContext('2d'), W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(236,231,220,.09)'; g.lineWidth = 1;
    for (let y = 40; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let x = 0; x < W; x += 160) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    g.beginPath();
    for (let x = 0; x <= W; x += 2) {
      const u = x / W, v = 0.58 + 0.28 * Math.cos(u * Math.PI * 6) + (u > 0.12 && u < 0.2 ? -0.22 : 0) + (u > 0.6 && u < 0.66 ? -0.18 : 0);
      const y = H - 16 - Math.max(0.05, Math.min(1, v)) * (H - 36);
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = '#ece7dc'; g.lineWidth = 2; g.stroke();
    el('div', 'cap', wrap, 'Vitesse · exemple illustratif, pas une donnée de session');
    return wrap;
  }

  A.Menus = {
    init(container, app) {
      this.app = app; this.root = el('div', 'menu', container); this.root.style.display = 'none';
      return this;
    },
    hide() { this.root.style.display = 'none'; this.root.innerHTML = ''; this.open = false; document.body.classList.remove('home'); },

    // kind : 'home' ou 'pause' (sans défilement, mise en page à deux colonnes), 'sheet' (page des records), absent (page à pied fixe)
    _screen(title, sub, kind) {
      document.body.classList.remove('home');
      this.root.innerHTML = ''; this.root.style.display = 'flex'; this.open = true;
      const p = el('div', 'panel' + (kind ? ' ' + kind : ''), this.root);
      const head = el('header', 'head', p); el('h1', '', head, title); if (sub) el('div', 'sub', head, sub);
      const body = el('div', kind === 'home' || kind === 'pause' ? 'home-main' : 'scroll', p);
      this._foot = kind === 'pause' ? null : el('div', 'actions foot', p);
      return body;
    },
    // cls : 'play' (action principale, une par écran), 'alt' (secondaire) ou rien (secondaire)
    _btn(p, text, fn, cls) { const b = el('button', cls || '', p, text); b.onclick = () => { this.app.unlock(); fn(); }; return b; },

    // ---------- champs de formulaire ----------
    _row(p, label) { const r = el('label', 'row', p); el('span', '', r, label); return r; },
    _sel(p, label, opts, obj, key, num) {
      const s = el('select', '', this._row(p, label));
      opts.forEach(o => { const e = el('option', '', s, o[1]); e.value = o[0]; });
      s.value = obj[key]; s.onchange = () => { obj[key] = num ? +s.value : s.value; this.app.saveSet(); };
      return s;
    },
    _rng(p, label, min, max, step, obj, key, fmt) {
      const r = this._row(p, label), i = el('input', '', r), v = el('em', '', r);
      i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = obj[key]; v.textContent = fmt ? fmt(obj[key]) : obj[key];
      i.oninput = () => { obj[key] = +i.value; v.textContent = fmt ? fmt(obj[key]) : obj[key]; this.app.saveSet(); };
    },
    _chk(p, label, obj, key) { const i = el('input', '', this._row(p, label)); i.type = 'checkbox'; i.checked = !!obj[key]; i.onchange = () => { obj[key] = i.checked; this.app.saveSet(); }; },
    _txt(p, label, obj, key, max, num) {
      const i = el('input', '', this._row(p, label)); i.type = num ? 'number' : 'text'; i.value = obj[key]; i.maxLength = max || 16;
      if (num) { i.min = 0; i.max = 99; }
      i.onchange = () => { obj[key] = num ? Math.max(0, Math.min(99, Math.round(+i.value) || 0)) : (i.value.trim() || 'Toi'); this.app.saveSet(); };
    },
    // boutons segmentés : opts = [[valeur, libellé]], cur = valeur active, fn(valeur) au choix
    _seg(p, label, opts, cur, fn) {
      const r = el('div', 'row', p); el('span', '', r, label);
      const g = el('div', 'seg-row', r);
      opts.forEach(([v, n]) => { const b = el('button', 'seg' + (String(cur) === String(v) ? ' on' : ''), g, n); b.type = 'button'; b.onclick = () => fn(v); });
    },
    // choix du circuit : tuiles avec tracé fin
    _tiles(p, obj, key) {
      const g = el('div', 'tiles', p);
      const paint = () => [...g.children].forEach(t => t.classList.toggle('on', t.dataset.id === obj[key]));
      A.TRACK_DEFS.forEach(d => {
        const t = el('button', 'tile', g); t.type = 'button'; t.dataset.id = d.id;
        t.innerHTML = trackSvg(d, 'thumb', false) + `<span>${esc(d.name)}<small>${esc(d.country)}</small></span>`;
        t.onclick = () => { obj[key] = d.id; this.app.saveSet(); paint(); };
      });
      paint();
    },

    _audio(p, s) {
      el('h2', '', p, 'Audio & radio');
      const pc = v => Math.round(v * 100) + ' %';
      this._rng(p, 'Volume général', 0, 1, 0.05, s.audio, 'master', pc);
      this._rng(p, 'Moteur', 0, 1, 0.05, s.audio, 'engine', pc);
      this._rng(p, 'Radio', 0, 1, 0.05, s.audio, 'radio', pc);
      this._chk(p, 'Radio activée', s.audio, 'radioOn');
      this._sel(p, 'Fréquence radio', [['minimal', 'Minimale (urgences)'], ['normal', 'Normale'], ['chatty', 'Bavarde']], s.audio, 'freq');
      const voices = A.Radio.voices();
      this._sel(p, 'Voix', [['', voices.length ? 'Auto (français)' : 'Aucune voix FR — sous-titres']].concat(voices.map(v => [v.name, v.name])), s.audio, 'voice');
    },
    _assists(p, s) {
      el('h2', '', p, 'Aides');
      this._chk(p, 'Trajectoire idéale', s.assists, 'line'); this._chk(p, 'ABS', s.assists, 'abs'); this._chk(p, 'Antipatinage', s.assists, 'tc');
      this._chk(p, 'Boîte automatique', s.assists, 'auto'); this._chk(p, 'Limiteur dans les stands', s.assists, 'limiter');
    },
    _gfx(p, s) {
      el('h2', '', p, 'Affichage');
      this._chk(p, 'Rétroviseurs', s, 'mirrors');
    },
    // Qualité graphique : écrit dans Q de assets/quality.js, puis save() et l'événement gamesettings (lu par perf.js)
    _quality(p) {
      const box = el('div', 'col wide', p); el('h2', '', box, 'Qualité graphique');
      const guide = document.documentElement.dataset.guide === '1';
      import(QUALITY_URL()).then(m => {
        const Q = m.Q;
        const set = (k, v) => { Q[k] = v; m.save(); dispatchEvent(new CustomEvent('gamesettings', { detail: { ...Q } })); draw(); };
        const draw = () => {
          box.querySelectorAll('.row').forEach(r => r.remove());
          this._seg(box, 'Niveau', [['auto', 'Auto'], ['haut', 'Haut'], ['moyen', 'Moyen'], ['bas', 'Bas']], Q.mode, v => set('mode', v));
          this._seg(box, 'Ombres', [[1, 'Oui'], [0, 'Non']], +Q.shadows, v => set('shadows', !!v));
          this._seg(box, "Distance d'affichage", [['court', 'Courte'], ['normal', 'Normale'], ['long', 'Longue']], Q.dist, v => set('dist', v));
          this._seg(box, 'Petits détails lointains', [[1, 'Oui'], [0, 'Non']], +Q.small, v => set('small', !!v));
          this._seg(box, 'Images par seconde', [[0, '60'], [1, '30']], +Q.fps30, v => set('fps30', !!v));
          if (guide) this._seg(box, 'Guidage (tracé au sol)', [['sol', 'Activé'], ['none', 'Rien']], Q.guide === 'none' ? 'none' : 'sol', v => set('guide', v));
        };
        draw();
      }).catch(() => el('div', 'line', box, 'Réglages graphiques indisponibles.'));
    },

    // ---------- écrans ----------
    _track() { return A.TRACK_DEFS.find(d => d.id === this.app.set.track) || A.TRACK_DEFS[0]; },

    main() {
      const body = this._screen('Point de Corde', "Poste d'ingénieur · choisis la session", 'home');
      this.root.firstChild.classList.add('home'); document.body.classList.add('home');
      const ch = A.Champ.state(), done = ch && A.Champ.finished(), def = this._track();
      const fig = el('figure', 'circuit', body);
      fig.innerHTML = trackSvg(def, 'tk-svg', true) + `<figcaption><b>${esc(def.name)}</b><span>${esc(def.country)} · S1 S2 S3 en trait fin</span></figcaption>`;
      const side = el('aside', 'side', body);
      el('h2', '', side, 'Mode de session');
      const modes = [
        ['race', 'Course', 'Grille, tours, IA'],
        ['tt', 'Contre-la-montre', 'Seul sur la piste, fantôme'],
        ['champ', 'Championnat', ch && !done ? `Manche ${ch.round + 1}/${A.TRACK_DEFS.length}` : 'Saison complète'],
        ['practice', 'Essais libres', 'Sans adversaires'],
      ];
      this._mode = this._mode || 'race';
      const bank = el('div', 'bank', side);
      modes.forEach(([k, n, d]) => {
        const l = el('label', 'switch', bank); const i = el('input', '', l); i.type = 'radio'; i.name = 'mode'; i.value = k; i.checked = this._mode === k;
        i.onchange = () => { this._mode = k; };
        const t = el('span', '', l, n); el('small', '', t, d);
      });
      el('h2', '', side, 'Télémétrie');
      telemetryCurve(side);
      const foot = this._foot;
      this._btn(foot, 'Réglages & audio', () => this.settings(), 'alt');
      this._btn(foot, 'Records', () => this.records(), 'alt');
      this._btn(foot, 'Jouer', () => (this._mode === 'champ' ? this.champ() : this.setup(this._mode)), 'play');
    },

    setup(kind) {
      const s = this.app.set, p = this._screen(KINDS[kind], kind === 'champ' ? (A.Champ.track() || {}).name : 'Configuration');
      const g = el('div', 'cols', p), a = el('div', 'col', g), b = el('div', 'col', g);
      el('h2', '', a, 'Session');
      if (kind !== 'champ') { el('h2', '', a, 'Circuit'); this._tiles(a, s, 'track'); }
      if (kind === 'race' || kind === 'champ') {
        this._sel(a, 'Tours', [[3, '3'], [5, '5'], [8, '8'], [12, '12'], [20, '20']], s, 'laps', true);
        this._sel(a, 'Difficulté des bots', A.DIFFS.map((d, i) => [i, d.name]), s, 'diff', true);
        this._chk(a, 'Difficulté adaptative', s, 'adaptive');
        this._sel(a, 'Départ', [['grid', 'Arrêté sur la grille'], ['rolling', 'Lancé']], s, 'start');
        if (kind === 'race') this._chk(a, 'Qualifications (2 tours)', s, 'qualif');
      }
      this._sel(a, 'Météo', [['sun', 'Soleil'], ['cloud', 'Nuageux'], ['rain', 'Pluie'], ['dynamic', 'Dynamique']], s, 'weather');
      this._chk(a, 'Nuit', s, 'night');
      el('h2', '', b, 'Pilote & voiture');
      this._txt(b, 'Nom', s, 'name', 14); this._txt(b, 'Numéro', s, 'number', 2, true);
      this._sel(b, 'Écurie', A.TEAMS.map((t, i) => [i, t.name]), s, 'team', true);
      this._sel(b, 'Pneus de départ', Object.values(A.COMPOUNDS).map(c => [c.id, c.name]), s, 'tire');
      this._rng(b, 'Aileron', 0, 1, 0.05, s.setup, 'wing', v => (v < 0.35 ? 'Vitesse de pointe' : v > 0.65 ? 'Appui max' : 'Équilibré'));
      this._rng(b, 'Répartition freins (av.)', 0.5, 0.66, 0.005, s.setup, 'bias', v => Math.round(v * 100) + ' %');
      this._rng(b, 'Pression AV (psi)', 18, 25, 0.5, s.setup, 'pF'); this._rng(b, 'Pression AR (psi)', 18, 25, 0.5, s.setup, 'pR');
      this._btn(this._foot, 'Démarrer', () => this.app.start(kind), 'play'); this._btn(this._foot, 'Retour', () => this.main(), 'alt');
    },

    settings(back) {
      const s = this.app.set, p = this._screen('Réglages & audio', 'Audio, aides, affichage, qualité');
      const g = el('div', 'cols', p), a = el('div', 'col', g), b = el('div', 'col', g);
      this._audio(a, s); this._assists(b, s); this._gfx(b, s);
      this._quality(p);
      this._btn(this._foot, 'Retour', back || (() => this.main()), 'alt');
    },

    records() {
      const p = this._screen('Records', 'Meilleur tour et secteurs par circuit', 'sheet'), r = A.Save.records();
      const col = el('div', 'col wide', p), t = el('table', 'sheet-t', col);
      el('tr', '', t).innerHTML = '<th>Circuit</th><th>Meilleur tour</th><th>S1</th><th>S2</th><th>S3</th><th>Pneus</th>';
      A.TRACK_DEFS.forEach(d => {
        const x = r[d.id], tr = el('tr', '', t);
        tr.innerHTML = `<td>${esc(d.name)}</td><td>${x ? A.fmt(x.best) : '—'}</td>` + [0, 1, 2].map(i => `<td class="sec ${x && x.sectors ? 'pur' : ''}">${x && x.sectors ? x.sectors[i].toFixed(2) : '—'}</td>`).join('') + `<td>${x ? A.COMPOUNDS[x.compound].name : '—'}</td>`;
      });
      if (!Object.keys(r).length) el('div', 'line', col, 'Aucun record enregistré pour l’instant.');
      this._btn(this._foot, 'Retour', () => this.main(), 'alt');
    },

    champ() {
      const st = A.Champ.state();
      if (!st) { A.Champ.start(this.app.set); return this.setup('champ'); }
      const done = A.Champ.finished(), p = this._screen('Championnat', done ? 'Saison terminée' : 'Prochaine manche : ' + A.Champ.track().name);
      this.champTable(p);
      if (!done) this._btn(this._foot, 'Réglages de la manche', () => this.setup('champ'), 'play');
      this._btn(this._foot, 'Nouveau championnat', () => { A.Champ.reset(); this.champ(); }, 'alt'); this._btn(this._foot, 'Retour', () => this.main(), 'alt');
    },

    champTable(p) {
      const g = el('div', 'cols', p), a = el('div', 'col', g), b = el('div', 'col', g);
      el('h2', '', a, 'Pilotes'); const t = el('table', '', a);
      A.Champ.drivers().slice(0, 12).forEach((d, i) => { el('tr', d.name === this.app.set.name ? 'me' : '', t).innerHTML = `<td>${i + 1}</td><td><i class="dot" style="background:${hex(A.TEAMS[d.team].color)}"></i>${esc(d.name)}</td><td>${d.pts}</td>`; });
      el('h2', '', b, 'Écuries'); const u = el('table', '', b);
      A.Champ.teams().forEach((d, i) => { el('tr', '', u).innerHTML = `<td>${i + 1}</td><td><i class="dot" style="background:${hex(A.TEAMS[d.team].color)}"></i>${A.TEAMS[d.team].name}</td><td>${d.pts}</td>`; });
    },

    // pause : tracé du circuit et, à droite, les quatre actions (sans panneaux)
    pause() {
      const body = this._screen('Pause', 'Point de Corde · session en cours', 'pause');
      const def = this._track();
      const fig = el('figure', 'circuit', body);
      fig.innerHTML = trackSvg(def, 'tk-svg', true) + `<figcaption><b>${esc(def.name)}</b><span>${esc(def.country)}</span></figcaption>`;
      const side = el('aside', 'side actions-col', body);
      this._foot = side;
      this._btn(side, 'Retour en piste', () => this.app.resume(), 'play');
      this._btn(side, 'Recommencer', () => this.app.restart(), 'alt');
      this._btn(side, 'Réglages & aides', () => this.settings(() => this.pause()), 'alt');
      this._btn(side, 'Quitter vers le menu', () => this.app.quit(), 'alt');
    },

    results(race, kind, info) {
      const p = this._screen(info.title, info.sub), col = el('div', 'col', p), t = el('table', 'res', col);
      el('tr', '', t).innerHTML = '<th>#</th><th>Pilote</th><th>Écurie</th><th>Tours</th><th>Temps</th><th>Meilleur</th><th>Pén.</th><th>Pts</th>';
      race.results.forEach(r => {
        const c = r.car, best = race.fastest && race.fastest.car === c;
        el('tr', c.isPlayer ? 'me' : '', t).innerHTML = `<td>${r.dnf ? (c.dsq ? 'DSQ' : 'DNF') : r.pos}</td><td>${esc(c.name)}</td><td><i class="dot" style="background:${hex(c.team.color)}"></i>${c.team.name}</td><td>${r.laps}</td><td>${r.time ? (r.pos === 1 ? A.fmt(r.time) : A.fmtGap(r.gap)) : '—'}</td><td class="${best ? 'pur' : ''}">${r.best ? A.fmt(r.best) : '—'}</td><td title="${esc((c.penLog || []).map(x => '+' + x.secs + ' s ' + (A.PEN_WHY[x.why] || x.why) + ' (tour ' + x.lap + ')').join(' | '))}">${r.pen ? '+' + r.pen + ' s' : ''}</td><td>${r.points || ''}</td>`;
      });
      if (info.champ) this.champTable(p);
      (info.buttons || []).forEach((b, i) => this._btn(this._foot, b[0], b[1], b[2] || (i === 0 ? 'play' : '')));
    },

    // écran simple (fin de qualifs, fin d'essais)
    summary(title, sub, lines, buttons) {
      const p = this._screen(title, sub);
      lines.forEach(l => el('div', 'line', p, l));
      buttons.forEach((b, i) => this._btn(this._foot, b[0], b[1], b[2] || (i === 0 ? 'play' : '')));
    },
  };
})();
