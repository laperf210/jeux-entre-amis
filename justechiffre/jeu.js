'use strict';
/* =========================================================================
   Le Juste Chiffre : une question dont la réponse est un nombre. Chacun tape
   son estimation en secret sur un pavé numérique (chiffres cachés en mode télé).
   Le plus proche : 3 points, le 2e : 2, le 3e : 1. Pile la bonne réponse : +2.
   ========================================================================= */
const PTS_RANG = [3, 2, 1], BONUS_PILE = 2;

// classement des estimations par écart (les égalités partagent le même rang)
function estimations(m) {
  const L = Object.entries(m.rep).map(([id, v]) => ({ id, v, e: Math.abs(v - m.r) })).sort((a, b) => a.e - b.e);
  const ecarts = [...new Set(L.map((x) => x.e))];
  for (const x of L) { x.rang = ecarts.indexOf(x.e); x.pts = (PTS_RANG[x.rang] || 0) + (x.e === 0 ? BONUS_PILE : 0); }
  return L;
}
const avecUnite = (m, v) => nombreFr(v) + (m.u ? ' ' + h(m.u) : '');
function reveler() { const m = partie.manche; if (!m || m.termine) return; m.termine = true; sauver(); }

demarrer({
  cle: 'justechiffre', ico: '🎯', titre: 'Le Juste Chiffre',
  intro: 'Des questions dont la réponse est un nombre. Chacun tape <b>en secret</b> son estimation : le plus proche gagne le tour. Pas besoin de savoir, il suffit de bien deviner !',
  minJoueurs: 2,
  configDefaut: { tours: 8, theme: 'tout' },
  configHtml: () => selectCfg('tours', '🔁 Nombre de tours', [5, 8, 10, 15].map((n) => [n, n]))
    + selectCfg('theme', '🎄 Questions', OPTIONS_THEME),
  creer: (c) => ({ theme: c.theme }),
  nouvelleManche() {
    const q = piocher(filtrerTheme(QUESTIONS_JC, partie.theme), (x) => x.q);
    return { q: q.q, r: q.r, u: q.u || '', info: q.info || '', rep: {}, termine: false };
  },
  jeuHtml(m) {
    let s = `<p class="grande-q">${h(m.q)}</p>`;
    if (!m.termine) return s + `<p class="centre muted">Chacun tape un nombre en secret${m.u ? ` (en ${h(m.u)})` : ''}.</p>` + htmlQuiARepondu(m, m.rep);
    s += `<div class="reponse-geante"><b>${avecUnite(m, m.r)}</b></div>${m.info ? `<p class="info">💡 ${h(m.info)}</p>` : ''}`;
    s += '<ol class="estimations">' + estimations(m).map((x) => `<li class="${x.rang === 0 ? 'top' : ''}"><span class="rang">${x.rang + 1}</span><b>${h(joueur(x.id)?.nom || '?')}</b>
      <span class="val">${avecUnite(m, x.v)}</span><span class="ecart">${x.e === 0 ? '🎯 Pile !' : (x.v > m.r ? '+' : '−') + nombreFr(x.e)}</span><span class="pts">${x.pts ? '+' + x.pts : ''}</span></li>`).join('') + '</ol>';
    return s;
  },
  points(m) { const P = {}; for (const x of estimations(m)) P[x.id] = x.pts; return P; },
  reglesHtml: `<ol class="regles">
    <li>Une question s'affiche, dont la réponse est un nombre : une hauteur, une année, une quantité…</li>
    <li>Le téléphone passe de main en main : chacun tape <b>en secret</b> son estimation sur le pavé numérique.</li>
    <li>On révèle : le plus proche marque <b>3 points</b>, le 2e <b>2 points</b>, le 3e <b>1 point</b> (en cas d'égalité, même nombre de points).</li>
    <li>Pile la bonne réponse : <b>+2 points</b> en bonus !</li>
    <li>Le plus de points à la fin gagne.</li>
  </ol>`,
  actions: {
    'faire-passer': () => {
      const m = partie.manche;
      faireRepondre({
        ids: partie.joueurs.filter((j) => !(j.id in m.rep)).map((j) => j.id), nombre: true,
        consigneHtml: () => `<p class="consigne">${h(m.q)}</p>${m.u ? `<p class="muted">en ${h(m.u)}</p>` : ''}`,
        enregistrer: (j, v) => { m.rep[j.id] = v; sauver(); },
        fin: () => { if (partie.joueurs.every((j) => j.id in m.rep)) reveler(); },
      });
    },
    repondre: (b) => {
      const m = partie.manche;
      if (!m || m.termine) return;
      faireRepondre({ ids: [b.dataset.id], nombre: true, consigneHtml: () => `<p class="consigne">${h(m.q)}</p>${m.u ? `<p class="muted">en ${h(m.u)}</p>` : ''}`,
        enregistrer: (j, v) => { m.rep[j.id] = v; sauver(); }, fin: () => { if (partie.joueurs.every((j) => j.id in m.rep)) reveler(); } });
    },
    reveler: () => { if (confirm('Révéler maintenant ? Ceux qui n\'ont pas répondu marquent 0 point.')) reveler(); },
  },
});
