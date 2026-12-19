'use strict';
/* =========================================================================
   Sans le dire : par équipes. Un joueur fait deviner un maximum de mots à son
   équipe avant la fin du chrono, sans prononcer les mots interdits (ou en mimant).
   ✓ trouvé = +1, ⏭ passé = 0, 🚫 mot interdit prononcé = −1.
   ========================================================================= */
const ETATS = { ok: '✅', passe: '⏭', interdit: '🚫', temps: '⏰' };
const CYCLE = { ok: 'passe', passe: 'interdit', interdit: 'ok', temps: 'ok' };
const enCours = (m) => m.mots.find((x) => !x.r);
function nouveauMot(m) {
  const w = piocher(filtrerTheme(MOTS, partie.theme), (x) => x.m);
  const mime = partie.variante === 'mimer' || (partie.variante === 'hasard' && Math.random() < 0.4);
  m.mots.push({ m: w.m, i: w.i, mime, r: null });
}
function marquer(r) {
  const m = partie.manche, w = m && m.phase === 'jeu' ? enCours(m) : null;
  if (!w) return;
  w.r = r;
  nouveauMot(m);
  sauver();
}
function finDuTour(m) {
  const w = enCours(m);
  if (w) w.r = 'temps';
  m.phase = 'fin';
  m.termine = true;
  sauver();
  try { navigator.vibrate?.([300, 100, 300]); } catch { /* pas de vibreur */ }
}
const bilan = (m) => m.mots.filter((x) => x.r === 'ok').length - m.mots.filter((x) => x.r === 'interdit').length;

demarrer({
  cle: 'sansledire', ico: '🤫', titre: 'Sans le dire', equipes: true,
  intro: 'Par équipes : faites deviner un maximum de mots à votre équipe avant la fin du chrono… <b>sans prononcer les mots interdits</b> ! Variante pour les enfants : on mime.',
  configDefaut: { nbEquipes: 2, nomsEquipes: [], tours: 3, duree: 60, variante: 'parler', theme: 'tout' },
  configHtml: (c) => selectCfg('nbEquipes', '👥 Nombre d\'équipes', [2, 3, 4].map((n) => [n, n]))
    + `<div class="equipes-cfg">${Array.from({ length: c.nbEquipes }, (_, i) => `<label class="eq-cfg"><i class="dot" style="background:${COULEURS[i]}"></i><input class="champ" data-nomeq="${i}" value="${h(c.nomsEquipes[i] || '')}" placeholder="Équipe ${i + 1}" maxlength="20"></label>`).join('')}</div>`
    + selectCfg('tours', '🔁 Tours par équipe', [2, 3, 4, 5].map((n) => [n, n]))
    + selectCfg('duree', '⏱ Temps par tour', [[45, '45 s'], [60, '1 min'], [90, '1 min 30']])
    + selectCfg('variante', '🗣 Façon de faire deviner', [['parler', 'parler (avec les mots interdits)'], ['mimer', 'mimer (sans parler)'], ['hasard', 'au hasard : parler ou mimer']])
    + selectCfg('theme', '🎄 Mots', OPTIONS_THEME),
  creer: (c) => ({ tours: c.tours * c.nbEquipes, duree: c.duree, variante: c.variante, theme: c.theme }),
  nouvelleManche: () => ({ equipe: partie.joueurs[(partie.tour - 1) % partie.joueurs.length].id, phase: 'pret', mots: [], fin: null, pause: null, termine: false }),
  enteteHtml: (m) => { const e = joueur(m.equipe); return e ? `<span class="pastille" style="--c:${e.coul}">${h(e.nom)}</span>` : ''; },
  jeuHtml(m) {
    const e = joueur(m.equipe);
    if (m.phase === 'pret') {
      return `<div class="vide"><div class="gros-ico">🤫</div><h2>À vous, ${h(e?.nom)} !</h2>
        <p>Choisissez qui fait deviner : <b>lui seul</b> regarde le téléphone. Les autres de l'équipe devinent, les autres équipes surveillent les mots interdits.</p>
        ${MODE_TELE ? '<p class="alerte-tele">📺 Mode télé : coupe la recopie d\'écran avant de toucher « Go », sinon tout le monde verra le mot !</p>' : ''}
        <div class="boutons centre"><button class="btn principal gros" data-a="go">▶ Go ! (${partie.duree} s)</button></div></div>`;
    }
    if (m.phase === 'jeu') {
      const w = enCours(m), nb = m.mots.filter((x) => x.r === 'ok').length;
      return `${chronoHtml()}<div class="mot-carte"><div class="mot">${h(w.m)}</div>
        ${w.mime ? '<div class="mime">🎭 À mimer, sans parler !</div>' : `<div class="interdits">${w.i.map((x) => `<span>${h(x)}</span>`).join('')}</div>`}</div>
        <div class="gros-btns"><button class="btn vert plein" data-a="ok">✓ Trouvé !</button><button class="btn" data-a="passe">⏭ Passer</button><button class="btn rouge" data-a="interdit">🚫 Mot interdit</button></div>
        <p class="centre">✅ ${pluriel(nb, 'mot trouvé')}</p><div class="boutons centre">${boutonPause(m)}</div>`;
    }
    return `<div class="score-tour">${h(e?.nom)} : ${bilan(m) > 0 ? '+' : ''}${pluriel(bilan(m), 'point')}</div>
      <ul class="liste-mots">${m.mots.map((x, i) => `<li><button data-a="corriger" data-i="${i}"><span class="etat-mot">${ETATS[x.r]}</span><b>${h(x.m)}</b><span class="muted">${x.r === 'ok' ? '+1' : x.r === 'interdit' ? '−1' : '0'}</span></button></li>`).join('')}</ul>
      <p class="muted centre">Une erreur ? Touche un mot pour changer : ✅ trouvé → ⏭ passé → 🚫 interdit.</p>`;
  },
  tick(m) { if (m.phase === 'jeu' && !m.pause && resteMs(m) <= 0) finDuTour(m); },
  points: (m) => ({ [m.equipe]: bilan(m) }),
  reglesHtml: `<ol class="regles">
    <li>On joue par équipes, chacune à son tour. Dans l'équipe, un joueur prend le téléphone et fait deviner : lui seul voit l'écran.</li>
    <li>Il fait deviner le mot affiché à son équipe <b>sans dire le mot ni les 3 mots interdits</b> (en rouge), ni de mots de la même famille.</li>
    <li>Mot trouvé : touche <b>✓ Trouvé</b> (+1). Trop dur : <b>⏭ Passer</b> (0). Un mot interdit a été prononcé : <b>🚫</b> (−1). Un nouveau mot arrive aussitôt.</li>
    <li>Quand le chrono est fini, c'est à l'équipe suivante (pensez à changer de joueur qui fait deviner à chaque fois).</li>
    <li>Variante « mimer » : pas de mots interdits, on fait deviner en mimant, sans parler. Idéal avec les enfants !</li>
    <li>L'équipe qui a le plus de points à la fin gagne.</li>
  </ol>${MODE_TELE ? '<p class="alerte-tele">📺 En mode télé, coupez la recopie d\'écran pendant que quelqu\'un fait deviner.</p>' : ''}`,
  actions: {
    go: () => { const m = partie.manche; if (!m || m.phase !== 'pret') return; m.phase = 'jeu'; lancerChrono(m, partie.duree); nouveauMot(m); sauver(); },
    ok: () => marquer('ok'),
    passe: () => marquer('passe'),
    interdit: () => marquer('interdit'),
    corriger: (b) => { const m = partie.manche, x = m && m.termine ? m.mots[Number(b.dataset.i)] : null; if (x) { x.r = CYCLE[x.r] || 'ok'; sauver(); } },
  },
});
