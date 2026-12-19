'use strict';
/* =========================================================================
   Une lettre, 5 catégories : le téléphone (ou la télé) affiche une lettre et
   5 catégories ; chacun écrit ses réponses sur une feuille avant la fin du
   chrono. Puis on compte ensemble : réponse que personne d'autre n'a = 2 points,
   même réponse qu'un autre = 1 point, rien ou refusé = 0.
   ========================================================================= */
const LETTRES = 'ABCDEFGHIJLMNOPRSTUV';
const CATEGORIES = [
  { c: 'Un prénom' }, { c: 'Un pays' }, { c: 'Une ville' }, { c: 'Un animal' }, { c: 'Un fruit ou un légume' },
  { c: 'Un métier' }, { c: 'Un objet de la maison' }, { c: 'Un sport' }, { c: 'Un vêtement' }, { c: 'Une couleur' },
  { c: 'Un moyen de transport' }, { c: 'Quelque chose qui se mange' }, { c: 'Un personnage de dessin animé' },
  { c: 'Un instrument de musique' }, { c: 'Une partie du corps' }, { c: 'Un chanteur ou une chanteuse' },
  { c: 'Un titre de film' }, { c: 'Une boisson' }, { c: 'Une fleur ou une plante' }, { c: 'Quelque chose de rond' },
  { c: 'Un outil' }, { c: 'Un jouet' }, { c: 'Quelque chose qu\'on trouve à la plage' }, { c: 'Un héros ou une héroïne' },
  { c: 'Une personne célèbre' }, { c: 'Quelque chose qu\'on trouve à l\'école' }, { c: 'Un mot de plus de 8 lettres' },
  { c: 'Un cadeau de Noël', n: true }, { c: 'Un plat ou un dessert de fête', n: true }, { c: 'Quelque chose qu\'on accroche au sapin', n: true },
  { c: 'Quelque chose de froid', n: true }, { c: 'Quelque chose qu\'on trouve à la montagne', n: true }, { c: 'Quelque chose de brillant', n: true },
  { c: 'Un personnage de conte', n: true }, { c: 'Quelque chose de rouge', n: true }, { c: 'Quelque chose de blanc', n: true },
  { c: 'Un vêtement chaud', n: true }, { c: 'Quelque chose qu\'on fait en vacances', n: true }, { c: 'Un mot de la fête', n: true },
  { c: 'Quelque chose qu\'on emballe', n: true }, { c: 'Quelque chose qui se boit chaud', n: true },
];
const VALEURS = [0, 2, 1]; // cycle d'une case : 0 → 2 (réponse unique) → 1 (même réponse qu'un autre) → 0
const total = (m, id) => (m.pts[id] || []).reduce((a, b) => a + b, 0);

function tirerCategories() {
  const L = melanger(filtrerTheme(CATEGORIES, partie.theme === 'noel' ? 'tout' : partie.theme));
  // « que Noël » : au moins 3 catégories de Noël, complétées par des catégories générales
  const choix = partie.theme === 'noel' ? [...L.filter((x) => x.n).slice(0, 3), ...L.filter((x) => !x.n).slice(0, 2)] : L.slice(0, 5);
  return melanger(choix).map((x) => x.c);
}
function finEcriture(m) {
  m.phase = 'points';
  m.termine = true;
  m.fin = null;
  sauver();
  try { navigator.vibrate?.([300, 100, 300]); } catch { /* pas de vibreur */ }
}

demarrer({
  cle: 'unelettre', ico: '🔤', titre: 'Une lettre, 5 catégories',
  intro: 'Une lettre et 5 catégories s\'affichent : chacun écrit <b>sur une feuille</b> un mot qui commence par cette lettre pour chaque catégorie, avant la fin du chrono. Une réponse que personne d\'autre n\'a trouvée vaut 2 points !',
  minJoueurs: 2,
  configDefaut: { tours: 5, duree: 90, theme: 'tout' },
  configHtml: () => selectCfg('tours', '🔁 Nombre de tours', [3, 5, 8, 10].map((n) => [n, n]))
    + selectCfg('duree', '⏱ Temps pour écrire', [[60, '1 min'], [90, '1 min 30'], [120, '2 min'], [180, '3 min']])
    + selectCfg('theme', '🎄 Catégories', OPTIONS_THEME),
  creer: (c) => ({ duree: c.duree, theme: c.theme }),
  nouvelleManche: () => ({ lettre: piocher(LETTRES.split(''), (x) => 'L' + x), cats: tirerCategories(), phase: 'pret', pts: {}, fin: null, pause: null, termine: false }),
  jeuHtml(m) {
    if (m.phase === 'pret') {
      return `<div class="vide"><div class="gros-ico">📝</div><h2>Papier, crayon… prêts ?</h2><p>Chacun prend une feuille. Au « Go », la lettre et les 5 catégories s'affichent et le chrono démarre (${partie.duree} s).</p>
        <div class="boutons centre"><button class="btn principal gros" data-a="go">▶ Go !</button></div></div>`;
    }
    let s = `<div class="lettre-geante">${m.lettre}</div><ol class="cats-l">${m.cats.map((c, i) => `<li><b>${i + 1}</b>${h(c)}</li>`).join('')}</ol>`;
    if (m.phase === 'jeu') {
      return chronoHtml() + s + `<div class="boutons centre">${boutonPause(m)}<button class="btn rouge" data-a="stop">✋ Stop ! (quelqu'un a tout rempli)</button></div>`;
    }
    // comptage des points : une ligne par joueur, une case par catégorie
    s += `<p class="muted">Lisez vos réponses catégorie par catégorie, puis touchez les cases : <b>2</b> = réponse que personne d'autre n'a · <b>1</b> = même réponse qu'un autre · vide = rien ou refusé.</p>
      <div class="defile"><table class="grille-pts"><thead><tr><th></th>${m.cats.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>Total</th></tr></thead><tbody>`
      + partie.joueurs.map((j) => `<tr><td class="nom">${h(j.nom)}</td>${m.cats.map((_, i) => { const v = (m.pts[j.id] || [])[i] || 0; return `<td><button class="cel-pt p${v}" data-a="case" data-id="${j.id}" data-i="${i}">${v || '·'}</button></td>`; }).join('')}<td class="tot">${total(m, j.id)}</td></tr>`).join('')
      + '</tbody></table></div>';
    return s;
  },
  tick(m) { if (m.phase === 'jeu' && !m.pause && resteMs(m) <= 0) finEcriture(m); },
  points(m) { const P = {}; for (const j of partie.joueurs) P[j.id] = total(m, j.id); return P; },
  reglesHtml: `<ol class="regles">
    <li>Chacun a une feuille et un crayon.</li>
    <li>Au « Go », une lettre et 5 catégories s'affichent (par exemple <b>M</b> : un animal, un pays…). Chacun écrit en secret <b>un mot qui commence par cette lettre</b> pour chaque catégorie.</li>
    <li>Quand le chrono est fini (ou que quelqu'un a tout rempli et crie « Stop ! »), on arrête d'écrire.</li>
    <li>On lit les réponses catégorie par catégorie : <b>2 points</b> pour une réponse que personne d'autre n'a, <b>1 point</b> si quelqu'un a la même, <b>0</b> si rien ou si la famille refuse la réponse.</li>
    <li>On touche les cases sur le téléphone pour compter. Le plus de points à la fin gagne.</li>
  </ol>`,
  actions: {
    go: () => { const m = partie.manche; if (!m || m.phase !== 'pret') return; m.phase = 'jeu'; lancerChrono(m, partie.duree); sauver(); },
    stop: () => { const m = partie.manche; if (m && m.phase === 'jeu') finEcriture(m); },
    case: (b) => {
      const m = partie.manche;
      if (!m || m.phase !== 'points') return;
      const L = m.pts[b.dataset.id] = m.pts[b.dataset.id] || [0, 0, 0, 0, 0];
      const i = Number(b.dataset.i), k = VALEURS.indexOf(L[i] || 0);
      L[i] = VALEURS[(k + 1) % VALEURS.length];
      sauver();
    },
  },
});
