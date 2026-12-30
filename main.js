const fs = require("fs");
require("./assets/filet");
require("colors");

console.clear();

// --- Compteur en temps reel en haut de la fenetre, erreurs (erreur.txt) et resultat final ---
// Les modules de proxbypass ne changent pas : le compteur lit ce qu'ils ajoutent a proxy.txt,
// et chaque message d'echec qu'ils affichent (en rouge, « No proxies found », « Found 0 proxies »,
// [ERR], console.error, exception non rattrapee) compte comme une erreur.
const path = require("path");
const util = require("util");
const { AsyncLocalStorage } = require("async_hooks");
const Protocoles = require("./assets/protocols");
const FormatProxy = require("./assets/format_proxy");
const FORMAT_SORTIE = FormatProxy.choix(process.env.PROXY_OUTPUT_FORMAT);
require("colors").enable(); // codes couleur toujours produits : le rouge sert a reperer les erreurs
// --- Nom du fichier de sortie : argument optionnel (defaut proxy.txt) ---
//   node main.js              -> proxy.txt
//   node main.js maliste.txt  -> maliste.txt
//   node main.js maliste.txt 50 -> idem, avec au plus 50 connexions de scrape simultanees
const FICHIER_PROXY = path.resolve(process.argv[2] || "proxy.txt");   // meme fichier que celui des modules
// Protocoles : argument 4 (liste séparée par des virgules) ou PROXY_TYPES.
// Exemple : node main.js proxy.txt 100 https,socks5
const TYPES = Protocoles.selection(process.argv[4] || process.env.PROXY_TYPES);
const TYPES_HTTP = TYPES.filter((t) => t === "http" || t === "https");
const TYPES_SOCKS = TYPES.filter((t) => t === "socks4" || t === "socks5");
process.env.PROXY_TYPES = TYPES.join(",");
process.env.SOCKS_TYPE = TYPES_SOCKS.length === 1 ? TYPES_SOCKS[0] : "";
const contexteSource = new AsyncLocalStorage();
// --- Connexions simultanees du scrape : argument optionnel 2 (defaut 0 = sans limite) ---
//   node main.js proxy.txt 50  -> au plus 50 requetes HTTP (axios) en cours en meme temps ;
//   les suivantes attendent qu'une place se libere. Les navigateurs Playwright ne sont pas comptes.
const MAX_CONNEXIONS = (() => {
  const n = parseInt(process.argv[3], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1000) : 0;
})();
let connexionsActives = 0;
(function limiterConnexions() {
  if (!MAX_CONNEXIONS) return;
  const file = [];
  const prendre = () => new Promise((ok) => {
    if (connexionsActives < MAX_CONNEXIONS) { connexionsActives++; ok(); } else file.push(ok);
  });
  const rendre = () => { const suivant = file.shift(); if (suivant) suivant(); else connexionsActives--; };
  const axios = require("axios");
  axios.interceptors.request.use(async (config) => { await prendre(); config.__place = true; return config; });
  const liberer = (config) => { if (config && config.__place) { config.__place = false; rendre(); } };
  axios.interceptors.response.use(
    (res) => { liberer(res.config); return res; },
    (err) => { liberer(err && err.config); return Promise.reject(err); }
  );
})();
// Les modules de proxbypass ecrivent en dur dans 'proxy.txt' : on redirige ces
// ecritures vers le fichier choisi, sans toucher aux modules.
(function redirigerSortie() {
  const vise = (p) => {
    try {
      if (typeof p === "number") return false;
      const s = p instanceof URL ? p.pathname : String(p);
      return path.basename(s).toLowerCase() === "proxy.txt" && path.resolve(s) !== FICHIER_PROXY;
    } catch (e) { return false; }
  };
  const convertir = (data) => {
    const contexte = contexteSource.getStore();
    if (!contexte) return data;
    const defaults = contexte.famille === "http" ? TYPES_HTTP : TYPES_SOCKS;
    return Protocoles.filtrerTexte(Buffer.isBuffer(data) ? data.toString("utf8") : String(data), TYPES, defaults);
  };
  for (const m of ["appendFileSync", "writeFileSync"]) {
    const orig = fs[m].bind(fs);
    fs[m] = (file, data, ...rest) => orig(vise(file) ? FICHIER_PROXY : file, vise(file) ? convertir(data) : data, ...rest);
  }
  for (const m of ["appendFile", "writeFile"]) {
    const orig = fs[m].bind(fs);
    fs[m] = (file, data, ...rest) => orig(vise(file) ? FICHIER_PROXY : file, vise(file) ? convertir(data) : data, ...rest);
  }
  const origWS = fs.createWriteStream.bind(fs);
  fs.createWriteStream = (file, ...rest) => origWS(vise(file) ? FICHIER_PROXY : file, ...rest);
})();
const FICHIER_ERREUR = path.resolve("erreur.txt");
const DUREE_MAX_MIN = 10;
const TTY = !!process.stdout.isTTY;
const WEB = !!process.env.ALPINE_WEB;     // console web (xterm.js) : afficher le compteur même sans vrai TTY
const T_COLS = process.stdout.columns || Number(process.env.ALPINE_COLS) || 80;   // largeur du terminal (web : fournie par le site)
const T_ROWS = process.stdout.rows || Number(process.env.ALPINE_ROWS) || 30;      // hauteur du terminal (web : fournie par le site)
const ANSI = /\x1b\[[0-9;]*m/g;
const debut = Date.now();
let proxiesVus = 0, erreurs = 0, modulesCharges = 0;
let offset = 0, ligneEnCours = 0, minuterie = null, fini = false;

function lireNouveau() {
  let taille;
  try { taille = fs.statSync(FICHIER_PROXY).size; } catch (e) { return; }
  if (taille < offset) { offset = 0; proxiesVus = 0; ligneEnCours = 0; }
  if (taille === offset) return;
  const buf = Buffer.alloc(taille - offset);
  const fd = fs.openSync(FICHIER_PROXY, "r");
  try { fs.readSync(fd, buf, 0, buf.length, offset); } finally { fs.closeSync(fd); }
  offset = taille;
  for (const b of buf) {
    if (b === 10) { if (ligneEnCours) proxiesVus++; ligneEnCours = 0; }
    else if (b !== 13 && b !== 32) ligneEnCours++;
  }
}

function regionDefilement() {
  if (TTY || WEB) process.stdout.write(`\x1b7\x1b[3;${T_ROWS}r\x1b8`);
}

function dessinerEntete() {
  lireNouveau();
  const sec = Math.round((Date.now() - debut) / 1000);
  process.title = `Alpine-scrape - ${proxiesVus} proxies - ${erreurs} erreurs`;
  if (!TTY && !WEB) return;
  const texte = ` Proxies scrapés : ${String(proxiesVus).green.bold}   Erreurs : ${String(erreurs).red.bold}` +
    `   Modules : ${modulesCharges}` +
    (MAX_CONNEXIONS ? `   Connexions : ${connexionsActives}/${MAX_CONNEXIONS}` : "") +
    `   Temps : ${sec} s ${fini ? "  (terminé)" : ""}`;
  process.stdout.write(`\x1b7\x1b[1;1H\x1b[2K${texte}\x1b[2;1H\x1b[2K${"─".repeat(T_COLS).gray}\x1b8`);
}

function demarrerCompteur() {
  if (TTY || WEB) {
    process.stdout.write("\x1b[3;1H");
    regionDefilement();
    process.stdout.on("resize", () => { regionDefilement(); dessinerEntete(); });
  }
  minuterie = setInterval(dessinerEntete, 250);
  minuterie.unref(); // le compteur ne retarde pas la fin du scan
}

function noterErreur(texte) {
  erreurs++;
  const uneLigne = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(" | ");
  try { fs.appendFileSync(FICHIER_ERREUR, `${new Date().toLocaleString("fr-CH")}  ${uneLigne}\n`); } catch (e) {}
}

function intercepter(original, toujoursErreur) {
  return (...args) => {
    const brut = util.format(...args);
    const propre = brut.replace(ANSI, "");
    if (!fini && (toujoursErreur || brut.includes("\x1b[31m") || /^\[ERR\]/.test(propre) ||
        /no proxies found|no matches found|found 0 proxies/i.test(propre))) noterErreur(propre);
    original((TTY || WEB) ? brut : propre);
  };
}
console.log = intercepter(console.log.bind(console), false);
console.error = intercepter(console.error.bind(console), true);
process.on("unhandledRejection", (e) => console.error(`[${"MODULE".red}] ${e && e.message || e}`));
process.on("uncaughtException", (e) => console.error(`[${"MODULE".red}] ${e && e.message || e}`));

// Garde le protocole dans le fichier final : indispensable pour les listes mixtes.
function normaliserSortie(l) {
  const p = Protocoles.lireLigne(l);
  return p && p.type && TYPES.includes(p.type) ? FormatProxy.formater(p, p.type, FORMAT_SORTIE) : null;
}

function terminer(raison) {
  if (fini) return;
  fini = true;
  if (minuterie) clearInterval(minuterie);
  dessinerEntete();
  let lignes = [];
  try { lignes = fs.readFileSync(FICHIER_PROXY, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean); } catch (e) {}
  // Normalise, filtre les protocoles choisis et déduplique sans perdre le type.
  const nettes = lignes.map(normaliserSortie).filter(Boolean);
  const uniques = [...new Set(nettes)];
  fs.writeFileSync(FICHIER_PROXY, uniques.length ? uniques.join("\n") + "\n" : "", "utf8");
  if (TTY || WEB) process.stdout.write(`\x1b[r\x1b[${T_ROWS};1H\n`);
  const ligne = "─".repeat(46);
  console.log(`\n${ligne}\n  Résultat final${raison ? ` (${raison})` : ""}\n${ligne}`);
  console.log(`  Total: ${String(lignes.length).cyan}  Duplicate: ${String(lignes.length - uniques.length).yellow}` +
    `  Final: ${String(uniques.length).green}  Erreur: ${String(erreurs).red}`);
  console.log(`  Durée : ${Math.round((Date.now() - debut) / 1000)} s`);
  console.log(`  Proxies : ${FICHIER_PROXY}`);
  console.log(`  Protocoles : ${Protocoles.etiquette(TYPES)}`);
  if (erreurs) console.log(`  Erreurs : ${FICHIER_ERREUR}`);
  console.log(ligne);
}
process.on("SIGINT", () => { terminer("arrêt manuel Ctrl+C"); process.exit(130); });

// --- Banniere Alpine-scrape : degrade truecolor 24-bit par caractere + cadre arrondi ---
// Zero dependance. Couleurs desactivees automatiquement si la sortie n'est pas un terminal
// (ou si NO_COLOR est defini) : le logo reste alors parfaitement lisible.
(function banner() {
  const COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR;
  try { if (process.platform === 'win32' && COLOR) process.stdout.write('\x1b[0m'); } catch (e) {}
  const ESC = '\x1b[', R = COLOR ? ESC + '0m' : '';
  const fg = (r, g, b) => COLOR ? `${ESC}38;2;${r};${g};${b}m` : '';
  const FRAME = fg(90, 102, 120), INDIGO = fg(129, 140, 248), PINK = fg(244, 114, 182);
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);
  const STOPS = [[56, 189, 248], [129, 140, 248], [192, 132, 252], [244, 114, 182]];
  const grad = (t) => {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const seg = STOPS.length - 1, x = t * seg, i = Math.min(Math.floor(x), seg - 1), f = x - i;
    const a = STOPS[i], b = STOPS[i + 1];
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  };
  const ART = [
    "    ___    __      _",
    "   /   |  / /___  (_)___  ___        ___________________ _____  ___",
    "  / /| | / / __ \\/ / __ \\/ _ \\______/ ___/ ___/ ___/ __ `/ __ \\/ _ \\",
    " / ___ |/ / /_/ / / / / /  __/_____(__  ) /__/ /  / /_/ / /_/ /  __/",
    "/_/  |_/_/ .___/_/_/ /_/\\___/     /____/\\___/_/   \\__,_/ .___/\\___/",
    "        /_/                                           /_/"
  ];
  const W = Math.max(...ART.map(l => l.length));
  const body = ART.map(l => l.padEnd(W));
  const H = body.length, padX = 3, inner = W + padX * 2;
  const paint = (line, y) => {
    let out = '';
    for (let x = 0; x < line.length; x++) {
      const ch = line[x];
      if (ch === ' ') { out += ' '; continue; }
      const [r, g, b] = grad((x / (W - 1) + y / (H - 1)) / 2);
      out += fg(r, g, b) + ch;
    }
    return out + R;
  };
  const LABEL = ' ALPINE-SCRAPE ';
  const k = inner - (1 + 1 + LABEL.length + 1);
  const edge = FRAME + '\u2502' + R;
  const sub = 'high-performance proxy scraper';
  const credit = 'by: Raphal';
  const BOX = inner + 2;
  const out = [''];
  out.push(FRAME + '\u256d\u2500\u2524' + R + PINK + LABEL + R + FRAME + '\u251c' + '\u2500'.repeat(k) + '\u256e' + R);
  out.push(edge + ' '.repeat(inner) + edge);
  for (let y = 0; y < H; y++) out.push(edge + ' '.repeat(padX) + paint(body[y], y) + ' '.repeat(padX) + edge);
  out.push(edge + ' '.repeat(inner) + edge);
  out.push(edge + ' '.repeat(padX) + INDIGO + sub + R + ' '.repeat(inner - padX * 2 - sub.length) + ' '.repeat(padX) + edge);
  out.push(FRAME + '\u2570' + '\u2500'.repeat(inner) + '\u256f' + R);
  out.push(PINK + ' '.repeat(Math.max(0, BOX - credit.length)) + credit + R);
  out.push('');
  process.stdout.write(out.join('\n') + '\n');
})();


fs.unlink(FICHIER_PROXY, (err) => {
    try { fs.rmSync(FICHIER_ERREUR, { force: true }); } catch (e) {}
    demarrerCompteur();
    process.argv = process.argv.slice(0, 2); // nettoyer.js lit argv[2] : neutralise -> ecrit 'proxy.txt' (redirige)
    const familles = [
      ...(TYPES_HTTP.length ? [{ nom: "http", dossier: path.join(__dirname, "proxbypass", "http") }] : []),
      ...(TYPES_SOCKS.length ? [{ nom: "socks", dossier: path.join(__dirname, "proxbypass", "socks") }] : []),
    ];
    for (const famille of familles) {
      const bypasses = fs.readdirSync(famille.dossier).filter((file) => file.endsWith(".js"));
      for (const file of bypasses) {
        const bypassname = `${famille.nom}/${file.replace(/\.js$/, "")}`;
        try {
          contexteSource.run({ famille: famille.nom }, () => require(path.join(famille.dossier, file)));
          modulesCharges++;
          console.log(`[${"INFO".green}] Loading ${bypassname}`);
        } catch (e) {
          console.log(`[${bypassname.toUpperCase().red}] module en échec au chargement : ${e.message}`);
        }
      }
    }
    dessinerEntete();
    // Fin du scan : quand plus aucun module n'a de travail en cours (remplace l'ancienne attente fixe
    // de 80 s de AntiDup), avec une limite de sécurité si un site ne répond jamais.
    process.on('beforeExit', () => terminer());
    setTimeout(() => { terminer(`limite de ${DUREE_MAX_MIN} min atteinte`); process.exit(0); }, DUREE_MAX_MIN * 60000).unref();
});
