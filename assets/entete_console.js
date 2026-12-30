'use strict';
// En-tête fixe en haut de la console pendant un scan ou un check — même principe que main.js et
// mainV2.js : la ligne 1 affiche les compteurs en direct, la ligne 2 est un trait qui se remplit
// en vert avec l'avancement, et tout le reste de la sortie défile EN DESSOUS (lignes 3 → bas).
//
// Fonctionne dans la console du PC (cmd, PowerShell, Windows Terminal) et dans la console web du
// site (xterm.js, drapeau ALPINE_WEB posé par site/console_runner.js et proxy_site.py). Sans
// terminal (sortie redirigée, ou lecture ligne à ligne par le site), rien n'est dessiné : seul le
// titre de la fenêtre change, et la sortie lue par le site reste exactement la même.
// Aucune dépendance npm (ip_filter.js tourne sans « npm install »).
//
//   const entete = require('./assets/entete_console').demarrer({
//     titre: 'Local Checker',
//     total: () => liste.length,              // pour la barre, le % et le temps restant
//     faits: () => testes,                    // éléments terminés
//     champs: () => [['Valides', bons, 'green'], ['Échecs', ko, 'red'], ['En cours', actifs]],
//   });
//   …
//   entete.terminer();   // fige l'en-tête (appelé tout seul aussi à la sortie et sur Ctrl+C) ;
//                        // l'écran redevient entièrement défilant à la sortie du programme.
//
// Ordre d'affichage = priorité : avancement, les deux premiers champs, temps écoulé et restant,
// puis les autres champs et la vitesse. Un champ qui ne tient plus dans la largeur est sauté.

const COULEURS = !process.env.NO_COLOR;
const CODES = { bold: [1, 22], gray: [90, 39], green: [32, 39], red: [31, 39], yellow: [33, 39], cyan: [36, 39] };
const peindre = (texte, ...styles) => (COULEURS
  ? styles.reduce((s, nom) => `\x1b[${CODES[nom][0]}m${s}\x1b[${CODES[nom][1]}m`, String(texte))
  : String(texte));

const ANSI = /\x1b\[[0-9;]*m/g;
const visible = (s) => String(s).replace(ANSI, '');

function duree(s) {
  s = Math.max(0, Math.round(s));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 60) return `${m} min ${String(r).padStart(2, '0')} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

const nombre = (n) => Number(n || 0).toLocaleString('fr-CH');

function demarrer({
  titre, total = () => 0, faits = () => 0, champs = () => [], libelleFaits = () => 'Testés', intervalleMs = 250,
} = {}) {
  const sortie = process.stdout;
  const TTY = !!sortie.isTTY || !!process.env.ALPINE_WEB;
  const colonnes = () => sortie.columns || Number(process.env.ALPINE_COLS) || 80;
  const lignes = () => sortie.rows || Number(process.env.ALPINE_ROWS) || 30;
  const debut = Date.now();
  let fini = false, raisonFin = '', enErreur = false;

  const region = () => { if (TTY) sortie.write(`\x1b7\x1b[3;${lignes()}r\x1b8`); };

  function texteEntete() {
    const t = Number(total()) || 0;
    const f = Math.min(Number(faits()) || 0, t || Infinity);
    const sec = (Date.now() - debut) / 1000;
    const vitesse = sec > 0 ? f / sec : 0;
    const morceaux = [];
    if (t) morceaux.push(`${libelleFaits()} : ${peindre(`${nombre(f)}/${nombre(t)}`, 'bold')} (${Math.floor((f / t) * 100)} %)`);
    else if (f) morceaux.push(`${libelleFaits()} : ${peindre(nombre(f), 'bold')}`);

    const propres = champs()
      .filter(([, valeur]) => !(valeur === undefined || valeur === null || valeur === ''))
      .map(([libelle, valeur, couleur]) => {
        const v = typeof valeur === 'number' ? nombre(valeur) : String(valeur);
        return `${libelle} : ${couleur ? peindre(v, couleur, 'bold') : peindre(v, 'bold')}`;
      });
    morceaux.push(...propres.slice(0, 2));
    morceaux.push(`Temps : ${duree(sec)}`);
    if (!fini && t && f > 0 && f < t && vitesse > 0) morceaux.push(`Reste : ~${duree((t - f) / vitesse)}`);
    morceaux.push(...propres.slice(2));
    if (!fini && vitesse >= 0.1) morceaux.push(`Vitesse : ${vitesse >= 10 ? Math.round(vitesse) : vitesse.toFixed(1)}/s`);

    // Une seule ligne, jamais coupée : un champ qui ne tient plus dans la largeur est sauté.
    const largeur = colonnes();
    const etat = fini
      ? peindre(`[${raisonFin || 'terminé'}]`, raisonFin ? (enErreur ? 'red' : 'yellow') : 'green')
      : '';
    let ligne = ` ${[titre ? peindre(titre, 'cyan', 'bold') : '', etat].filter(Boolean).join('  ')}`;
    for (const m of morceaux) {
      const essai = `${ligne}   ${m}`;
      if (visible(essai).length <= largeur - 1) ligne = essai;
    }
    return { ligne, t, f };
  }

  function barre(t, f) {
    const largeur = colonnes();
    if (!t) return peindre('─'.repeat(largeur), 'gray');
    const plein = Math.round((Math.min(f, t) / t) * largeur);
    return peindre('━'.repeat(plein), 'green') + peindre('─'.repeat(largeur - plein), 'gray');
  }

  function dessiner() {
    const { ligne, t, f } = texteEntete();
    try { process.title = visible(ligne).trim().replace(/\s{2,}/g, ' · ').slice(0, 200); } catch (e) { /* ignore */ }
    if (!TTY) return;
    sortie.write(`\x1b7\x1b[1;1H\x1b[2K${ligne}\x1b[2;1H\x1b[2K${barre(t, f)}\x1b8`);
  }

  if (TTY) {
    // Écran propre puis zone de défilement sous l'en-tête (comme mainV2.js).
    sortie.write('\x1b[2J\x1b[3J\x1b[H');
    region();
    sortie.write('\x1b[3;1H');
    sortie.on('resize', () => { if (!fini) { region(); dessiner(); } });
  }
  dessiner();
  const minuterie = setInterval(dessiner, intervalleMs);
  minuterie.unref();   // l'en-tête ne retarde jamais la fin du programme

  function terminer(raison) {
    if (fini) return;
    fini = true;
    raisonFin = raison || '';
    clearInterval(minuterie);
    dessiner();
    // L'en-tête reste figé en haut : le résumé final de l'outil s'affiche encore en dessous.
  }

  // À la sortie seulement, l'écran entier redevient défilant. \x1b[r ramènerait le curseur en haut :
  // il est sauvé puis remis à sa place (\x1b7 / \x1b8), sous la dernière ligne écrite.
  let rendu = false;
  function rendreEcran() {
    if (rendu || !TTY) return;
    rendu = true;
    try { sortie.write('\x1b7\x1b[r\x1b8'); } catch (e) { /* sortie déjà fermée */ }
  }

  // Sortie en erreur (code ≠ 0) : l'en-tête le dit en rouge au lieu d'annoncer « terminé ».
  process.once('exit', (code) => {
    const c = code || process.exitCode;
    if (c && c !== 130) { enErreur = true; terminer(`arrêté sur erreur (code ${c})`); } else terminer();
    rendreEcran();
  });
  process.once('SIGINT', () => { terminer('arrêt manuel Ctrl+C'); rendreEcran(); process.exit(130); });

  return { terminer, dessiner };
}

module.exports = { demarrer, duree };
