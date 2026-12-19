'use strict';
/* =========================================================================
   Comme tout le monde : une question, chacun écrit sa réponse en secret
   (le téléphone passe de main en main). On marque autant de points qu'il y a
   de personnes (soi compris) qui ont écrit la même chose. Seul = 0 point.
   ========================================================================= */

// groupes de réponses identiques (après normalisation et regroupements faits à la main)
function canon(m, k) { let n = 0; while (m.fusions[k] && n++ < 50) k = m.fusions[k]; return k; }
function groupes(m) {
  const G = {};
  for (const [id, txt] of Object.entries(m.rep)) {
    const k = canon(m, normaliser(txt));
    (G[k] = G[k] || { k, txt, ids: [] }).ids.push(id);
  }
  return Object.values(G).sort((a, b) => b.ids.length - a.ids.length);
}
function reveler() { const m = partie.manche; if (!m || m.termine) return; m.termine = true; m.sel = null; sauver(); }

demarrer({
  cle: 'commetous', ico: '🎄', titre: 'Comme tout le monde',
  intro: 'Une question, et chacun écrit <b>en secret</b> la réponse que les autres vont choisir, d\'après lui. Plus vous êtes nombreux à avoir écrit la même chose, plus ça rapporte !',
  minJoueurs: 3,
  configDefaut: { tours: 8, theme: 'tout' },
  configHtml: () => selectCfg('tours', '🔁 Nombre de tours', [5, 8, 10, 15].map((n) => [n, n]))
    + selectCfg('theme', '🎄 Questions', OPTIONS_THEME),
  creer: (c) => ({ theme: c.theme }),
  nouvelleManche: () => ({ q: piocher(filtrerTheme(QUESTIONS_CTM, partie.theme), (x) => x.q).q, rep: {}, fusions: {}, sel: null, termine: false }),
  jeuHtml(m) {
    let s = `<p class="grande-q">${h(m.q)}</p>`;
    if (!m.termine) return s + '<p class="centre muted">Chacun écrit sa réponse en secret : un ou deux mots.</p>' + htmlQuiARepondu(m, m.rep);
    const P = this.points(m);
    s += '<div class="groupes">' + groupes(m).map((g) => `<button class="groupe ${g.ids.length < 2 ? 'seul' : ''} ${m.sel === g.k ? 'sel' : ''}" data-a="groupe" data-k="${h(g.k)}">
      <span class="rep-txt">${h(g.txt)}</span><span class="qui-g">${g.ids.map((id) => h(joueur(id)?.nom || '?')).join(', ')}</span><span class="pts">${P[g.ids[0]] ? '+' + P[g.ids[0]] : '0'}</span></button>`).join('') + '</div>';
    const sans = partie.joueurs.filter((j) => !(j.id in m.rep));
    if (sans.length) s += `<p class="muted">Pas de réponse : ${sans.map((j) => h(j.nom)).join(', ')}</p>`;
    s += `<p class="muted centre">${m.sel ? '👉 Touche maintenant la réponse qui veut dire la même chose (ou retouche-la pour annuler).' : 'Deux réponses veulent dire la même chose ? Touche-les l\'une après l\'autre pour les regrouper.'}</p>`;
    if (Object.keys(m.fusions).length) s += '<div class="boutons centre"><button class="btn" data-a="separer">↩ Défaire les regroupements</button></div>';
    return s;
  },
  points(m) {
    const P = {};
    for (const g of groupes(m)) for (const id of g.ids) P[id] = g.ids.length >= 2 ? g.ids.length : 0;
    return P;
  },
  reglesHtml: `<ol class="regles">
    <li>Une question s'affiche, par exemple « Le meilleur dessert de Noël ».</li>
    <li>Le téléphone passe de main en main : chacun écrit <b>en secret</b> une réponse courte (un ou deux mots).</li>
    <li>On révèle : les réponses identiques sont regroupées. Chacun marque <b>autant de points qu'il y a de personnes dans son groupe</b> (3 personnes ont écrit « bûche » = 3 points chacune). Seul avec sa réponse = 0 point.</li>
    <li>Majuscules, accents, « le / la / un » et pluriels sont ignorés. Si deux réponses veulent dire la même chose (« père noël » et « santa »), touchez-les l'une après l'autre pour les regrouper.</li>
    <li>Le plus de points à la fin gagne. Le secret : ne pas écrire <i>sa</i> réponse, mais celle que <i>tout le monde</i> va écrire !</li>
  </ol>`,
  actions: {
    'faire-passer': () => {
      const m = partie.manche;
      faireRepondre({
        ids: partie.joueurs.filter((j) => !(j.id in m.rep)).map((j) => j.id),
        consigneHtml: () => `<p class="consigne">${h(m.q)}</p>`,
        enregistrer: (j, v) => { m.rep[j.id] = v; sauver(); },
        fin: () => { if (partie.joueurs.every((j) => j.id in m.rep)) reveler(); },
      });
    },
    repondre: (b) => {
      const m = partie.manche;
      if (!m || m.termine) return;
      faireRepondre({ ids: [b.dataset.id], consigneHtml: () => `<p class="consigne">${h(m.q)}</p>`, enregistrer: (j, v) => { m.rep[j.id] = v; sauver(); },
        fin: () => { if (partie.joueurs.every((j) => j.id in m.rep)) reveler(); } });
    },
    reveler: () => { if (confirm('Révéler maintenant ? Ceux qui n\'ont pas répondu marquent 0 point.')) reveler(); },
    groupe: (b) => {
      const m = partie.manche, k = b.dataset.k;
      if (!m.sel) m.sel = k;
      else if (m.sel === k) m.sel = null;
      else { m.fusions[m.sel] = k; m.sel = null; }
      sauver();
    },
    separer: () => { const m = partie.manche; m.fusions = {}; m.sel = null; sauver(); },
  },
});
