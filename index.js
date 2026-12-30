// Alpine-scrape : programme complet en ligne de commande, qui regroupe tous les outils du dossier v3.
//
//   node index.js
//
// Menu -> écran de réglages de l'outil (mêmes réglages que dans le site local)
// -> lancement -> « revenir au menu » ou « quitter ».
//
// Les scripts des outils ne sont jamais modifiés sur le disque : les réglages écrits en dur dans
// un script (délai, requêtes simultanées, fichiers de sortie…) sont remplacés en mémoire, pour ce
// lancement seulement (mode interne « --executer »). Les derniers réglages choisis sont gardés
// dans index_reglages.json et proposés au prochain lancement.

'use strict';
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const Module = require('module');
const { spawn } = require('child_process');
const Protocoles = require('./assets/protocols');
const FormatProxy = require('./assets/format_proxy');
require('colors');

const DIR = __dirname;
const FICHIER_REGLAGES = path.join(DIR, 'index_reglages.json');

// =====================================================================================
// Mode interne : exécute un script de v3 avec certains réglages remplacés en mémoire.
//   node index.js --executer <script> <remplacements en base64 JSON> [arguments du script…]
// =====================================================================================
function remplacer(src, r, script) {
  const echap = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let motif, par;
  if (r.type === 'nombre') {
    motif = new RegExp(`(\\bconst\\s+${echap(r.nom)}\\s*=\\s*)[^;]*;`);
    par = `$1${Number(r.valeur)};`;
  } else if (r.type === 'texte') {
    motif = new RegExp(`(\\bconst\\s+${echap(r.nom)}\\s*=\\s*)(['"])[^'"]*\\2`);
    par = `$1${JSON.stringify(String(r.valeur)).replace(/\$/g, '$$$$')}`;
  } else {
    motif = new RegExp(echap(r.cherche));
    par = String(r.par).replace(/\$/g, '$$$$');
  }
  if (!motif.test(src)) throw new Error(`réglage « ${r.nom || r.cherche} » introuvable dans ${script}`);
  return src.replace(motif, par);
}

function executer() {
  const [, , , script, code, ...args] = process.argv;
  const fichier = path.join(DIR, script);
  try {
    let src = fs.readFileSync(fichier, 'utf8').replace(/^#!.*/, '');
    for (const r of JSON.parse(Buffer.from(code, 'base64').toString('utf8'))) src = remplacer(src, r, script);
    process.argv = [process.argv[0], fichier, ...args];
    const m = new Module(fichier, null);
    m.filename = fichier;
    m.paths = Module._nodeModulePaths(path.dirname(fichier));
    Module._cache[fichier] = m;
    process.mainModule = m;
    m._compile(src, fichier);
  } catch (e) {
    console.error(`Lancement impossible : ${e.message}`);
    process.exit(1);
  }
}

// =====================================================================================
// Bannière (même logo que main.js)
// =====================================================================================
function banniere() {
  const COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR;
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
  return out.join('\n') + '\n';
}

function ecran(titre, description) {
  console.clear();
  process.stdout.write(banniere());
  if (titre) {
    console.log(`\n  ${titre.bold.cyan}`);
    if (description) console.log(`  ${description.gray}`);
  }
  console.log('');
}

// =====================================================================================
// Saisie
// =====================================================================================
function demander(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.on('SIGINT', () => { rl.close(); quitter(); });
    rl.question(question, (rep) => { rl.close(); resolve(rep.trim()); });
  });
}

async function pause(message = 'Appuie sur Entrée pour continuer…') {
  await demander(`  ${message.gray} `);
}

function quitter() {
  console.log('\n  À bientôt !\n'.cyan);
  process.exit(0);
}

// =====================================================================================
// Fichiers
// =====================================================================================
function compterLignes(fichier) {
  try {
    const buf = fs.readFileSync(fichier);
    let n = 0, dansLigne = false;
    for (const b of buf) {
      if (b === 10) { if (dansLigne) n++; dansLigne = false; } else if (b !== 13 && b !== 32 && b !== 9) dansLigne = true;
    }
    return dansLigne ? n + 1 : n;
  } catch (e) { return -1; }
}

function listesTxt() {
  return fs.readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.txt') && fs.statSync(path.join(DIR, f)).isFile()).sort();
}

// Garde-fou final : quand l'utilisateur choisit ip:port, aucun script ni module
// source ne doit pouvoir laisser un préfixe dans le fichier résultat.
function garantirFormatSimple(nom, format) {
  if (format !== 'simple' || !nom) return;
  const fichier = path.join(DIR, nom);
  if (!fs.existsSync(fichier)) return;
  const lignes = fs.readFileSync(fichier, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const nettes = lignes.map((ligne) => {
    const p = FormatProxy.lire(ligne, 'http');
    return p ? FormatProxy.formater(p, p.type, 'simple') : ligne;
  });
  const uniques = [...new Set(nettes)];
  fs.writeFileSync(fichier, uniques.length ? uniques.join('\n') + '\n' : '', 'utf8');
}

// Nom de fichier .txt simple, sans chemin (même règle que le site).
function nomValide(brut) {
  let base = path.basename(String(brut || '').trim());
  if (!base || base === '.' || base === '..') return null;
  if (!base.toLowerCase().endsWith('.txt')) base += '.txt';
  if (base.length > 60 || !/^[A-Za-z0-9._-]+$/.test(base)) return null;
  return base;
}

const fmt = (n) => n.toLocaleString('fr-CH');
function infoFichier(nom) {
  const n = compterLignes(path.join(DIR, nom));
  return n < 0 ? '(absent)'.red : `(${fmt(n)} lignes)`.gray;
}

// =====================================================================================
// Pays
// =====================================================================================
const CODES_PAYS = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE ' +
  'GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP ' +
  'KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF ' +
  'NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN ' +
  'SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ' +
  'ZM ZW').split(' ');
let nomsPays = null;
try { nomsPays = new Intl.DisplayNames(['fr'], { type: 'region' }); } catch (e) { nomsPays = null; }
const nomPays = (c) => { try { return (nomsPays && nomsPays.of(c)) || c; } catch (e) { return c; } };
const sansAccent = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const PAYS = CODES_PAYS.map((code) => ({ code, nom: nomPays(code), cle: sansAccent(nomPays(code)) }));

function trouverPays(texte) {
  const t = sansAccent(texte);
  if (/^[a-z]{2}$/.test(t) && CODES_PAYS.includes(t.toUpperCase())) return { code: t.toUpperCase() };
  const exact = PAYS.find((p) => p.cle === t);
  if (exact) return { code: exact.code };
  const proches = PAYS.filter((p) => p.cle.includes(t));
  if (proches.length === 1) return { code: proches[0].code };
  return { erreur: proches.length ? `« ${texte} » est ambigu : ${proches.slice(0, 8).map((p) => `${p.nom} (${p.code})`).join(', ')}`
                                  : `pays inconnu : « ${texte} »` };
}
const decrirePays = (codes) => codes.length ? codes.map((c) => `${nomPays(c)} (${c})`).join(', ') : 'aucun'.red;

// =====================================================================================
// Réglages par défaut (lus dans les scripts quand ils y sont écrits en dur)
// =====================================================================================
function constante(fichier, nom) {
  try {
    const src = fs.readFileSync(path.join(DIR, fichier), 'utf8');
    const m = src.match(new RegExp(`\\bconst\\s+${nom}\\s*=\\s*([^;]+);`));
    if (!m) return undefined;
    const v = m[1].trim();
    if (/^(['"]).*\1$/.test(v)) return v.slice(1, -1);
    if (/^[0-9*+\s]+$/.test(v)) return v.split('+').reduce((s, t) => s + t.split('*').reduce((p, f) => p * Number(f), 1), 0);
  } catch (e) { /* script absent */ }
  return undefined;
}

const NIVEAUX = [
  { id: 'excellent', libelle: 'Excellent', aide: 'risque 0–9 : aucune liste noire, ni proxy connu ni hébergeur' },
  { id: 'bon', libelle: 'Bon', aide: '10–29 : hébergeur ou proxy connu, sans abus signalé' },
  { id: 'moyen', libelle: 'Moyen', aide: '30–59 : quelques signalements' },
  { id: 'mauvais', libelle: 'Mauvais', aide: '60–100 : abus répétés, Tor, listes d\'attaque' },
];
const METHODES = [
  { id: 'ipsum', libelle: 'IPsum', aide: 'liste noire locale, sans quota', locale: true },
  { id: 'firehol', libelle: 'FireHOL niveaux 1 à 3', aide: 'attaques, malwares', locale: true },
  { id: 'blocklistde', libelle: 'blocklist.de', aide: 'attaques des dernières 48 h', locale: true },
  { id: 'sfs', libelle: 'StopForumSpam', aide: 'spam sur 7 jours', locale: true },
  { id: 'tor', libelle: 'Sorties Tor', aide: '', locale: true },
  { id: 'datacenter', libelle: 'Hébergeurs', aide: 'IP chez un hébergeur (liste ou API)', locale: true },
  { id: 'ipapi', libelle: 'ip-api.com', aide: 'API, 1 500 IP/min ; proxy/VPN connu' },
  { id: 'proxycheck', libelle: 'proxycheck.io', aide: 'API, risque 0–100 (100/j sans clé, 1 000 avec)' },
  { id: 'abuseipdb', libelle: 'AbuseIPDB', aide: 'API, score d\'abus 0–100 (clé requise, 1 000/j)' },
  { id: 'ipapiis', libelle: 'ipapi.is', aide: 'API (clé requise, 1 000/j)' },
];
const POIDS = [
  { id: 'ipsum', libelle: 'IPsum', aide: 'points par liste noire où l\'IP figure', def: 18 },
  { id: 'firehol', libelle: 'FireHOL', aide: 'points par niveau', def: 15 },
  { id: 'blocklistde', libelle: 'blocklist.de', aide: '', def: 15 },
  { id: 'sfs', libelle: 'StopForumSpam', aide: '', def: 10 },
  { id: 'tor', libelle: 'Sorties Tor', aide: '', def: 30 },
  { id: 'datacenter', libelle: 'Hébergeurs', aide: '', def: 10 },
  { id: 'proxy', libelle: 'Proxy/VPN connu', aide: 'ip-api.com, proxycheck.io, ipapi.is', def: 15 },
  { id: 'abuser', libelle: 'Abuseur (ipapi.is)', aide: 'risque retenu si ipapi.is signale un abuseur', def: 60 },
];
const PLAFONDS = [
  { id: 'proxycheck', libelle: 'proxycheck.io', aide: 'max d\'IP envoyées par lancement', def: 1000 },
  { id: 'abuseipdb', libelle: 'AbuseIPDB', aide: 'max d\'IP envoyées par lancement', def: 1000 },
  { id: 'ipapiis', libelle: 'ipapi.is', aide: 'max d\'IP envoyées par lancement', def: 1000 },
];
const parDefaut = (liste) => Object.fromEntries(liste.map((p) => [p.id, p.def]));
const ms = (v, def) => (typeof v === 'number' ? v / 1000 : def);
const CHOIX_PROTOCOLES = [
  { id: 'http', libelle: 'HTTP' },
  { id: 'https', libelle: 'HTTPS' },
  { id: 'socks4', libelle: 'SOCKS4' },
  { id: 'socks5', libelle: 'SOCKS5' },
];
const paramProtocoles = () => ({
  cle: 'protocoles', libelle: 'Types de proxy', type: 'cases', choix: CHOIX_PROTOCOLES,
  def: Protocoles.ALL.slice(), min: 1, raccourcis: 'toutes',
  aide: 'un seul type, plusieurs, ou les quatre',
});

// Paramètres de chaque outil. type : entree | sortie | nombre | pays | cases | valeurs | choix
const OUTILS = [
  {
    id: 'scrape', titre: 'Proxy Scraper [own computer]', resume: 'Récupère les proxys de proxbypass depuis ce PC', commande: 'node main.js',
    description: 'Lance tous les modules de proxbypass, compte en temps réel, retire les doublons à la fin.',
    params: () => [
      { cle: 'connexions', libelle: 'Connexions simultanées', type: 'nombre', min: 0, max: 1000, def: 0,
        aide: 'pour le scrape ; 0 = sans limite' },
      { cle: 'sortie', libelle: 'Fichier de sortie', type: 'sortie', def: 'proxy.txt',
        aide: 'remplacé au démarrage du scan' },
    ],
  },
  {
    id: 'scrape_proxy', titre: 'Proxy Scraper [via proxy]', resume: 'Même scrape, les sources publiques passant par tes proxys (l\'API reste en direct)',
    commande: 'node mainV2.js',
    description: 'Filtre une liste de proxys (pays, latence), puis fait passer les requêtes vers les sources publiques par l\'un d\'eux. Les demandes à l\'API Alpine partent en direct, avec ton IP.',
    params: () => [
      { cle: 'entree', libelle: 'Proxys à utiliser (entrée)', type: 'entree', def: 'good.txt',
        aide: 'proxys par lesquels passe le scrape' },
      { cle: 'pays', libelle: 'Pays des proxys', type: 'pays', def: [], tous: true },
      { cle: 'latence', libelle: 'Latence max', type: 'nombre', unite: 'ms', min: 0, max: 600000, def: 5000,
        aide: '0 = pas de test, tous gardés' },
      { cle: 'simultanees', libelle: 'Tests simultanés', type: 'nombre', min: 1, max: 1000, def: 200,
        aide: 'pour le test de latence' },
      { cle: 'connexions', libelle: 'Connexions simultanées', type: 'nombre', min: 1, max: 1000,
        def: constante('mainV2.js', 'MAX_HTTP') || 40, aide: 'pour le scrape' },
      { cle: 'sortie', libelle: 'Fichier de sortie', type: 'sortie', def: 'proxy.txt',
        aide: 'remplacé au démarrage du scan' },
    ],
  },
  {
    id: 'checker_local', titre: 'Local Checker [own computer]', resume: 'Teste si les proxys répondent, depuis ce PC', commande: 'node checkeers.js',
    description: 'Teste chaque proxy via google.com ; les connexions partent de ce PC.',
    params: () => [
      { cle: 'entree', libelle: 'Fichier d\'entrée', type: 'entree', def: 'proxy.txt' },
      { cle: 'delai', libelle: 'Délai max par proxy', type: 'nombre', unite: 's', min: 0.5, max: 600, decimal: true,
        def: ms(constante('checkeers.js', 'MAX_TIMEOUT'), 25) },
      { cle: 'simultanees', libelle: 'Scans simultanés (max)', type: 'nombre', min: 1, max: 100000,
        def: constante('checkeers.js', 'MAX_CONCURRENT_REQUESTS') || 500, aide: 'proxys testés en même temps' },
      { cle: 'sortie', libelle: 'Fichier de sortie (proxys OK)', type: 'sortie',
        def: constante('checkeers.js', 'GOOD_FILE') || 'good.txt' },
    ],
  },
  {
    id: 'checker_api', titre: 'API Checker [own computer]', resume: 'Teste si les proxys répondent, via une API publique', commande: 'node checker_ipapi.js',
    description: 'Qualifie chaque proxy via ipcheckerapi.com : IP de sortie, pays, proxy/hébergeur, listes noires.',
    params: () => [
      { cle: 'entree', libelle: 'Fichier d\'entrée', type: 'entree', def: 'proxy.txt' },
      { cle: 'delai', libelle: 'Délai max par proxy', type: 'nombre', unite: 's', min: 0.5, max: 600, decimal: true,
        def: ms(constante('checker_ipapi.js', 'MAX_TIMEOUT'), 60) },
      { cle: 'simultanees', libelle: 'Scans simultanés (max)', type: 'nombre', min: 1, max: 100000,
        def: constante('checker_ipapi.js', 'MAX_CONCURRENT_REQUESTS') || 50,
        aide: 'modéré conseillé : une seule API derrière' },
      { cle: 'sortie', libelle: 'Fichier de sortie (proxys OK)', type: 'sortie',
        def: constante('checker_ipapi.js', 'GOOD_FILE') || 'good_ipapi.txt' },
      { cle: 'details', libelle: 'Fichier de sortie (détails)', type: 'sortie',
        def: constante('checker_ipapi.js', 'DETAILS_FILE') || 'good_ipapi_details.txt' },
    ],
  },
  // Checkers V2 : chaque proxy est testé EN PASSANT PAR une liste de relais (réglages de mainV2.js).
  ...[['checker_local_v2', 'Local Checker [via proxy]', 'checkeersV2.js', 'Teste les proxys à travers tes proxys relais',
       'Chaque relais teste sa part de la liste via google.com ; un échec est relancé via un relais d\'un autre pays.', 10, 200, 'good_v2.txt'],
      ['checker_api_v2', 'API Checker [via proxy]', 'checker_ipapiV2.js', 'Qualifie les proxys à travers tes proxys relais',
       'Comme API Checker, à travers les relais ; l\'API voit l\'IP de sortie du proxy testé.', 15, 100, 'good_ipapi_v2.txt'],
  ].map(([id, titre, script, resume, description, delaiDef, simDef, sortieDef]) => ({
    id, titre, resume, description, commande: `node ${script}`, script,
    params: () => [
      { cle: 'entree', libelle: 'Proxys à tester (entrée)', type: 'entree', def: 'proxy.txt' },
      { cle: 'relais', libelle: 'Proxys relais', type: 'entree', def: 'good.txt', aide: 'proxys par lesquels passent les tests' },
      { cle: 'pays', libelle: 'Pays des relais', type: 'pays', def: [], tous: true },
      { cle: 'latence', libelle: 'Latence max des relais', type: 'nombre', unite: 'ms', min: 0, max: 600000, def: 5000,
        aide: '0 = pas de test de latence' },
      { cle: 'tests', libelle: 'Tests de relais simultanés', type: 'nombre', min: 1, max: 1000, def: 200 },
      { cle: 'delai', libelle: 'Délai max par tentative', type: 'nombre', unite: 's', min: 0.5, max: 600, decimal: true,
        def: ms(constante(script, 'MAX_TIMEOUT'), delaiDef) },
      { cle: 'simultanees', libelle: 'Scans simultanés (max)', type: 'nombre', min: 1, max: 100000,
        def: constante(script, 'MAX_CONCURRENT_REQUESTS') || simDef, aide: 'modéré conseillé : les relais gratuits saturent vite' },
      { cle: 'essais', libelle: 'Tentatives max par proxy', type: 'nombre', min: 1, max: 10,
        def: constante(script, 'MAX_ESSAIS') || 3, aide: 'chaque nouvelle tentative via un relais d\'un autre pays' },
      { cle: 'sortie', libelle: 'Fichier de sortie (proxys OK)', type: 'sortie', def: constante(script, 'GOOD_FILE') || sortieDef },
      ...(id === 'checker_api_v2' ? [{ cle: 'details', libelle: 'Fichier de sortie (détails)', type: 'sortie',
        def: constante(script, 'DETAILS_FILE') || 'good_ipapi_v2_details.txt' }] : []),
    ],
  })),
  {
    id: 'pays', titre: 'Country Filter', resume: 'Garde seulement les proxys des pays choisis', commande: 'node ip_filter.js country',
    description: 'Ne garde que les proxys des pays choisis (base locale DB-IP, ip-api.com en secours).',
    params: () => [
      { cle: 'entree', libelle: 'Fichier d\'entrée', type: 'entree', def: 'proxy.txt' },
      { cle: 'pays', libelle: 'Pays gardés', type: 'pays', def: [] },
      { cle: 'sortie', libelle: 'Fichier de sortie', type: 'sortie', def: 'filtre_pays.txt' },
    ],
  },
  {
    id: 'reputation', titre: 'Reputation Filter', resume: 'Garde seulement les proxys à bonne réputation IP', commande: 'node ip_filter.js reputation',
    description: 'Ne garde que les proxys des niveaux choisis : listes noires locales, ip-api.com, puis score par IP.',
    params: () => [
      { cle: 'entree', libelle: 'Fichier d\'entrée', type: 'entree', def: 'proxy.txt' },
      { cle: 'niveaux', libelle: 'Niveaux gardés', type: 'cases', choix: NIVEAUX, def: ['excellent', 'bon'], min: 1 },
      { cle: 'methodes', libelle: 'Méthodes utilisées', type: 'cases', choix: METHODES, def: METHODES.map((m) => m.id),
        min: 1, raccourcis: true },
      { cle: 'poids', libelle: 'Points de risque', type: 'valeurs', liste: POIDS, min: 0, max: 100, def: parDefaut(POIDS) },
      { cle: 'plafonds', libelle: 'Plafonds des API', type: 'valeurs', liste: PLAFONDS, min: 0, max: 1000,
        def: parDefaut(PLAFONDS) },
      { cle: 'sortie', libelle: 'Fichier de sortie', type: 'sortie', def: 'filtre_reputation.txt' },
    ],
  },
  {
    id: 'antidup', titre: 'Duplicate Cleaner', resume: "Compte et supprime les doublons d'une liste", commande: 'assets/AntiDup.js',
    description: 'Compte puis supprime les lignes en double d\'une liste.',
    params: () => [
      { cle: 'entree', libelle: 'Fichier d\'entrée', type: 'entree', def: 'proxy.txt' },
      { cle: 'mode', libelle: 'Action', type: 'choix', def: 'supprimer',
        choix: [{ id: 'supprimer', libelle: 'Supprimer les doublons' }, { id: 'verifier', libelle: 'Vérifier seulement' }] },
      { cle: 'sortie', libelle: 'Fichier de sortie', type: 'sortie', def: '', vide: '(le fichier d\'entrée lui-même)' },
    ],
  },
  {
    id: 'ports', titre: 'Port Ranking', resume: 'Classe les ports les plus utilisés par les proxys', commande: 'node tools/portranking.js',
    description: 'Classe les ports par nombre de proxys qui les utilisent.',
    params: () => [
      { cle: 'entree', libelle: 'Fichier d\'entrée', type: 'entree', def: 'proxy.txt' },
      { cle: 'affiches', libelle: 'Ports affichés à l\'écran', type: 'nombre', min: 0, max: 100000, def: 30,
        aide: '0 = tous ; le fichier de sortie contient toujours tout' },
      { cle: 'sortie', libelle: 'Fichier de sortie', type: 'sortie', def: 'classement_ports.txt' },
    ],
  },
];
// Le choix du type s'applique a absolument tous les outils, pas seulement au scrape.
for (const outil of OUTILS) {
  const paramsOrigine = outil.params;
  outil.params = () => [paramProtocoles(), ...paramsOrigine()];
}
const OUTILS_AVEC_FORMAT = new Set(['scrape', 'scrape_proxy', 'checker_local', 'checker_local_v2', 'checker_api', 'checker_api_v2']);
const paramFormatSortie = () => ({ cle: 'format', libelle: 'Format du fichier résultat', type: 'choix', def: 'simple',
  choix: [{ id: 'simple', libelle: 'ip:port' }, { id: 'protocole', libelle: 'protocole://ip:port' },
    { id: 'urllib3', libelle: 'urllib3 (schéma exact)' }],
  aide: 'les checkers acceptent les trois formats' });
for (const outil of OUTILS) {
  if (!OUTILS_AVEC_FORMAT.has(outil.id)) continue;
  const paramsOrigine = outil.params;
  outil.params = () => [...paramsOrigine(), paramFormatSortie()];
}
// Ordre du menu : chaque outil [own computer] est suivi de sa version [via proxy].
const ORDRE_MENU = ['scrape', 'scrape_proxy', 'checker_local', 'checker_local_v2', 'checker_api', 'checker_api_v2'];
const rangMenu = (o) => { const i = ORDRE_MENU.indexOf(o.id); return i < 0 ? ORDRE_MENU.length + OUTILS.indexOf(o) : i; };
OUTILS.sort((a, b) => rangMenu(a) - rangMenu(b));

// =====================================================================================
// Mémoire des réglages
// =====================================================================================
let memoire = {};
try { memoire = JSON.parse(fs.readFileSync(FICHIER_REGLAGES, 'utf8')) || {}; } catch (e) { memoire = {}; }

function valeurValide(p, v) {
  if (v === undefined || v === null) return false;
  switch (p.type) {
    case 'entree': return typeof v === 'string' && !!nomValide(v);
    case 'sortie': return typeof v === 'string' && (v === '' ? p.vide !== undefined : !!nomValide(v));
    case 'nombre': return typeof v === 'number' && v >= p.min && v <= p.max;
    case 'pays': return Array.isArray(v) && v.every((c) => CODES_PAYS.includes(c));
    case 'cases': return Array.isArray(v) && v.length >= (p.min || 0) && v.every((x) => p.choix.some((c) => c.id === x));
    case 'valeurs': return v && typeof v === 'object' && p.liste.every((l) => Number.isInteger(v[l.id]) && v[l.id] >= p.min && v[l.id] <= p.max);
    case 'choix': return p.choix.some((c) => c.id === v);
    default: return false;
  }
}
const copie = (v) => JSON.parse(JSON.stringify(v));

function reglagesDe(outil) {
  const params = outil.params();
  const enregistres = memoire[outil.id] || {};
  const r = {};
  for (const p of params) r[p.cle] = valeurValide(p, enregistres[p.cle]) ? copie(enregistres[p.cle]) : copie(p.def);
  return { params, r };
}

function enregistrer(outil, r) {
  memoire[outil.id] = r;
  try { fs.writeFileSync(FICHIER_REGLAGES, JSON.stringify(memoire, null, 2) + '\n'); } catch (e) { /* non bloquant */ }
}

// =====================================================================================
// Affichage et modification d'un réglage
// =====================================================================================
function afficherValeur(p, v) {
  switch (p.type) {
    case 'entree': return `${v.bold} ${infoFichier(v)}`;
    case 'sortie': return v === '' ? p.vide.gray : `${v.bold}${fs.existsSync(path.join(DIR, v)) ? ' (existe déjà, sera remplacé)'.yellow : ''}`;
    case 'nombre': return `${String(v).replace('.', ',').bold}${p.unite ? ' ' + p.unite : ''}`;
    case 'pays': return !v.length && p.tous ? 'tous les pays'.bold : decrirePays(v);
    case 'cases': return v.length === p.choix.length && p.choix.length > 4 ? 'toutes'.bold
      : v.map((id) => p.choix.find((c) => c.id === id).libelle).join(', ') || 'aucune'.red;
    case 'valeurs': {
      const modifies = p.liste.filter((l) => v[l.id] !== l.def).length;
      return modifies ? `${modifies} modifié(s)`.yellow : 'par défaut';
    }
    case 'choix': return p.choix.find((c) => c.id === v).libelle.bold;
    default: return String(v);
  }
}

async function modifier(outil, p, r) {
  const v = r[p.cle];
  if (p.type === 'entree') {
    const fichiers = listesTxt();
    console.log(`\n  ${'Listes du dossier v3 :'.cyan}`);
    fichiers.forEach((f, i) => console.log(`   ${String(i + 1).padStart(2).yellow}  ${f} ${infoFichier(f)}`));
    const rep = await demander(`\n  Numéro ou nom du fichier (Entrée = garder ${v}) : `);
    if (!rep) return;
    const nom = /^\d+$/.test(rep) ? fichiers[Number(rep) - 1] : nomValide(rep);
    if (!nom || !fs.existsSync(path.join(DIR, nom))) { await pause(`Fichier introuvable : ${rep}.`); return; }
    r[p.cle] = nom;
  } else if (p.type === 'sortie') {
    const aide = p.vide !== undefined ? ' (- = ' + p.vide.replace(/[()]/g, '') + ')' : '';
    const rep = await demander(`\n  Nom du fichier de sortie${aide} (Entrée = garder) : `);
    if (!rep) return;
    if (rep === '-' && p.vide !== undefined) { r[p.cle] = ''; return; }
    const nom = nomValide(rep);
    if (!nom) { await pause('Nom invalide : lettres, chiffres, point, tiret et _ seulement, 60 caractères au plus.'); return; }
    r[p.cle] = nom;
  } else if (p.type === 'nombre') {
    const rep = await demander(`\n  ${p.libelle} (${String(p.min).replace('.', ',')} à ${fmt(p.max)}${p.unite ? ' ' + p.unite : ''}, Entrée = garder) : `);
    if (!rep) return;
    const n = Number(rep.replace(',', '.').replace(/\s/g, ''));
    if (!Number.isFinite(n) || n < p.min || n > p.max || (!p.decimal && !Number.isInteger(n))) {
      await pause(`Valeur invalide : un nombre${p.decimal ? '' : ' entier'} entre ${p.min} et ${p.max}.`); return;
    }
    r[p.cle] = n;
  } else if (p.type === 'pays') {
    await modifierPays(r, p);
  } else if (p.type === 'cases') {
    await modifierCases(outil, p, r);
  } else if (p.type === 'valeurs') {
    await modifierValeurs(outil, p, r);
  } else if (p.type === 'choix') {
    const i = p.choix.findIndex((c) => c.id === v);
    r[p.cle] = p.choix[(i + 1) % p.choix.length].id;   // bascule entre les choix
  }
}

async function modifierPays(r, p) {
  for (;;) {
    ecran('Pays gardés', 'Codes ISO (FR, CH…) ou noms (France, Suisse…), séparés par des virgules.');
    console.log(`  Choisis : ${decrirePays(r[p.cle])}\n`);
    console.log(`  ${'Exemples'.cyan} :  ${'FR, CH, DE'.yellow} remplace la liste   ${'+ Italie'.yellow} ajoute   ${'- FR'.yellow} retire`);
    console.log(`              ${'? all'.yellow} cherche un pays   ${'0'.yellow} vide la liste   ${'Entrée'.yellow} termine\n`);
    const rep = await demander('  Pays : ');
    if (!rep) return;
    if (rep === '0') { r[p.cle] = []; continue; }
    if (rep.startsWith('?')) {
      const t = sansAccent(rep.slice(1));
      const res = PAYS.filter((x) => !t || x.cle.includes(t) || x.code.toLowerCase() === t).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      console.log('');
      for (let i = 0; i < res.length; i += 3) {
        console.log('  ' + res.slice(i, i + 3).map((x) => `${x.code.yellow} ${x.nom}`.padEnd(40)).join(''));
      }
      await pause();
      continue;
    }
    const mode = rep[0] === '+' ? 'ajout' : rep[0] === '-' ? 'retrait' : 'remplace';
    const textes = (mode === 'remplace' ? rep : rep.slice(1)).split(',').map((s) => s.trim()).filter(Boolean);
    const codes = [], erreurs = [];
    for (const t of textes) { const x = trouverPays(t); if (x.code) codes.push(x.code); else erreurs.push(x.erreur); }
    if (erreurs.length) { console.log(''); erreurs.forEach((e) => console.log(`  ${e}`.red)); await pause(); continue; }
    const actuel = new Set(mode === 'remplace' ? [] : r[p.cle]);
    for (const c of codes) mode === 'retrait' ? actuel.delete(c) : actuel.add(c);
    r[p.cle] = [...actuel].sort();
  }
}

async function modifierCases(outil, p, r) {
  for (;;) {
    ecran(p.libelle, 'Tape un ou plusieurs numéros (ex : 1 3) pour cocher ou décocher.');
    const sel = new Set(r[p.cle]);
    p.choix.forEach((c, i) => {
      const coche = sel.has(c.id) ? '[x]'.green : '[ ]'.gray;
      const aide = c.aide ? ` ${c.aide.gray}` : '';
      console.log(`   ${String(i + 1).padStart(2).yellow}  ${coche} ${c.libelle.padEnd(24)}${aide}`);
    });
    console.log('');
    const extra = p.raccourcis
      ? `${'T'.yellow} toutes   ${p.raccourcis === true ? `${'L'.yellow} listes locales seules (sans API)   ` : ''}`
      : '';
    console.log(`  ${extra}${'Entrée'.yellow} termine`);
    const rep = (await demander('\n  Choix : ')).toUpperCase();
    if (!rep) {
      if (sel.size < (p.min || 0)) { await pause(`Coche au moins ${p.min} élément.`); continue; }
      return;
    }
    if (p.raccourcis && rep === 'T') { r[p.cle] = p.choix.map((c) => c.id); continue; }
    if (p.raccourcis === true && rep === 'L') { r[p.cle] = p.choix.filter((c) => c.locale).map((c) => c.id); continue; }
    for (const n of rep.split(/[\s,]+/)) {
      const c = p.choix[Number(n) - 1];
      if (!c) continue;
      if (sel.has(c.id)) sel.delete(c.id); else sel.add(c.id);
    }
    r[p.cle] = p.choix.map((c) => c.id).filter((id) => sel.has(id));
  }
}

async function modifierValeurs(outil, p, r) {
  for (;;) {
    ecran(p.libelle, `Valeurs de ${p.min} à ${fmt(p.max)}. Numéro puis valeur (ex : 5 40), ${'D'} = tout par défaut.`);
    const v = r[p.cle];
    p.liste.forEach((l, i) => {
      const val = v[l.id] === l.def ? String(v[l.id]) : String(v[l.id]).yellow;
      console.log(`   ${String(i + 1).padStart(2).yellow}  ${l.libelle.padEnd(22)} ${val.padStart(5)}  ${('défaut ' + l.def + (l.aide ? ' — ' + l.aide : '')).gray}`);
    });
    console.log(`\n  ${'Entrée'.yellow} termine`);
    const rep = await demander('\n  Choix : ');
    if (!rep) return;
    if (rep.toUpperCase() === 'D') { r[p.cle] = copie(p.def); continue; }
    const m = rep.match(/^(\d+)\s*[ =:]\s*(\d+)$/);
    let i = m ? Number(m[1]) - 1 : (/^\d+$/.test(rep) ? Number(rep) - 1 : -1);
    const l = p.liste[i];
    if (!l) { await pause('Numéro inconnu.'); continue; }
    let val = m ? m[2] : await demander(`  ${l.libelle} (${p.min} à ${p.max}) : `);
    const n = Number(val);
    if (!Number.isInteger(n) || n < p.min || n > p.max) { await pause(`Valeur invalide : un entier entre ${p.min} et ${p.max}.`); continue; }
    v[l.id] = n;
  }
}

// =====================================================================================
// Lancement des outils
// =====================================================================================
let enfantActif = false;
process.on('SIGINT', () => { if (!enfantActif) quitter(); });   // pendant un outil, Ctrl+C l'arrête lui seul

function lancerNode(args, options = {}) {
  return new Promise((resolve) => {
    enfantActif = true;
    // stdin ignoré : les outils ne lisent jamais l'entrée (ils reçoivent leurs réglages
    // en arguments). Partager stdin avec un outil le ferait hériter du pipe déjà lu par
    // le menu (readline), ce qui bloque certains require (ex: Playwright) côté console web.
    const enfant = spawn(process.execPath, args, {
      cwd: DIR,
      stdio: options.stdio || ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, ...(options.env || {}) },
    });
    if (options.surSortie) {
      let reste = '';
      enfant.stdout.on('data', (d) => {
        const lignes = (reste + d.toString('utf8')).split(/\r?\n/);
        reste = lignes.pop();
        lignes.forEach(options.surSortie);
      });
      enfant.stdout.on('end', () => { if (reste) options.surSortie(reste); });
    }
    enfant.on('error', (e) => { enfantActif = false; console.log(`\n  Lancement impossible : ${e.message}`.red); resolve(1); });
    enfant.on('close', (code) => { enfantActif = false; resolve(code === null ? 1 : code); });
  });
}

const executerAvec = (script, remplacements, args) =>
  [__filename, '--executer', script, Buffer.from(JSON.stringify(remplacements)).toString('base64'), ...args];

function verifier(outil, r) {
  const pb = [];
  if (r.entree !== undefined) {
    const n = compterLignes(path.join(DIR, r.entree));
    if (n < 0) pb.push(`Fichier d'entrée introuvable : ${r.entree}`);
    else if (n === 0) pb.push(`Le fichier d'entrée ${r.entree} est vide.`);
  }
  const sorties = ['sortie', 'details'].map((k) => r[k]).filter(Boolean);
  if (r.entree && outil.id !== 'antidup' && sorties.some((s) => s.toLowerCase() === r.entree.toLowerCase())) {
    pb.push('Le fichier de sortie doit porter un autre nom que le fichier d\'entrée.');
  }
  if (r.sortie && r.details && r.sortie.toLowerCase() === r.details.toLowerCase()) {
    pb.push('Les deux fichiers de sortie doivent porter des noms différents.');
  }
  if (outil.id === 'pays' && !r.pays.length) pb.push('Choisis au moins un pays (réglage « Pays gardés »).');
  if (r.relais !== undefined) {
    const n = compterLignes(path.join(DIR, r.relais));
    if (n < 0) pb.push(`Liste de relais introuvable : ${r.relais}`);
    else if (n === 0) pb.push(`La liste de relais ${r.relais} est vide.`);
    if (sorties.some((s) => s.toLowerCase() === r.relais.toLowerCase())) {
      pb.push('Le fichier de sortie doit porter un autre nom que la liste de relais.');
    }
  }
  return pb;
}

async function lancer(outil, r) {
  const debut = Date.now();
  let code = 0;
  const types = Protocoles.selection(r.protocoles);
  const environnement = {
    PROXY_TYPES: types.join(','),
    PROXY_OUTPUT_FORMAT: r.format || 'simple',
    SOCKS_TYPE: types.filter((t) => t === 'socks4' || t === 'socks5').length === 1
      ? types.find((t) => t === 'socks4' || t === 'socks5') : '',
  };
  const lancerSelection = (args, options = {}) =>
    lancerNode(args, { ...options, env: { ...(options.env || {}), ...environnement } });
  const titre = () => console.log(`\n  ${'▶'.green} ${outil.titre.bold}  ${outil.commande.gray}\n`);

  if (outil.id === 'scrape' || outil.id === 'scrape_proxy') {
    const n = compterLignes(path.join(DIR, r.sortie));
    if (n > 0) {
      const rep = await demander(`  ${r.sortie} contient ${fmt(n)} lignes et sera remplacé. Continuer ? (o/N) `);
      if (!/^o(ui)?$/i.test(rep)) return null;
    }
    code = await lancerSelection(outil.id === 'scrape' ? ['main.js', r.sortie, String(r.connexions), types.join(',')]
      // mainV2.js <entrée> <latence ms | non> <pays | ALL> <sortie> <tests simultanés> <connexions du scrape>
      : ['mainV2.js', r.entree, r.latence ? String(r.latence) : 'non', r.pays.length ? r.pays.join(',') : 'ALL',
         r.sortie, String(r.simultanees), String(r.connexions), types.join(',')]);
  } else if (outil.id === 'checker_local' || outil.id === 'checker_api') {
    const script = outil.id === 'checker_local' ? 'checkeers.js' : 'checker_ipapi.js';
    const remp = [
      { type: 'nombre', nom: 'MAX_TIMEOUT', valeur: Math.round(r.delai * 1000) },
      { type: 'nombre', nom: 'MAX_CONCURRENT_REQUESTS', valeur: r.simultanees },
      { type: 'texte', nom: 'GOOD_FILE', valeur: r.sortie },
    ];
    if (r.details) remp.push({ type: 'texte', nom: 'DETAILS_FILE', valeur: r.details });
    titre();
    code = await lancerSelection(executerAvec(script, remp, [r.entree]));
    if (fs.existsSync(path.join(DIR, r.sortie))) console.log(`\n  Proxys OK : ${r.sortie} ${infoFichier(r.sortie)}`);
  } else if (outil.id === 'checker_local_v2' || outil.id === 'checker_api_v2') {
    const remp = [
      { type: 'nombre', nom: 'MAX_TIMEOUT', valeur: Math.round(r.delai * 1000) },
      { type: 'nombre', nom: 'MAX_CONCURRENT_REQUESTS', valeur: r.simultanees },
      { type: 'nombre', nom: 'MAX_ESSAIS', valeur: r.essais },
      { type: 'texte', nom: 'GOOD_FILE', valeur: r.sortie },
    ];
    if (r.details) remp.push({ type: 'texte', nom: 'DETAILS_FILE', valeur: r.details });
    titre();
    // <à tester> <relais> <latence ms | non> <pays | ALL> <tests de relais simultanés>
    code = await lancerSelection(executerAvec(outil.script, remp, [r.entree, r.relais, r.latence ? String(r.latence) : 'non',
      r.pays.length ? r.pays.join(',') : 'ALL', String(r.tests)]));
    if (fs.existsSync(path.join(DIR, r.sortie))) console.log(`\n  Proxys OK : ${r.sortie} ${infoFichier(r.sortie)}`);
  } else if (outil.id === 'pays') {
    titre();
    code = await lancerSelection(['ip_filter.js', 'country', r.entree, '--countries', r.pays.join(','), '--out', r.sortie]);
  } else if (outil.id === 'reputation') {
    titre();
    code = await lancerSelection(['ip_filter.js', 'reputation', r.entree,
      '--levels', r.niveaux.join(','),
      '--sources', r.methodes.join(','),
      '--weights', POIDS.map((p) => `${p.id}=${r.poids[p.id]}`).join(','),
      '--limits', PLAFONDS.map((p) => `${p.id}=${r.plafonds[p.id]}`).join(','),
      '--out', r.sortie]);
  } else if (outil.id === 'antidup') {
    titre();
    code = await antiDupli(r);
  } else if (outil.id === 'ports') {
    titre();
    const lignes = [];
    let affichees = 0;
    code = await lancerSelection(
      executerAvec('tools/portranking.js', [{ cherche: "readFileSync('proxy.txt'", par: `readFileSync(${JSON.stringify(r.entree)}` }], []),
      { stdio: ['inherit', 'pipe', 'inherit'], surSortie: (l) => {
        lignes.push(l);
        const classement = /^\d+\. /.test(l);
        if (!classement || !r.affiches || affichees < r.affiches) { console.log('  ' + l); if (classement) affichees++; }
      } });
    const total = lignes.filter((l) => /^\d+\. /.test(l)).length;
    if (r.affiches && total > affichees) console.log(`  … et ${fmt(total - affichees)} autres ports (dans ${r.sortie})`.gray);
    if (code === 0) {
      fs.writeFileSync(path.join(DIR, r.sortie), lignes.join('\n') + '\n');
      console.log(`\n  Classement complet (${fmt(total)} ports) : ${r.sortie}`);
    }
  }
  if (OUTILS_AVEC_FORMAT.has(outil.id)) garantirFormatSimple(r.sortie, r.format || 'simple');
  return { code, duree: Math.round((Date.now() - debut) / 1000) };
}

// Anti dupli : l'outil du dossier v3 (assets/AntiDup.js), sans son attente de 80 s (prévue pour main.js).
async function antiDupli(r) {
  const source = path.join(DIR, r.entree);
  const types = Protocoles.selection(r.protocoles);
  const lignes = fs.readFileSync(source, 'utf8').split(/\r?\n/)
    .flatMap((ligne) => Protocoles.developperLigne(ligne, types, types).map((p) => p.raw));
  const comptes = new Map();
  for (const l of lignes) comptes.set(l, (comptes.get(l) || 0) + 1);
  console.log(`  Lignes : ${fmt(lignes.length).cyan}   Uniques : ${fmt(comptes.size).green}   Doublons : ${fmt(lignes.length - comptes.size).yellow}`);
  const pires = [...comptes].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (pires.length) console.log(`  Les plus répétés : ${pires.map(([l, n]) => `${l} ×${n}`).join(', ')}`.gray);
  if (r.mode === 'verifier') return 0;

  const cible = r.sortie ? path.join(DIR, r.sortie) : source;
  fs.writeFileSync(cible, comptes.size ? [...comptes.keys()].join('\n') + '\n' : '', 'utf8');
  console.log(`\n  Résultat : ${path.basename(cible)} ${infoFichier(path.basename(cible))}`);
  return 0;
}

// =====================================================================================
// Écrans
// =====================================================================================
async function ecranOutil(outil) {
  const { params, r } = reglagesDe(outil);
  for (;;) {
    ecran(`${outil.titre}  ${outil.commande.gray}`, outil.description);
    params.forEach((p, i) => {
      const aide = p.aide ? `  ${p.aide.gray}` : '';
      console.log(`   ${String(i + 1).padStart(2).yellow}  ${p.libelle.padEnd(30)} ${afficherValeur(p, r[p.cle])}${aide}`);
    });
    console.log(`\n  ${'Entrée'.green.bold} lancer    ${('1–' + params.length).yellow} modifier un réglage    ${'D'.yellow} réglages par défaut    ${'R'.yellow} retour au menu`);
    const rep = (await demander('\n  Choix : ')).toUpperCase();
    if (rep === 'R') { enregistrer(outil, r); return; }
    if (rep === 'Q') { enregistrer(outil, r); quitter(); }
    if (rep === 'D') { for (const p of params) r[p.cle] = copie(p.def); continue; }
    if (/^\d+$/.test(rep)) {
      const p = params[Number(rep) - 1];
      if (p) await modifier(outil, p, r);
      continue;
    }
    if (rep !== '') continue;

    const pb = verifier(outil, r);
    if (pb.length) { console.log(''); pb.forEach((x) => console.log(`  ${x}`.red)); await pause(); continue; }
    enregistrer(outil, r);
    const res = await lancer(outil, r);
    if (!res) continue;   // lancement annulé
    console.log(`\n  ${res.code === 0 ? '✔ Terminé'.green : `✖ Terminé avec une erreur (code ${res.code})`.red} en ${res.duree} s`);
    return finOutil();
  }
}

async function finOutil() {
  for (;;) {
    console.log(`\n  ${'1'.yellow}  Revenir au menu`);
    console.log(`  ${'2'.yellow}  Quitter l'application`);
    const rep = await demander('\n  Choix : ');
    if (rep === '1') return;
    if (rep === '2' || rep.toUpperCase() === 'Q') quitter();
  }
}

async function demarrer() {
  process.title = 'Alpine-scrape';
  if (!fs.existsSync(path.join(DIR, 'node_modules'))) {
    console.log('Dossier node_modules absent : lance d\'abord « npm install » dans ce dossier.'.red);
  }
  for (;;) {
    ecran();
    console.log(`  ${'Menu'.bold.cyan}\n`);
    OUTILS.forEach((o, i) => console.log(`  ${String(i + 1).padStart(2).yellow}  ${o.titre.padEnd(29)} ${o.resume.gray}`));
    console.log(`\n   ${'Q'.yellow}  Quitter`);
    const rep = (await demander('\n  Choix : ')).toUpperCase();
    if (rep === 'Q' || rep === '0') quitter();
    const outil = OUTILS[Number(rep) - 1];
    if (outil) await ecranOutil(outil);
  }
}

// Démarrage (en fin de fichier : toutes les constantes ci-dessus sont alors définies).
if (process.argv[2] === '--executer') executer();
else demarrer().catch((e) => { console.error('Erreur : ' + e.message); process.exit(1); });
