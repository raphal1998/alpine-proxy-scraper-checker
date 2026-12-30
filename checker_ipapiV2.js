// API Checker universel via relais.
const fs = require('fs');
require('./assets/filet');
const http = require('http');
const tls = require('tls');
const R = require('./assets/relais_proxy');
const P = require('./assets/protocols');
const FormatProxy = require('./assets/format_proxy');
const FORMAT_SORTIE = FormatProxy.choix(process.env.PROXY_OUTPUT_FORMAT);
require('colors');

const Entete = (() => { try { return require('./assets/entete_console'); } catch (e) { return { demarrer: () => ({ terminer() {} }) }; } })();
const MAX_TIMEOUT = 15000;
const MAX_CONCURRENT_REQUESTS = 100;
const MAX_ESSAIS = 3;
const INPUT_FILE = process.argv[2] || 'proxy.txt';
const GOOD_FILE = 'good_ipapi_v2.txt';
const DETAILS_FILE = 'good_ipapi_v2_details.txt';
const sortiesEcrites = new Set();

function lireJson(sock, options) {
  return new Promise((resolve, reject) => {
    const req = http.request({ ...options, createConnection: () => { process.nextTick(() => sock.resume()); return sock; } });
    req.on('response', (res) => {
      let corps = ''; res.setEncoding('utf8');
      res.on('data', (d) => { corps += d; if (corps.length > 262144) res.destroy(new Error('réponse trop longue')); });
      res.on('end', () => { try { resolve(JSON.parse(corps)); } catch (e) { reject(new Error(`réponse ${res.statusCode} non JSON`)); } });
      res.on('error', reject);
    });
    req.on('error', reject); req.end();
  });
}

async function essai(cible, relais, ctx) {
  ctx.timeout = MAX_TIMEOUT;
  let sock = await R.tunnelVersCible(relais, cible, ctx);
  let data;
  if (P.estSocks(cible)) {
    const r = await P.SOCKS.requeteHttp(P.SOCKS.lireLigne(cible.raw), 'https://ipcheckerapi.com/', {
      socket: sock, timeout: MAX_TIMEOUT, entetes: { 'User-Agent': R.UA, Accept: 'application/json' }
    });
    try { data = JSON.parse(r.corps); } catch (e) { throw new Error(`réponse ${r.statut} non JSON`); }
  } else if (cible.type === 'https') {
    const auth = cible.user ? `${cible.user}:${cible.pass || ''}` : '';
    await R.connect(sock, 'ipcheckerapi.com', 443, auth);
    sock = tls.connect({ socket: sock, servername: 'ipcheckerapi.com' }); ctx.sockets.push(sock);
    await new Promise((ok, ko) => { sock.once('secureConnect', ok); sock.once('error', ko); });
    data = await lireJson(sock, { method: 'GET', path: '/', headers: { Host: 'ipcheckerapi.com', 'User-Agent': R.UA, Accept: 'application/json' } });
  } else {
    data = await lireJson(sock, { method: 'GET', path: 'http://ip-api.com/json/?fields=status,query,countryCode,country,proxy,hosting',
      headers: { Host: 'ip-api.com', 'User-Agent': R.UA,
        ...(cible.user ? { 'Proxy-Authorization': `Basic ${Buffer.from(`${cible.user}:${cible.pass || ''}`).toString('base64')}` } : {}) } });
  }
  if (!data || data.status !== 'success') throw new Error('réponse API invalide');
  return { raw: cible.raw, exit: data.query || '', country: data.countryCode || data.country || '',
    proxy: data.proxy === true ? 'proxy' : 'clean', hosting: data.hosting === true ? 'hosting' : 'residentiel',
    blacklists: Array.isArray(data.blacklists) ? data.blacklists.length : 0 };
}

async function main() {
  R.ignorerErreursReseauTardives();
  const [, , , relaisFile, latence, pays, concTest] = process.argv;
  if (!relaisFile) throw new Error('Usage : node checker_ipapiV2.js <à_tester> <relais> [latence] [pays] [tests]');
  const cibles = R.lireCibles(INPUT_FILE);
  const suivi = { phase: 'Lecture des relais', total: 0, faits: 0, valides: 0, residentiels: 0, listeNoire: 0 };
  const entete = Entete.demarrer({ titre: `API Checker via relais ${P.etiquette(P.selection())}`,
    total: () => suivi.total, faits: () => suivi.faits,
    champs: () => [['Valides', suivi.valides, 'green'], ['Échecs', suivi.echecs || 0, 'red'],
      ['Résidentiels', suivi.residentiels, 'cyan'], ['Liste noire', suivi.listeNoire, 'yellow'], ['Étape', suivi.phase, 'yellow']] });
  if (!cibles.length) throw new Error('aucun proxy du protocole choisi');
  const relais = await R.preparerRelais(relaisFile, latence, pays, concTest, suivi);
  fs.writeFileSync(GOOD_FILE, ''); fs.writeFileSync(DETAILS_FILE, '');
  const res = await R.testerViaRelais({ cibles, relais, maxTimeout: MAX_TIMEOUT,
    concurrence: MAX_CONCURRENT_REQUESTS, maxEssais: MAX_ESSAIS, essai, suivi,
    onBon: (c, r) => {
      const i = r.info;
      if (i.hosting === 'residentiel') suivi.residentiels++;
      if (i.blacklists) suivi.listeNoire++;
      const sortie = FormatProxy.formater(c, c.type, FORMAT_SORTIE);
      if (!sortiesEcrites.has(sortie)) {
        sortiesEcrites.add(sortie);
        fs.appendFileSync(GOOD_FILE, sortie + '\n');
        fs.appendFileSync(DETAILS_FILE, `${sortie} | ${i.exit} | ${i.country} | ${i.proxy} | ${i.hosting} | bl:${i.blacklists} | ${r.ms}ms\n`);
      }
    } });
  entete.terminer();
  console.log(`\n${res.bons}/${cibles.length} proxys valides via API dans ${GOOD_FILE}`.green);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`Erreur : ${e.message}`.red); process.exit(1); });
