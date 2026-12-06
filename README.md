# 🎲 Jeux entre amis

Trois jeux d'ambiance en français, à jouer **sur un seul téléphone** qu'on se passe (ou qu'on pose au milieu de la table) :

- **🎉 Quiz Party** — questions par catégories (culture générale, sport, cinéma, musique, histoire-géo, sciences), buzzer et blind test, camembert à compléter. Chacun pour soi ou par équipes.
- **🎯 Pile-Poil** — complétez la phrase avec le même mot que vos coéquipiers, sans vous concerter. Chacun écrit en secret sur le téléphone, puis le passe au suivant.
- **⚡ Vite un mot !** — trouvez le plus vite un mot avec les lettres bleues, sans la rouge. Le dernier ramasse les cartes.

Aucune installation, aucun compte : c'est une page web. Sur le téléphone, « Ajouter à l'écran d'accueil » pour l'avoir comme une appli (fonctionne ensuite hors connexion).

## Version « un téléphone par joueur »

Avec un PC Windows sur le même Wi-Fi, chaque joueur peut aussi utiliser son propre téléphone : lancer `Lancer le quiz.bat` (petit serveur PowerShell, rien à installer) et scanner le QR code affiché. Voir `LISEZ-MOI.txt`.

## Ajouter du contenu

- Questions du quiz : `questions.js` (ou le bouton « ✏️ Questions perso » dans le jeu).
- Phrases de Pile-Poil : `pilepoil/cartes.js`.
- Thèmes de Vite un mot ! : `vitemot/cartes.js`.
