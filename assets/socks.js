// assets/socks.js — outils SOCKS4 / SOCKS5 communs (scrape, checkers, mainV2), sans dépendance.
//
//   lireLigne("socks5://1.2.3.4:1080")  -> { type: 'socks5', host, port, raw: 'socks5://1.2.3.4:1080' }
//   lireLigne("1.2.3.4:1080")            -> { type: null, ... }  (type inconnu : socks5 puis socks4 au test)
//   lireLigne("http://1.2.3.4:8080")     -> null                  (HTTP/HTTPS refusés : dossier SOCKS uniquement)
//   normaliserSortie(ligne)              -> "socks4://h:p" / "socks5://h:p" / null
//   connecter(proxy, hote, port, { timeout, socket })  -> Promise<net.Socket> tunnel ouvert vers hote:port
//   requeteHttp(proxy, url, { timeout, socket, entetes }) -> Promise<{ statut, entetes, corps, ms }>
//   agent(proxy, https)                  -> http(s).Agent qui passe par le proxy SOCKS (axios, http.get…)
//
// SOCKS4 : IPv4 seulement côté destination, mais on utilise SOCKS4a (nom d'hôte résolu par le proxy).
// SOCKS5 : sans authentification, ou utilisateur/mot de passe si la ligne contient « user:pass@ ».
'use strict';
const net = require('net');
const tls = require('tls');
const http = require('http');
const https = require('https');

const RE_LIGNE = /^(?:(socks4a?|socks5h?|socks)(?::\/\/))?(?:([^:@\s/]+):([^@\s/]*)@)?([A-Za-z0-9.\-]{1,253}):(\d{1,5})\/?$/i;

function typeNormalise(t) {
  t = String(t || '').toLowerCase();
  if (t.startsWith('socks4')) return 'socks4';
  if (t.startsWith('socks5') || t === 'socks') return 'socks5';
  return null;
}

// Lit une ligne de liste. typeParDefaut s'applique aux lignes « ip:port » d'une liste typée (ex. socks4.txt).
function lireLigne(ligne, typeParDefaut) {
  let l = String(ligne || '').trim();
  if (!l || l.startsWith('#')) return null;
  if (/^https?:\/\//i.test(l)) return null;                       // HTTP/HTTPS : hors périmètre
  l = l.split(/\s+/)[0].replace(/[,;|]+$/, '');                    // « ip:port 123ms », « ip:port|CH »…
  const m = l.match(RE_LIGNE);
  if (!m) return null;
  const port = parseInt(m[5], 10);
  if (!(port > 0 && port < 65536)) return null;
  const type = typeNormalise(m[1]) || typeNormalise(typeParDefaut);
  const user = m[2] ? decodeURIComponent(m[2]) : null, pass = m[2] ? decodeURIComponent(m[3] || '') : null;
  const auth = user ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}@` : '';
  const raw = type ? `${type}://${auth}${m[4]}:${port}` : `${auth}${m[4]}:${port}`;
  return { type, host: m[4], port, user, pass, raw };
}

// Ligne finale d'un scrape : uniquement « socks4://h:p » ou « socks5://h:p » (sans type -> rejetée).
function normaliserSortie(ligne, typeParDefaut) {
  const p = lireLigne(ligne, typeParDefaut);
  return p && p.type ? p.raw : null;
}

// Type de proxy choisi pour ce lancement (« socks4 » ou « socks5 ») : variable d'environnement SOCKS_TYPE, posée
// par le menu (index.js) ou par main.js / mainV2.js. null = pas de choix (les deux types sont acceptés).
function typeChoisi() {
  return typeNormalise(process.env.SOCKS_TYPE);
}

// Ligne de sortie au format demandé : « ip:port » seulement, et uniquement pour le type choisi.
function sortieIpPort(ligne, type) {
  const p = lireLigne(ligne);
  if (!p || !p.type || (type && p.type !== type)) return null;
  return `${p.host}:${p.port}`;
}

// Extrait toutes les lignes SOCKS d'un texte brut (une adresse par ligne ou mélangées dans du HTML/JSON).
function extraire(texte, typeParDefaut) {
  const out = [];
  const re = /(?:(socks4a?|socks5h?):\/\/)?((?:\d{1,3}\.){3}\d{1,3}):(\d{2,5})/gi;
  let m;
  while ((m = re.exec(String(texte || '')))) {
    const type = typeNormalise(m[1]) || typeNormalise(typeParDefaut);
    if (type) out.push(`${type}://${m[2]}:${parseInt(m[3], 10)}`);
  }
  return out;
}

function ipv4(host) { return /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ? host.split('.').map(Number) : null; }

// Lit exactement n octets du socket (avec délai). Les octets en trop restent disponibles pour la suite.
function lireOctets(sock, n, ctx) {
  return new Promise((ok, ko) => {
    const tenter = () => {
      if (ctx.tampon.length >= n) {
        const r = ctx.tampon.subarray(0, n);
        ctx.tampon = ctx.tampon.subarray(n);
        nettoyer(); ok(r); return true;
      }
      return false;
    };
    const surDonnees = (d) => { ctx.tampon = Buffer.concat([ctx.tampon, d]); tenter(); };
    const surFin = () => { nettoyer(); ko(new Error('connexion fermée par le proxy')); };
    const surErreur = (e) => { nettoyer(); ko(e); };
    const nettoyer = () => { sock.off('data', surDonnees); sock.off('end', surFin); sock.off('close', surFin); sock.off('error', surErreur); };
    if (tenter()) return;
    sock.on('data', surDonnees); sock.once('end', surFin); sock.once('close', surFin); sock.once('error', surErreur);
  });
}

async function poigneeSocks5(sock, proxy, hote, port, ctx) {
  const avecAuth = !!proxy.user;
  sock.write(Buffer.from(avecAuth ? [5, 2, 0, 2] : [5, 1, 0]));
  const rep = await lireOctets(sock, 2, ctx);
  if (rep[0] !== 5) throw new Error('pas un proxy SOCKS5');
  if (rep[1] === 2) {
    if (!avecAuth) throw new Error('SOCKS5 : authentification exigée');
    const u = Buffer.from(proxy.user), p = Buffer.from(proxy.pass || '');
    sock.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
    const a = await lireOctets(sock, 2, ctx);
    if (a[1] !== 0) throw new Error('SOCKS5 : identifiants refusés');
  } else if (rep[1] !== 0) throw new Error('SOCKS5 : aucune méthode acceptée');
  const ip = ipv4(hote);
  const dest = ip ? Buffer.from([1, ...ip]) : Buffer.concat([Buffer.from([3, Buffer.byteLength(hote)]), Buffer.from(hote)]);
  sock.write(Buffer.concat([Buffer.from([5, 1, 0]), dest, Buffer.from([port >> 8, port & 255])]));
  const tete = await lireOctets(sock, 4, ctx);
  if (tete[1] !== 0) throw new Error(`SOCKS5 : connexion refusée (code ${tete[1]})`);
  const reste = tete[3] === 1 ? 4 : tete[3] === 4 ? 16 : (await lireOctets(sock, 1, ctx))[0];
  await lireOctets(sock, reste + 2, ctx);
}

async function poigneeSocks4(sock, proxy, hote, port, ctx) {
  const ip = ipv4(hote);
  const user = Buffer.from(proxy.user || '');
  const parts = [Buffer.from([4, 1, port >> 8, port & 255]), Buffer.from(ip || [0, 0, 0, 1]), user, Buffer.from([0])];
  if (!ip) parts.push(Buffer.from(hote), Buffer.from([0]));           // SOCKS4a
  sock.write(Buffer.concat(parts));
  const rep = await lireOctets(sock, 8, ctx);
  if (rep[0] !== 0) throw new Error('pas un proxy SOCKS4');
  if (rep[1] !== 0x5a) throw new Error(`SOCKS4 : connexion refusée (code ${rep[1]})`);
}

// Ouvre un tunnel vers hote:port à travers le proxy SOCKS. options.socket : socket déjà ouvert vers
// le proxy (ex. tunnel d'un relais) ; sinon connexion TCP directe. Type inconnu : SOCKS5 puis SOCKS4.
async function connecter(proxy, hote, port, options = {}) {
  if (typeof proxy === 'string') proxy = lireLigne(proxy);
  if (!proxy) throw new Error('proxy SOCKS invalide');
  if (!proxy.type && !options.socket) {
    try { return await connecter({ ...proxy, type: 'socks5' }, hote, port, options); }
    catch (e) { return connecter({ ...proxy, type: 'socks4' }, hote, port, options); }
  }
  const type = proxy.type || 'socks5';
  const timeout = options.timeout || 15000;
  const sock = options.socket || net.connect({ host: proxy.host, port: proxy.port });
  sock.setNoDelay(true);
  let minuterie;
  try {
    return await Promise.race([
      (async () => {
        if (!options.socket) await new Promise((ok, ko) => { sock.once('connect', ok); sock.once('error', ko); });
        const ctx = { tampon: Buffer.alloc(0) };
        if (type === 'socks4') await poigneeSocks4(sock, proxy, hote, port, ctx);
        else await poigneeSocks5(sock, proxy, hote, port, ctx);
        if (ctx.tampon.length) sock.unshift(ctx.tampon);
        return sock;
      })(),
      new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error(`timeout (${timeout}ms)`)), timeout); }),
    ]);
  } catch (e) {
    sock.destroy();
    throw e;
  } finally {
    clearTimeout(minuterie);
  }
}

// Requête GET simple à travers le proxy (http:// ou https://). Corps limité à 256 Ko.
async function requeteHttp(proxy, url, options = {}) {
  const u = new URL(url);
  const securise = u.protocol === 'https:';
  const port = parseInt(u.port, 10) || (securise ? 443 : 80);
  const timeout = options.timeout || 15000;
  const t0 = Date.now();
  let sock = await connecter(proxy, u.hostname, port, { timeout, socket: options.socket });
  if (securise) {
    sock = await new Promise((ok, ko) => {
      const t = tls.connect({ socket: sock, servername: u.hostname, rejectUnauthorized: options.verifier !== false });
      const m = setTimeout(() => { t.destroy(); ko(new Error(`timeout TLS (${timeout}ms)`)); }, timeout);
      t.once('secureConnect', () => { clearTimeout(m); ok(t); });
      t.once('error', (e) => { clearTimeout(m); ko(e); });
    });
  }
  return new Promise((ok, ko) => {
    const entetes = Object.assign({ Host: u.host, 'User-Agent': 'Mozilla/5.0', Accept: '*/*', Connection: 'close' }, options.entetes || {});
    sock.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\n` + Object.entries(entetes).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
    let tampon = Buffer.alloc(0), fini = false;
    const finir = (err) => {
      if (fini) return; fini = true; clearTimeout(m); sock.destroy();
      if (err) return ko(err);
      const s = tampon.toString('latin1');
      const fin = s.indexOf('\r\n\r\n');
      const tete = (fin >= 0 ? s.slice(0, fin) : s).split('\r\n');
      const st = /^HTTP\/\d(?:\.\d)?\s+(\d{3})/.exec(tete[0] || '');
      if (!st) return ko(new Error('réponse HTTP invalide'));
      const h = {};
      for (const l of tete.slice(1)) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
      let corps = fin >= 0 ? tampon.subarray(fin + 4) : Buffer.alloc(0);
      if (/chunked/i.test(h['transfer-encoding'] || '')) corps = dechunker(corps);
      ok({ statut: parseInt(st[1], 10), entetes: h, corps: corps.toString('utf8'), ms: Date.now() - t0 });
    };
    const m = setTimeout(() => finir(new Error(`timeout (${timeout}ms)`)), timeout);
    sock.on('data', (d) => {
      tampon = Buffer.concat([tampon, d]);
      if (options.enteteSeulement && tampon.indexOf('\r\n\r\n') >= 0) finir();
      else if (tampon.length > 262144) finir();
    });
    sock.on('end', () => finir());
    sock.on('close', () => finir());
    sock.on('error', (e) => (tampon.length ? finir() : finir(e)));
  });
}

function dechunker(buf) {
  const morceaux = [];
  let i = 0;
  while (i < buf.length) {
    const fl = buf.indexOf('\r\n', i);
    if (fl < 0) break;
    const n = parseInt(buf.subarray(i, fl).toString('latin1'), 16);
    if (!(n > 0)) break;
    morceaux.push(buf.subarray(fl + 2, fl + 2 + n));
    i = fl + 2 + n + 2;
  }
  return Buffer.concat(morceaux);
}

// Agent http/https qui passe par le proxy SOCKS (utilisable par axios : httpAgent / httpsAgent).
function agent(proxy, securise, options = {}) {
  if (typeof proxy === 'string') proxy = lireLigne(proxy);
  const Base = securise ? https.Agent : http.Agent;
  const a = new Base({ keepAlive: false });
  a.createConnection = (opts, rappel) => {
    const hote = opts.hostname || opts.host;
    const port = parseInt(opts.port, 10) || (securise ? 443 : 80);
    connecter(proxy, hote, port, { timeout: options.timeout || 15000 }).then((sock) => {
      if (!securise) return rappel(null, sock);
      const t = tls.connect({ socket: sock, servername: opts.servername || hote, rejectUnauthorized: opts.rejectUnauthorized !== false });
      t.once('secureConnect', () => rappel(null, t));
      t.once('error', (e) => rappel(e));
    }, (e) => rappel(e));
  };
  return a;
}

// Essaie le type annoncé, puis l'autre type SOCKS (beaucoup de listes se trompent de type) ; sans type :
// SOCKS5 puis SOCKS4. fn(proxyType) doit lever une erreur en cas d'échec. Renvoie { proxy, resultat }
// avec proxy.raw = « socks4://… » ou « socks5://… » selon le type qui a réellement répondu.
async function essayerTypes(ligneOuProxy, fn, typeParDefaut) {
  const p = typeof ligneOuProxy === 'string' ? lireLigne(ligneOuProxy, typeParDefaut) : ligneOuProxy;
  if (!p) throw new Error('ligne invalide');
  // Type choisi au lancement (SOCKS_TYPE) : lui seul est essayé. Sinon : type annoncé puis l'autre.
  const force = typeChoisi();
  const types = force ? [force] : p.type === 'socks4' ? ['socks4', 'socks5'] : ['socks5', 'socks4'];
  const auth = p.user ? `${encodeURIComponent(p.user)}:${encodeURIComponent(p.pass || '')}@` : '';
  let derniere;
  for (const type of types) {
    const essai = { ...p, type, raw: `${type}://${auth}${p.host}:${p.port}` };
    try { return { proxy: essai, resultat: await fn(essai) }; }
    catch (e) {
      derniere = e;
      if (/timeout/i.test(e && e.message)) break;   // proxy muet : inutile d'essayer l'autre type
    }
  }
  throw derniere || new Error('échec');
}

// Télécharge des listes brutes typées ([type, url] ; type null = liste mixte, seules les lignes préfixées
// socks4:// / socks5:// comptent) et ajoute les proxys à proxy.txt. Une ligne de journal par source, au format
// des modules (« Found N proxies », rouge en cas d'échec : compté comme erreur par main.js).
async function lireListes(etiquette, sources, options = {}) {
  const axios = require('axios');
  const fs = require('fs');
  require('colors');
  const fichier = options.fichier || 'proxy.txt';
  let total = 0;
  const choisi = typeChoisi();   // sources de l'autre type ignorées quand un type est choisi
  await Promise.all(sources.filter(([type]) => !choisi || !type || type === choisi).map(async ([type, url]) => {
    try {
      const res = await axios.get(url, {
        timeout: options.timeout || 60000, responseType: 'text', transformResponse: (x) => x,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' },
      });
      const lignes = [...new Set(extraire(res.data, type))];
      if (!lignes.length) return console.log(`[${etiquette.red}] ${url} -> Found 0 proxies`);
      fs.appendFileSync(fichier, lignes.join('\n') + '\n');
      total += lignes.length;
      console.log(`[${etiquette.green}] ${url} -> Found ${lignes.length} proxies (${type || 'mixte'})`);
    } catch (err) {
      console.log(`[${etiquette.red}] ${url} -> ${err.message}`);
    }
  }));
  return total;
}

module.exports = { lireLigne, normaliserSortie, sortieIpPort, typeChoisi, extraire, connecter, requeteHttp, agent, typeNormalise,
  essayerTypes, lireListes };
