'use strict';
// Demande les listes à l'API Alpine Proxy. Pseudo et clé : fichier .env à la racine du projet.
// Chaque script de proxbypass annonce sa méthode ; les demandes sont regroupées : si elles couvrent toutes les
// méthodes de l'offre, une seule demande « all » par type suffit (le quota est compté par requête).
const fs = require('fs');
const path = require('path');

const env = {};
try {
  for (const ligne of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split(/\r?\n/)) {
    const m = ligne.match(/^\s*(ALPINE_[A-Z]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2];
  }
} catch (e) { if (e.code !== 'ENOENT') console.error(`.env illisible : ${e.message}`); }

const lire = (nom) => process.env[nom] || env[nom] || '';
const SERVEUR = lire('ALPINE_URL') || 'https://proxy.alpine-makers.ch';
// HTTP : lignes ip:port (valables en http et https). SOCKS : protocole://ip:port.
const DEMANDES = { http: [['http', 1]], socks: [['socks4', 3], ['socks5', 3]] };
const EN_MEME_TEMPS = 4; // limite du serveur pour un compte
const attendus = { http: [], socks: [] };
let prevenu = false;
let offre = null;
let libres = EN_MEME_TEMPS;
const file = [];

// Trop de demandes d'un coup (429 avec une courte attente) : on patiente puis on recommence.
// Un quota horaire atteint annonce une longue attente : on ne réessaie pas.
async function demander(url, cle) {
  for (let essai = 1; ; essai++) {
    // Pas de « signal » ici : avec Node 20 il empêche le programme de se fermer. fetch a ses propres délais.
    const reponse = await fetch(url, { headers: { Authorization: `Bearer ${cle}` } });
    const attente = Number(reponse.headers.get('retry-after'));
    if (reponse.status !== 429 || !(attente > 0 && attente <= 60) || essai >= 8) return reponse;
    await reponse.arrayBuffer();
    await new Promise((r) => setTimeout(r, (attente + Math.random() * 5) * 1000));
  }
}

// Les méthodes de l'offre (cet appel ne coûte aucune requête). null : inconnues, le serveur tranchera.
function maOffre(user, cle) {
  if (!offre) {
    const url = new URL('/api/status', SERVEUR);
    url.search = new URLSearchParams({ user });
    offre = demander(url, cle).then(async (r) => (r.ok ? Object.keys((await r.json()).restant).filter((m) => m !== 'all') : null))
      .catch(() => null);
  }
  return offre;
}

async function recevoir(methode, type, format, user, cle) {
  if (libres > 0) libres--; else await new Promise((r) => file.push(r));
  try {
    const url = new URL('/api/api.php', SERVEUR);
    url.search = new URLSearchParams({ user, method: methode, type, format });
    // La clé voyage dans l'en-tête, pas dans l'adresse.
    const reponse = await demander(url, cle);
    const texte = await reponse.text();
    if (!reponse.ok) return console.log(`[${methode}/${type}] ${reponse.status} : ${texte.trim().slice(0, 200)}`);
    fs.appendFileSync('proxy.txt', texte.endsWith('\n') ? texte : `${texte}\n`);
    console.log(`[${methode}/${type}] ${texte.split('\n').filter(Boolean).length} proxys`);
  } catch (e) {
    console.log(`[${methode}/${type}] API injoignable : ${e.message}`);
  } finally {
    const suivant = file.shift();
    if (suivant) suivant(); else libres++;
  }
}

async function lancer(famille) {
  const voulues = attendus[famille].splice(0);
  const user = lire('ALPINE_USER');
  const cle = lire('ALPINE_KEY');
  if (!user || !cle) {
    if (!prevenu) console.log('Clé manquante : ajoute ALPINE_USER et ALPINE_KEY dans le fichier .env (voir README).');
    prevenu = true;
    return;
  }
  const permises = await maOffre(user, cle);
  let methodes = permises ? voulues.filter((m) => permises.includes(m)) : voulues;
  if (permises && permises.length && permises.every((m) => voulues.includes(m))) methodes = ['all'];
  for (const methode of methodes) {
    for (const [type, format] of DEMANDES[famille]) recevoir(methode, type, format, user, cle);
  }
}

module.exports = function (methode, famille) {
  if (!attendus[famille].length) setImmediate(lancer, famille);
  attendus[famille].push(methode);
};
