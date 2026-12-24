'use strict';
/* =========================================================================
   Vite un mot ! - page joueur (téléphone)
   ========================================================================= */
let pid = lire('quiz-pid', null);
if (!pid) { pid = uid(); ecrire('quiz-pid', pid); }
let nom = lire('quiz-nom', '');
let envoi = null;          // dernier mot envoyé : { n, mot, norm }
let joinTente = null;
let etat = null, v = -2, hoteAge = -1, ok = null, enCours = false, vueCourante = '';
const PAGES = { quiz: '/joueur.html', pilepoil: '/pilepoil/joueur.html', vitemot: '/vitemot/joueur.html' };

async function poll() {
  if (enCours) return;
  enCours = true;
  try {
    const r = await fetch(`/api/state?v=${v}&p=${encodeURIComponent(pid)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    majHeure(d.now);
    hoteAge = d.hote;
    ok = true;
    if (!d.same) { etat = d.state; v = d.v; }
  } catch { ok = false; }
  finally { enCours = false; }
  if (etat && etat.jeu !== 'vitemot') { location.replace(PAGES[etat.jeu] || '/joueur.html'); return; }
  if (etat && etat.attente) etat = null;
  rendre();
}
async function envoyer(cmd) {
  try { await fetch('/api/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cmd, pid }) }); } catch { /* réessai */ }
  setTimeout(poll, 150);
  setTimeout(poll, 600);
}
function rejoindre(n) {
  nom = n;
  ecrire('quiz-nom', nom);
  joinTente = { id: etat.id, t: Date.now() };
  envoyer({ type: 'join', nom });
}
function vue(cle, html) { if (vueCourante !== cle) { vueCourante = cle; $('#app').innerHTML = html; return true; } return false; }

function majStatut() {
  let s;
  if (ok === false) s = '<span class="off">● connexion perdue…</span>';
  else if (ok && (hoteAge < 0 || hoteAge > 6)) s = '<span class="off">● animateur absent</span>';
  else if (ok) s = '<span class="on">● connecté</span>';
  else s = 'connexion…';
  const el = $('#statut');
  if (el.innerHTML !== s) el.innerHTML = s;
}
const nomJ = (id) => etat.joueurs.find((j) => j.id === id)?.nom || '?';

function rendre() {
  majStatut();
  if (!etat) { const html = '<div class="carte centre"><div class="gros-ico">⏳</div><h2>En attente de l\'animateur…</h2></div>'; vue(html, html); return; }
  const moi = etat.joueurs.find((j) => j.id === pid);
  if (!moi) {
    if (nom && (!joinTente || joinTente.id !== etat.id)) rejoindre(nom);
    if (joinTente && joinTente.id === etat.id && Date.now() - joinTente.t < 4000) { const html = '<div class="carte centre"><div class="gros-ico">📡</div><h2>Connexion…</h2></div>'; vue(html, html); return; }
    vue('join:' + etat.id, `<form id="f-join" class="carte"><h2 class="centre">Rejoindre la partie</h2>
      <input id="j-nom" class="champ gros" placeholder="Ton prénom ou pseudo" maxlength="24" value="${h(nom)}" required>
      <div class="boutons"><button class="btn principal gros" style="width:100%">C'est parti ! 🚀</button></div></form>`);
    return;
  }
  const m = etat.manche;
  const tete = `<div class="profil"><div class="profil-nom">${h(moi.nom)}</div><div class="profil-score"><span class="total-j">${moi.cartes}<small> carte${moi.cartes > 1 ? 's' : ''}</small></span></div></div>`;
  const scores = `<div class="carte"><h2>Cartes ramassées</h2><div class="tab-cartes">${etat.joueurs.slice().sort((a, b) => a.cartes - b.cartes).map((j, i) => `<div class="ligne-j ${j.id === pid ? 'moi' : ''}"><span class="muted">${i + 1}</span><span class="jn">${h(j.nom)}</span><b>${j.cartes}</b></div>`).join('')}</div></div>`;

  if (etat.fini) {
    const L = etat.joueurs.slice().sort((a, b) => a.cartes - b.cartes);
    const html = `${tete}<div class="victoire">${L[0].id === pid ? '🏆 Tu as gagné !' : `🏆 ${h(L[0].nom)} a gagné`}</div>${scores}`;
    vue(html, html); return;
  }
  if (!m) { const html = `${tete}<div class="carte centre"><div class="gros-ico">⚡</div><p>Prépare tes doigts… la première carte arrive !</p></div>${scores}`; vue(html, html); return; }
  if (m.phase === 'decompte') {
    vue('decompte' + m.n, `${tete}<div class="carte"><p class="centre muted">${m.departage ? '⚔️ Départage' : `Tour ${m.numero} / ${etat.manches}`}</p><div class="decompte" id="decompte">3</div></div>`);
    majChrono(); return;
  }
  const joue = m.actifs.includes(pid);
  const monTrouve = m.trouves.find((t) => t.pid === pid);
  const refuse = m.refuses.includes(pid);

  if (m.phase === 'jeu' && joue && !monTrouve && !refuse) {
    // écran de saisie : dessiné une fois par carte, seules les infos changent ensuite
    if (vue('saisie' + m.n, `${tete}<div class="carte"><div class="tour"><span class="muted">${m.departage ? '⚔️ Départage' : `Tour ${m.numero} / ${etat.manches}`}</span><span id="chrono" class="chrono"></span></div>${carteHtml(m.carte)}
      <div class="barre-temps"><i id="barre-temps"></i></div>
      <form id="f-mot" class="saisie"><input id="mot" class="champ" maxlength="30" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" placeholder="Ton mot…" required>
      <p id="erreur" class="erreur-mot"></p><button class="btn principal gros">Valider ⚡</button></form><div id="infos"></div></div>`)) {
      envoi = null;
      setTimeout(() => $('#mot')?.focus(), 50);
    }
    // mot envoyé mais refusé car déjà pris par un autre ?
    let info = '';
    if (envoi && envoi.n === m.n) {
      const pris = m.trouves.find((t) => t.pid !== pid && lettresDe(t.mot) === envoi.norm);
      info = pris ? `<p class="erreur-mot">« ${h(envoi.mot.toUpperCase())} » déjà trouvé par ${h(nomJ(pris.pid))} : cherche autre chose !</p>` : '<p class="muted centre">Envoi…</p>';
    }
    info += m.trouves.length ? `<p class="muted centre">Déjà trouvé : ${m.trouves.map((t) => h(nomJ(t.pid))).join(', ')}</p>` : '';
    const el = $('#infos');
    if (el && el.innerHTML !== info) el.innerHTML = info;
    majChrono(); return;
  }

  // tout le reste : affichage simple
  let s = `${tete}<div class="carte"><div class="tour"><span class="muted">${m.departage ? '⚔️ Départage' : `Tour ${m.numero} / ${etat.manches}`}</span>${m.phase === 'jeu' ? '<span id="chrono" class="chrono"></span>' : ''}</div>${carteHtml(m.carte)}`;
  if (!joue) s += '<p class="muted centre">Tu joueras à la prochaine carte.</p>';
  else if (refuse) s += '<div class="ramasse">❌ Mot refusé par l\'animateur</div>';
  else if (monTrouve) { const r = m.trouves.indexOf(monTrouve) + 1; s += `<div class="trouve">✅ ${h(monTrouve.mot.toUpperCase())} — ${r}${r > 1 ? 'e' : 'er'} !</div>`; }
  if (m.phase === 'jeu') s += `<p class="muted centre">Cherchent encore : ${m.actifs.filter((p) => !m.trouves.some((t) => t.pid === p) && !m.refuses.includes(p)).map((p) => h(nomJ(p))).join(', ') || '—'}</p>`;
  if (m.phase === 'fin') {
    s += `<ol class="mots">${m.trouves.map((t, i) => `<li class="${m.refuses.includes(t.pid) ? 'refuse' : ''}"><span class="rang">${i + 1}</span><b>${h(t.mot)}</b><small>${h(nomJ(t.pid))}</small></li>`).join('')}</ol>`;
    const p = m.perdants || [];
    s += p.length ? `<div class="ramasse">🃏 ${p.includes(pid) ? 'Tu ramasses' : p.map((x) => h(nomJ(x))).join(', ') + (p.length > 1 ? ' ramassent' : ' ramasse')} ${m.pile} carte${m.pile > 1 ? 's' : ''} !</div>` : '<div class="ramasse personne">👍 Personne ne ramasse</div>';
  }
  s += '</div>' + scores;
  vue(s, s);
  majChrono();
}

function majChrono() {
  const m = etat && etat.manche;
  if (!m) return;
  if (m.phase === 'decompte') { const d = $('#decompte'); if (d) d.textContent = Math.max(1, Math.ceil((m.debut - maintenant()) / 1000)); }
  if (m.phase !== 'jeu') return;
  const reste = Math.max(0, m.fin - (m.pause || maintenant()));
  const c = $('#chrono'), b = $('#barre-temps');
  if (c) c.textContent = (m.pause ? '⏸ ' : '') + Math.ceil(reste / 1000) + ' s';
  if (b) b.style.width = (100 * reste) / (m.duree * 1000) + '%';
}

/* ---------------- événements ---------------- */
document.addEventListener('input', (e) => {
  if (e.target.id !== 'mot' || !etat?.manche?.carte) return;
  const txt = e.target.value.trim();
  $('#erreur').textContent = txt.length >= 2 ? verifierMot(txt, etat.manche.carte) || '' : '';
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!etat) return;
  if (e.target.id === 'f-join') {
    const n = $('#j-nom').value.trim().slice(0, 24);
    if (n) { rejoindre(n); vueCourante = ''; rendre(); }
    return;
  }
  if (e.target.id === 'f-mot' && etat.manche) {
    const m = etat.manche, txt = $('#mot').value.trim();
    const err = verifierMot(txt, m.carte);
    if (err) { $('#erreur').textContent = err; if (navigator.vibrate) navigator.vibrate([40, 40, 40]); return; }
    const norm = lettresDe(txt);
    const pris = m.trouves.find((t) => lettresDe(t.mot) === norm);
    if (pris) { $('#erreur').textContent = `Déjà trouvé par ${nomJ(pris.pid)} !`; return; }
    envoi = { n: m.n, mot: txt, norm };
    $('#mot').value = '';
    $('#erreur').textContent = '';
    if (navigator.vibrate) navigator.vibrate(30);
    envoyer({ type: 'mot', n: m.n, txt });
    rendre();
  }
});

rendre();
poll();
setInterval(poll, 500);
setInterval(majChrono, 200);
