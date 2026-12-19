'use strict';
/* =========================================================================
   Socle des jeux « en famille » sur un seul téléphone (projetable sur la télé) :
   Comme tout le monde, Le Juste Chiffre, Sans le dire, Une lettre.
   Chaque jeu appelle demarrer(def) avec :
     cle, titre, intro, reglesHtml, configDefaut, configHtml(config), minJoueurs,
     equipes (true = on joue par équipes, définies dans la configuration),
     creer(config) -> champs en plus de la partie,
     nouvelleManche() -> manche (avec termine: false),
     jeuHtml(manche) -> contenu de l'écran de jeu,
     points(manche) -> { id: points } (appliqués au passage au tour suivant),
     tick(manche) (facultatif, 4 fois par seconde), actions (facultatif).
   ========================================================================= */
let DEF = null, partie = null, config = null, enConfig = true;
const actions = {};

const joueur = (id) => partie.joueurs.find((j) => j.id === id);
function maj(sel, html) { const el = $(sel); if (el && el._html !== html) { el.innerHTML = html; el._html = html; } }
function sauver() { ecrire(DEF.cle + '-partie', partie); rendre(); }
const pluriel = (n, mot) => `${n} ${mot}${Math.abs(n) > 1 ? 's' : ''}`;
const nombreFr = (n) => Number(n).toLocaleString('fr-FR');

/* ---------------- comparaison de réponses écrites ---------------- */
const MOTS_VIDES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux', 'a', 'en', 'et']);
function normaliser(s) {
  const brut = sansAccent(s).replace(/[’']/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').trim();
  const mots = brut.split(/\s+/).filter((w) => w && !MOTS_VIDES.has(w)).map((w) => (w.length > 3 && /[sx]$/.test(w) ? w.slice(0, -1) : w));
  return mots.join(' ') || brut;
}
// thème des questions : 'noel' (Noël seulement), 'general' (sans Noël) ou 'tout'
function filtrerTheme(liste, theme) {
  const L = theme === 'noel' ? liste.filter((x) => x.n) : theme === 'general' ? liste.filter((x) => !x.n) : liste;
  return L.length ? L : liste;
}
// tire un élément pas encore utilisé dans la partie (on recommence quand tout est passé)
function piocher(liste, cle) {
  partie.utilisees = partie.utilisees || [];
  let pool = liste.filter((x) => !partie.utilisees.includes(cle(x)));
  if (!pool.length) { const k = new Set(liste.map(cle)); partie.utilisees = partie.utilisees.filter((u) => !k.has(u)); pool = liste; }
  const x = pool[Math.floor(Math.random() * pool.length)];
  partie.utilisees.push(cle(x));
  return x;
}
const OPTIONS_THEME = [['tout', '🎄 Noël + questions générales'], ['noel', '🎅 Que Noël'], ['general', '🌍 Sans Noël']];
function selectCfg(nom, label, options, apres = '') {
  return `<div class="ligne"><label>${label} <select data-cfg="${nom}">${options.map(([v, t]) => `<option value="${v}" ${String(v) === String(config[nom]) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${apres ? ` <span class="muted">${apres}</span>` : ''}</div>`;
}

/* ---------------- chrono (avec pause) ---------------- */
const resteMs = (m) => Math.max(0, m.fin - (m.pause || Date.now()));
function lancerChrono(m, secondes) { m.duree = secondes; m.fin = Date.now() + secondes * 1000; m.pause = null; }
function basculerPause(m) { if (m.pause) { m.fin += Date.now() - m.pause; m.pause = null; } else m.pause = Date.now(); sauver(); }
const chronoHtml = () => '<div class="barre-temps"><i id="barre-temps"></i></div>';
const boutonPause = (m) => (m.pause ? '<button class="btn vert" data-a="pause">▶ Reprendre le chrono</button>' : '<button class="btn" data-a="pause">⏸ Pause</button>');
function majChrono(m) {
  const reste = resteMs(m), c = $('#chrono'), b = $('#barre-temps');
  if (c) c.textContent = (m.pause ? '⏸ ' : '') + Math.ceil(reste / 1000) + ' s';
  if (b) b.style.width = (100 * reste) / (m.duree * 1000) + '%';
  return reste;
}

/* ---------------- fenêtre ---------------- */
function ouvrirModale(html) {
  const m = $('#modale');
  $('.boite', m).innerHTML = `<button class="mini fermer" data-a="fermer" title="Fermer">✕</button>${html}`;
  m.hidden = false;
  return $('.boite', m);
}
const fermerModale = () => { $('#modale').hidden = true; saisie = null; };

/* ---------------- le téléphone passe de main en main ---------------- */
// opts : ids (joueurs à faire répondre, dans l'ordre), consigneHtml(j), nombre (pavé numérique),
//        enregistrer(j, valeur), fin()
let saisie = null;
function faireRepondre(opts) { saisie = { ...opts, i: 0 }; etapeSaisie(); }
function etapeSaisie() {
  const s = saisie;
  if (!s) return;
  if (s.i >= s.ids.length) { fermerModale(); s.fin?.(); return; }
  const j = joueur(s.ids[s.i]);
  if (!j) { s.i++; etapeSaisie(); return; }
  const b = ouvrirModale(`<div class="centre passe"><div class="gros-ico">📱</div><h1>Passe le téléphone à<br><span class="nom-geant">${h(j.nom)}</span></h1><p class="muted">Les autres, on ne regarde pas l'écran du téléphone !</p>
    <div class="boutons centre"><button class="btn principal gros" id="s-moi">C'est moi, ${h(j.nom)} !</button></div>
    <p><button class="btn" id="s-sauter">Passer ${h(j.nom)} pour ce tour</button></p></div>`);
  $('#s-moi', b).onclick = () => ecranSaisie(j);
  $('#s-sauter', b).onclick = () => { s.i++; etapeSaisie(); };
}
function ecranSaisie(j) {
  const s = saisie;
  const champ = s.nombre
    ? `<div class="pave-aff" id="s-aff"></div><div class="pave">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" class="btn" data-n="${n}">${n}</button>`).join('')}<button type="button" class="btn" data-n="eff">⌫</button><button type="button" class="btn" data-n="0">0</button><button type="button" class="btn principal" data-n="ok">✓</button></div>`
    : `<form id="s-form" class="ligne">${champSecret('id="s-champ" class="champ gros" maxlength="40" placeholder="Ta réponse"')}<button class="btn principal gros">Valider</button></form>`;
  const b = ouvrirModale(`<div class="centre"><p class="muted">${h(j.nom)}, réponds en secret${MODE_TELE ? ' (📺 ta réponse est masquée)' : ''} :</p>${s.consigneHtml(j)}${champ}</div>`);
  const valider = (v) => { s.enregistrer(j, v); s.i++; etapeSaisie(); };
  if (s.nombre) {
    let val = '';
    const aff = () => { $('#s-aff', b).textContent = val ? (MODE_TELE ? '●'.repeat(val.length) : nombreFr(val)) : (MODE_TELE ? '' : '…'); };
    aff();
    b.querySelectorAll('[data-n]').forEach((k) => { k.onclick = () => {
      const n = k.dataset.n;
      if (n === 'eff') val = val.slice(0, -1);
      else if (n === 'ok') { if (val) valider(Number(val)); return; }
      else if (val.length < 10) val = (val === '0' ? '' : val) + n;
      aff();
    }; });
  } else {
    const c = $('#s-champ', b);
    c.focus();
    $('#s-form', b).onsubmit = (e) => { e.preventDefault(); const v = c.value.trim().slice(0, 40); if (v) valider(v); };
  }
}
// pastilles « qui a répondu » + bouton pour faire passer le téléphone
function htmlQuiARepondu(m, rep) {
  const manquants = partie.joueurs.filter((j) => !(j.id in rep));
  return `<div class="puces">${partie.joueurs.map((j) => `<button class="puce ${j.id in rep ? 'ok' : ''}" data-a="repondre" data-id="${j.id}" title="Faire répondre ${h(j.nom)}">${j.id in rep ? '✅' : '✍️'} ${h(j.nom)}</button>`).join('')}</div>
    <div class="boutons centre">${manquants.length ? `<button class="btn principal gros" data-a="faire-passer">📱 Faire passer le téléphone${manquants.length < partie.joueurs.length ? ` (${manquants.length} restant${manquants.length > 1 ? 's' : ''})` : ''}</button>` : ''}
    ${Object.keys(rep).length >= 2 ? '<button class="btn" data-a="reveler">👁 Révéler maintenant</button>' : ''}</div>`;
}

/* ---------------- affichage ---------------- */
function classement() { return partie.joueurs.slice().sort((a, b) => b.score - a.score); }
function rendre() {
  $('#ecran-config').hidden = !enConfig;
  $('#ecran-partie').hidden = enConfig;
  $('#b-nouvelle').hidden = enConfig;
  if (enConfig) { rendreConfig(); return; }
  const L = classement();
  const v = partie.fini && L.length ? L.filter((j) => j.score === L[0].score) : [];
  maj('#victoire', v.length ? `<div class="victoire">🏆 ${v.map((j) => h(j.nom)).join(' et ')} ${v.length > 1 ? 'gagnent' : 'gagne'} avec ${pluriel(v[0].score, 'point')} !</div>` : '');
  maj('#jeu', htmlJeu());
  maj('#scores', htmlScores(L));
  $('#carte-joueurs').hidden = !!DEF.equipes;
  if (!DEF.equipes) maj('#joueurs', htmlJoueurs());
  $('#nb-joueurs').textContent = partie.joueurs.length ? `(${partie.joueurs.length})` : '';
  tick();
}
function htmlJeu() {
  if (partie.fini) {
    return `<div class="vide"><div class="gros-ico">🏁</div><h2>Partie terminée !</h2><ol class="classement-fin">${classement().map((j, i) => `<li><span class="rang">${i + 1}</span><b>${h(j.nom)}</b><span>${pluriel(j.score, 'point')}</span></li>`).join('')}</ol>
      <div class="boutons centre"><button class="btn principal gros" data-a="rejouer">🔄 Rejouer ${DEF.equipes ? 'avec les mêmes équipes' : 'avec les mêmes joueurs'}</button></div></div>`;
  }
  const m = partie.manche;
  if (!m) {
    const n = partie.joueurs.length, min = DEF.minJoueurs || 2;
    return `<div class="vide"><div class="gros-ico">${DEF.ico}</div><h2>${DEF.titre}</h2><p>${DEF.intro}</p>
      ${!DEF.equipes && n < min ? `<p class="alerte">Ajoute au moins ${min} joueurs (en bas de la page${n ? `, encore ${min - n}` : ''}).</p>` : ''}
      <div class="boutons centre"><button class="btn principal gros" data-a="suivant" ${!DEF.equipes && n < min ? 'disabled' : ''}>▶ Premier tour</button></div></div>`;
  }
  let s = `<div class="tour"><span class="pastille" style="--c:#5f3dc4">Tour ${partie.tour} / ${partie.tours}</span>${DEF.enteteHtml ? DEF.enteteHtml(m) : ''}${m.fin && !m.termine ? '<span id="chrono" class="chrono"></span>' : ''}</div>`;
  s += DEF.jeuHtml(m);
  if (m.termine) s += `<div class="boutons centre"><button class="btn principal gros" data-a="suivant">${partie.tour >= partie.tours ? '🏁 Voir les résultats' : '▶ Tour suivant'}</button></div>`;
  return s;
}
function htmlScores(L) {
  if (!L.length) return '<p class="muted">Aucun joueur pour l\'instant.</p>';
  const m = partie.manche, prev = m && m.termine && !partie.fini ? DEF.points(m) : {};
  return `<div class="scores-f">${L.map((j, i) => `<div class="ligne-j">${j.coul ? `<i class="dot" style="background:${j.coul}"></i>` : `<span class="muted">${i + 1}</span>`}<span class="jn">${h(j.nom)}</span>${prev[j.id] ? `<small class="gain">${prev[j.id] > 0 ? '+' : ''}${prev[j.id]}</small>` : ''}<b>${j.score}</b></div>`).join('')}</div>`
    + (Object.keys(prev).length ? '<p class="muted">Les points du tour (en vert) sont ajoutés au tour suivant.</p>' : '');
}
function htmlJoueurs() {
  if (!partie.joueurs.length) return '<p class="muted">Ajoute le nom de chaque joueur :</p>';
  return '<ul class="liste-joueurs">' + partie.joueurs.map((j) => `<li><span class="jn">${h(j.nom)}</span><button class="mini" data-a="retirer" data-id="${j.id}" title="Retirer">✕</button></li>`).join('') + '</ul>';
}

/* ---------------- configuration ---------------- */
function rendreConfig() {
  $('#ecran-config').innerHTML = `<div class="carte config">
    <h1>${DEF.ico} ${DEF.titre}</h1><p>${DEF.intro}</p>
    <h3>Règles</h3>${DEF.configHtml(config)}
    ${partie && partie.joueurs.length && !DEF.equipes ? '<label class="ligne"><input type="checkbox" id="garder" checked> Garder les joueurs de la partie en cours (points remis à zéro)</label>' : ''}
    <div class="boutons"><button class="btn principal gros" data-a="creer">▶ Commencer la partie</button>${partie ? '<button class="btn" data-a="retour">Revenir à la partie en cours</button>' : ''}</div>
  </div>`;
}
function creerPartie(garder = $('#garder')?.checked) {
  const joueurs = DEF.equipes
    ? Array.from({ length: config.nbEquipes }, (_, i) => ({ id: 'e' + (i + 1), nom: (config.nomsEquipes[i] || '').trim() || `Équipe ${i + 1}`, coul: COULEURS[i], score: 0 }))
    : garder && partie ? partie.joueurs.map((j) => ({ id: j.id, nom: j.nom, score: 0 })) : [];
  partie = Object.assign({ id: uid(), joueurs, tour: 0, tours: config.tours, fini: false, manche: null, utilisees: [] }, DEF.creer ? DEF.creer(config, joueurs) : {});
  enConfig = false;
  sauver();
  window.scrollTo(0, 0);
}
function suivant() {
  const m = partie.manche;
  if (m && !m.termine) return;
  if (m) { const p = DEF.points(m); for (const j of partie.joueurs) j.score += p[j.id] || 0; }
  if (partie.tour >= partie.tours) { partie.fini = true; partie.manche = null; sauver(); return; }
  if (!DEF.equipes && partie.joueurs.length < (DEF.minJoueurs || 2)) { alert(`Il faut au moins ${DEF.minJoueurs || 2} joueurs.`); return; }
  partie.tour++;
  partie.manche = DEF.nouvelleManche();
  sauver();
  window.scrollTo(0, 0);
}

/* ---------------- événements ---------------- */
Object.assign(actions, {
  creer: () => creerPartie(),
  retour: () => { enConfig = false; rendre(); },
  rejouer: () => creerPartie(true),
  suivant,
  fermer: fermerModale,
  pause: () => { const m = partie.manche; if (m && m.fin && !m.termine) basculerPause(m); },
  retirer: (b) => { const j = joueur(b.dataset.id); if (j && confirm(`Retirer ${j.nom} de la partie ?`)) { partie.joueurs = partie.joueurs.filter((x) => x !== j); sauver(); } },
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b || b.disabled || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
  actions[b.dataset.a]?.(b, e);
});
document.addEventListener('change', (e) => {
  const s = e.target.closest('select[data-cfg]');
  if (!s) return;
  config[s.dataset.cfg] = /^-?\d+$/.test(s.value) ? Number(s.value) : s.value;
  ecrire(DEF.cle + '-config', config);
  rendreConfig();
});
document.addEventListener('input', (e) => {
  const i = e.target.closest('input[data-nomeq]');
  if (i) { config.nomsEquipes[Number(i.dataset.nomeq)] = i.value; ecrire(DEF.cle + '-config', config); }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'f-ajout') return;
  e.preventDefault();
  const nom = $('#ajout-nom').value.trim().slice(0, 24);
  if (!nom) return;
  partie.joueurs.push({ id: 'j' + uid(), nom, score: 0 });
  $('#ajout-nom').value = '';
  sauver();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fermerModale(); });

function tick() {
  const m = partie && !enConfig && !partie.fini ? partie.manche : null;
  if (!m || m.termine) return;
  if (m.fin) majChrono(m);
  DEF.tick?.(m);
}

function demarrer(def) {
  DEF = def;
  Object.assign(actions, def.actions || {});
  partie = lire(def.cle + '-partie', null);
  config = Object.assign({}, def.configDefaut, lire(def.cle + '-config', {}));
  if (def.equipes && !Array.isArray(config.nomsEquipes)) config.nomsEquipes = [];
  enConfig = !partie;
  document.title = def.titre;
  $('#modale').addEventListener('click', (e) => { if (e.target.id === 'modale') fermerModale(); });
  $('#b-nouvelle').onclick = () => { enConfig = true; rendre(); window.scrollTo(0, 0); };
  $('#b-regles').onclick = () => ouvrirModale(`<h2>📖 Règles : ${def.titre}</h2>${def.reglesHtml}`);
  rendre();
  setInterval(tick, 250);
}
