// Outils communs à checkeersV2.js et checker_ipapiV2.js : les proxys de la liste à tester sont
// vérifiés EN PASSANT PAR une liste de proxys « relais », avec les mêmes réglages que mainV2.js :
//   - relais filtrés par PAYS (géolocalisation hors ligne, ipdata/dbip-country-ipv4.csv)
//   - relais filtrés par LATENCE (test generate_204, même méthode que mainV2.js ; 'non' = pas de test)
//   - chaque relais reçoit sa PART exclusive de la liste à tester (tourniquet s'il y a moins de cibles)
//   - un test qui échoue est relancé via un relais d'un AUTRE pays (MAX_ESSAIS tentatives au total)
//
// Chaînage : PC -> relais (CONNECT ip:port de la cible) -> proxy testé -> site de test.
// Ce module n'a aucun effet au chargement (pas de redirection de fichiers ni de console).

'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const https = require('https');
require('colors');
const P = require('./protocols');
const SOCKS = require('./socks');

// https-proxy-agent : v5 (CommonJS) ou v7+ (ESM seulement) -> chargé par import() dynamique.
let HttpsProxyAgent = null;
const chargerAgent = () => (HttpsProxyAgent ? Promise.resolve() : import('https-proxy-agent').then((m) => {
  HttpsProxyAgent = m.HttpsProxyAgent || (m.default && (m.default.HttpsProxyAgent || m.default));
}));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const DIR = path.join(__dirname, '..');

// ---------------------------------------------------------------------------------------------
// Listes et pays (repris de mainV2.js)
// ---------------------------------------------------------------------------------------------
// Accepte les quatre protocoles. Une ancienne ligne ip:port est considérée HTTP
// pour rester compatible avec les anciennes listes de relais de v3.
function analyserProxys(contenu) {
  const map = new Map();
  for (const brute of contenu.split(/\r?\n/)) {
    const p = P.lireLigne(brute, 'http');
    if (!p || !/^(\d{1,3}\.){3}\d{1,3}$/.test(p.host)) continue;
    const auth = p.user ? `${encodeURIComponent(p.user)}:${encodeURIComponent(p.pass || '')}` : '';
    if (!map.has(p.raw)) map.set(p.raw, { ...p, ip: p.host, auth });
  }
  return [...map.values()];
}

let DB = null;
function ipToInt(ip) {
  const p = ip.split('.');
  if (p.length !== 4) return null;
  let r = 0;
  for (const x of p) { const o = Number(x); if (!(o >= 0 && o <= 255)) return null; r = r * 256 + o; }
  return r >>> 0;
}
function chargerDbPays() {
  if (DB) return DB;
  const lignes = fs.readFileSync(path.join(DIR, 'ipdata', 'dbip-country-ipv4.csv'), 'utf-8').split('\n');
  const starts = new Uint32Array(lignes.length), ends = new Uint32Array(lignes.length), cc = new Array(lignes.length);
  let n = 0;
  for (const ligne of lignes) {
    const v = ligne.split(',');
    if (v.length < 3) continue;
    const s = ipToInt(v[0]), e = ipToInt(v[1]);
    if (s == null || e == null) continue;
    starts[n] = s; ends[n] = e; cc[n] = v[2].trim().toUpperCase(); n++;
  }
  DB = { starts, ends, cc, n };
  return DB;
}
function paysDeIp(ip) {
  const db = chargerDbPays();
  const v = ipToInt(ip);
  if (v == null) return null;
  let lo = 0, hi = db.n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (v < db.starts[mid]) hi = mid - 1; else if (v > db.ends[mid]) lo = mid + 1; else return db.cc[mid];
  }
  return null;
}
function interpreterLatence(txt) {
  const t = (txt == null ? '' : String(txt)).trim().toLowerCase();
  if (!t) return null;
  if (/^(non|no|n|skip|sans|aucun|aucune|0|-)$/.test(t)) return { sansTest: true };
  const v = parseInt(t, 10);
  return Number.isFinite(v) && v > 0 ? { sansTest: false, maxMs: v } : null;
}
function parsePays(txt) {
  if (!txt) return ['ALL'];
  const t = String(txt).split(/[,\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!t.length || t.includes('ALL')) return ['ALL'];
  const codes = [...new Set(t.filter((s) => /^[A-Z]{2}$/.test(s)))];
  return codes.length ? codes : ['ALL'];
}

// ---------------------------------------------------------------------------------------------
// Test de latence des relais (même méthode que mainV2.js)
// ---------------------------------------------------------------------------------------------
function testerRelais(raw, timeoutMs) {
  const proxy = P.lireLigne(raw);
  if (P.estSocks(proxy)) {
    const t0 = Date.now();
    return SOCKS.requeteHttp(SOCKS.lireLigne(proxy.raw), 'https://www.gstatic.com/generate_204', {
      timeout: timeoutMs, enteteSeulement: true, entetes: { 'User-Agent': UA }
    }).then((r) => ({ ok: r.statut === 204 || r.statut === 200, ms: Date.now() - t0 }))
      .catch(() => ({ ok: false, ms: Date.now() - t0 }));
  }
  return new Promise((resolve) => {
    const t0 = Date.now();
    let fait = false, req;
    const done = (ok) => { if (!fait) { fait = true; clearTimeout(minuterie); if (req) req.destroy(); resolve({ ok, ms: Date.now() - t0 }); } };
    const minuterie = setTimeout(() => done(false), timeoutMs);
    try {
      const auth = proxy.user ? `${encodeURIComponent(proxy.user)}:${encodeURIComponent(proxy.pass || '')}@` : '';
      const schema = proxy.type === 'https' ? 'https' : 'http';
      const uri = `${schema}://${auth}${proxy.host}:${proxy.port}`;
      req = https.get('https://www.gstatic.com/generate_204',
        { agent: new HttpsProxyAgent(uri), timeout: timeoutMs, headers: { 'User-Agent': UA } },
        (res) => { const ok = res.statusCode === 204 || res.statusCode === 200; res.resume(); res.on('end', () => done(ok)); res.on('error', () => done(false)); });
      req.on('error', () => done(false));
      req.on('timeout', () => done(false));
    } catch (e) { done(false); }
  });
}
async function testerPoolRelais(candidats, maxMs, concurrence, onProgress) {
  const timeout = Math.min(Math.max(maxMs, 1500), 20000);
  const bons = [];
  let idx = 0, faits = 0;
  async function worker() {
    while (idx < candidats.length) {
      const c = candidats[idx++];
      const { ok, ms } = await testerRelais(c.raw, timeout);
      faits++;
      if (ok && ms <= maxMs) bons.push({ ...c, ms });
      if (onProgress) onProgress(faits, candidats.length, bons.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrence, candidats.length) || 1 }, worker));
  return bons.sort((a, b) => a.ms - b.ms);
}

// Beaucoup de proxys gratuits n'ouvrent un tunnel (CONNECT) que vers le port 443 : ils ne peuvent
// pas joindre un proxy testé qui écoute sur 8080, 3128… On garde seulement les relais qui acceptent
// un tunnel vers portquiz.net:8080 (service qui répond sur tous les ports) et y obtiennent une réponse HTTP.
function relaisPortLibre(relais, timeoutMs) {
  return new Promise((resolve) => {
    const ctx = { sockets: [] };
    let fait = false;
    const done = (ok) => {
      if (fait) return;
      fait = true;
      clearTimeout(minuterie);
      for (const s of ctx.sockets) { try { s.destroy(); } catch (e) { /* déjà fermé */ } }
      resolve(ok);
    };
    const minuterie = setTimeout(() => done(false), timeoutMs);
    tunnelVersCible(relais, { host: 'portquiz.net', port: 8080 }, ctx).then((sock) => {
      sock.on('data', (d) => done(/^HTTP\/1\.[01] \d{3}/.test(d.toString('latin1', 0, 16))));
      sock.on('error', () => done(false));
      sock.resume();
      sock.write('HEAD / HTTP/1.1\r\nHost: portquiz.net\r\nConnection: close\r\n\r\n');
    }).catch(() => done(false));
  });
}
async function filtrerPortLibre(relais, timeoutMs, concurrence, suivi = null) {
  const bons = [];
  let idx = 0, faits = 0;
  async function worker() {
    while (idx < relais.length) {
      const r = relais[idx++];
      if (await relaisPortLibre(r, timeoutMs)) bons.push(r);
      faits++;
      if (suivi) Object.assign(suivi, { faits, total: relais.length, valides: bons.length });
      if (process.stdout.isTTY) process.stdout.write(`[${'PORT'.cyan}] ${faits}/${relais.length}  valides: ${String(bons.length).green}   \r`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrence, relais.length) || 1 }, worker));
  if (process.stdout.isTTY) process.stdout.write('\n');
  return bons;
}

// Lit la liste des relais, filtre par pays puis par latence, et affiche chaque étape.
// `suivi` (facultatif) : objet mis à jour en direct pour l'en-tête fixe de la console
// (assets/entete_console.js) : phase, total, faits, valides.
async function preparerRelais(fichier, latence, paysTxt, concTest, suivi = null) {
  const chemin = path.resolve(fichier);
  if (!fs.existsSync(chemin)) throw new Error(`liste de relais introuvable : ${fichier}`);
  const tous = analyserProxys(fs.readFileSync(chemin, 'utf-8'));
  if (!tous.length) throw new Error(`aucun proxy valide dans ${fichier}`);
  const lat = interpreterLatence(latence) || { sansTest: false, maxMs: 5000 };
  const pays = parsePays(paysTxt);
  console.log(`[${'RELAIS'.cyan}] ${tous.length} proxys lus dans ${path.basename(fichier)}  |  ` +
    `${lat.sansTest ? 'latence non filtrée' : 'latence max ' + lat.maxMs + ' ms'}  |  pays ${pays.join(', ')}`);

  for (const p of tous) p.pays = paysDeIp(p.ip) || '??';
  let candidats = tous;
  if (!pays.includes('ALL')) {
    const set = new Set(pays);
    candidats = tous.filter((p) => set.has(p.pays));
    console.log(`[${'PAYS'.cyan}] ${candidats.length} relais dans ${pays.join(', ')} (sur ${tous.length})`);
    if (!candidats.length) throw new Error('aucun relais dans ces pays');
  }
  const conc = Math.min(Math.max(parseInt(concTest, 10) || 200, 1), 1000);
  await chargerAgent();
  let bons = candidats;
  if (lat.sansTest) {
    console.log(`[${'TEST'.yellow}] test de latence ignoré — ${candidats.length} relais gardés`);
  } else {
    console.log(`[${'TEST'.cyan}] test de latence de ${candidats.length} relais (max ${lat.maxMs} ms, ${conc} en parallèle)…`);
    if (suivi) Object.assign(suivi, { phase: 'Test des relais', total: candidats.length, faits: 0, valides: 0 });
    bons = await testerPoolRelais(candidats, lat.maxMs, conc, (faits, total, ok) => {
      if (suivi) Object.assign(suivi, { faits, total, valides: ok });
      if (process.stdout.isTTY) process.stdout.write(`[${'TEST'.cyan}] ${faits}/${total}  valides: ${String(ok).green}   \r`);
    });
    if (process.stdout.isTTY) process.stdout.write('\n');
    if (!bons.length) throw new Error(`aucun relais ne répond sous ${lat.maxMs} ms`);
    console.log(`[${'OK'.green}] ${bons.length} relais valides  |  plus rapide ${bons[0].ms} ms  |  plus lent ${bons[bons.length - 1].ms} ms`);
  }
  // Contrôle propre aux checkers V2 : le relais doit pouvoir joindre un port autre que 443.
  const delaiPort = lat.sansTest ? 8000 : Math.min(Math.max(lat.maxMs * 2, 3000), 20000);
  console.log(`[${'PORT'.cyan}] tunnel vers un port autre que 443 : test de ${bons.length} relais (max ${delaiPort} ms)…`);
  if (suivi) Object.assign(suivi, { phase: 'Contrôle des ports', total: bons.length, faits: 0, valides: 0 });
  const ouverts = await filtrerPortLibre(bons, delaiPort, conc, suivi);
  if (!ouverts.length) throw new Error('aucun relais n\'accepte de tunnel vers un port autre que 443');
  console.log(`[${'OK'.green}] ${ouverts.length} relais utilisables (${bons.length - ouverts.length} écartés : tunnel limité au port 443)`);
  return ouverts;
}

// ---------------------------------------------------------------------------------------------
// Chaînage : tunnel CONNECT à travers un proxy
// ---------------------------------------------------------------------------------------------
function connect(sock, hote, port, auth) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const fin = () => { sock.off('data', surDonnees); sock.off('error', surErreur); sock.off('close', surFermeture); };
    const surErreur = (e) => { fin(); reject(e); };
    const surFermeture = () => { fin(); reject(new Error('connexion fermée')); };
    const surDonnees = (d) => {
      buf = Buffer.concat([buf, d]);
      const i = buf.indexOf('\r\n\r\n');
      if (i < 0) { if (buf.length > 16384) { fin(); reject(new Error('réponse CONNECT invalide')); } return; }
      fin();
      sock.pause();
      const m = buf.slice(0, buf.indexOf('\r\n')).toString('latin1').match(/^HTTP\/1\.[01] (\d{3})/);
      if (!m || m[1] !== '200') return reject(new Error(`CONNECT refusé (${m ? m[1] : 'réponse invalide'})`));
      const reste = buf.slice(i + 4);
      if (reste.length) sock.unshift(reste);
      resolve(sock);
    };
    sock.on('data', surDonnees); sock.on('error', surErreur); sock.on('close', surFermeture);
    sock.resume();   // le socket peut sortir d'un CONNECT précédent, donc être en pause
    sock.write(`CONNECT ${hote}:${port} HTTP/1.1\r\nHost: ${hote}:${port}\r\n` +
      (auth ? `Proxy-Authorization: Basic ${Buffer.from(decodeURIComponent(auth)).toString('base64')}\r\n` : '') + '\r\n');
  });
}

// Ouvre PC -> relais -> cible (tunnel TCP vers le proxy testé). ctx.sockets reçoit les sockets à fermer.
function tunnelVersCible(relais, cible, ctx) {
  if (P.estSocks(relais)) {
    return SOCKS.connecter(SOCKS.lireLigne(relais.raw), cible.host, cible.port, { timeout: ctx.timeout || 15000 })
      .then((sock) => { ctx.sockets.push(sock); return sock; });
  }
  return new Promise((resolve, reject) => {
    const options = { host: relais.ip, port: relais.port };
    const securise = relais.type === 'https';
    const sock = securise ? tls.connect(options) : net.connect(options);
    ctx.sockets.push(sock);
    sock.once('error', reject);
    const evenement = securise ? 'secureConnect' : 'connect';
    sock.once(evenement, () => { sock.off('error', reject); connect(sock, cible.host, cible.port, relais.auth).then(resolve, reject); });
  });
}

// ---------------------------------------------------------------------------------------------
// Répartition et file de tests
// ---------------------------------------------------------------------------------------------
function melanger(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Teste toutes les cibles. Chaque relais reçoit sa part exclusive ; la file alterne entre les relais
// (les tests simultanés passent par des relais différents). Chaque tentative est coupée à maxTimeout ;
// en cas d'échec, nouvelle tentative via un relais d'un pays pas encore essayé (maxEssais au total).
// `suivi` (facultatif) : compteurs en direct pour l'en-tête fixe de la console.
async function testerViaRelais({ cibles, relais, maxTimeout, concurrence, maxEssais, essai, onBon, suivi = null }) {
  const R = melanger(relais);
  const parPays = new Map();
  for (const r of R) { if (!parPays.has(r.pays)) parPays.set(r.pays, []); parPays.get(r.pays).push(r); }
  // Parts exclusives : cible n° k -> relais n° (k mod R) ; la file est donc déjà entrelacée.
  const file = cibles.map((c, k) => ({ cible: c, relais: R[k % R.length] }));
  const parRelais = Math.ceil(cibles.length / R.length);
  console.log(`[${'PART'.cyan}] ${cibles.length} proxys à tester répartis sur ${R.length} relais` +
    ` (~${parRelais} par relais)  |  ${concurrence} tests simultanés  |  ${maxTimeout} ms max par tentative  |  ${maxEssais} tentatives max\n`);

  const autreRelais = (paysEssayes) => {
    const libres = [...parPays.keys()].filter((p) => !paysEssayes.has(p));
    const cles = libres.length ? libres : [...parPays.keys()];
    const liste = parPays.get(cles[Math.floor(Math.random() * cles.length)]);
    return liste[Math.floor(Math.random() * liste.length)];
  };

  const tentative = (cible, rel) => new Promise((resolve) => {
    const ctx = { sockets: [] };
    const t0 = Date.now();
    let fini = false;
    const finir = (res) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuterie);
      for (const s of ctx.sockets) { try { s.destroy(); } catch (e) { /* déjà fermé */ } }
      resolve(res);
    };
    const minuterie = setTimeout(() => finir({ ok: false, raison: `timeout (${maxTimeout}ms)` }), maxTimeout);
    essai(cible, rel, ctx)
      .then((info) => {
        const ms = Date.now() - t0;
        finir(ms > maxTimeout ? { ok: false, raison: `trop lent (${ms}ms > ${maxTimeout}ms)` } : { ok: true, ms, info });
      })
      .catch((e) => finir({ ok: false, raison: String(e && (e.code || e.message) || 'échec').replace(/\s+/g, ' ') }));
  });

  let suivant = 0, bons = 0, essaisTotal = 0;
  const S = suivi || {};
  Object.assign(S, { phase: 'Test des proxys', total: file.length, faits: 0, valides: 0, echecs: 0, actifs: 0, essais: 0, relais: R.length, plusRapide: 0 });
  async function worker() {
    while (suivant < file.length) {
      const { cible, relais: premier } = file[suivant++];
      S.actifs++;
      const paysEssayes = new Set();
      let rel = premier, res, n = 0;
      for (n = 1; n <= maxEssais; n++) {
        paysEssayes.add(rel.pays);
        essaisTotal++;
        S.essais = essaisTotal;
        res = await tentative(cible, rel);
        if (res.ok) break;
        if (n < maxEssais) rel = autreRelais(paysEssayes);
      }
      const nom = `${cible.host}:${cible.port}`;
      S.actifs--;
      S.faits++;
      if (res.ok) {
        bons++;
        S.valides = bons;
        if (!S.plusRapide || res.ms < S.plusRapide) S.plusRapide = res.ms;
        // Format « ip:port - <ms>ms » (lu par le site et par index.js).
        console.log(`${nom} - ${res.ms}ms`.green);
        onBon(cible, res);
      } else {
        S.echecs++;
        console.log(`${nom} - ${res.raison} (${Math.min(n, maxEssais)} essai${n > 1 ? 's' : ''})`.red);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrence, file.length) || 1 }, worker));
  return { bons, essaisTotal, relais: R.length };
}

// Lit la liste à tester et ne conserve que les protocoles choisis.
function lireCibles(fichier) {
  if (!fs.existsSync(fichier)) throw new Error(`fichier introuvable : ${fichier}`);
  return P.lireListe(fs.readFileSync(fichier, 'utf-8'), P.selection());
}

// Les sockets coupés au délai peuvent émettre des erreurs réseau tardives : on les ignore,
// toute autre erreur reste affichée et arrête le script.
function ignorerErreursReseauTardives() {
  const RESEAU = new Set(['ECONNRESET', 'EPIPE', 'ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH',
    'ECONNABORTED', 'ERR_STREAM_DESTROYED', 'ERR_SSL_WRONG_VERSION_NUMBER', 'EPROTO']);
  process.on('uncaughtException', (e) => {
    if (e && RESEAU.has(e.code)) return;
    console.error(`Erreur : ${e && e.stack || e}`);
    process.exit(1);
  });
}

module.exports = { UA, analyserProxys, paysDeIp, parsePays, interpreterLatence, preparerRelais,
  tunnelVersCible, connect, testerViaRelais, lireCibles, ignorerErreursReseauTardives };
