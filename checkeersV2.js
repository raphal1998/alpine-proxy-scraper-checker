// Checker universel via relais : relais et cibles peuvent utiliser les quatre protocoles.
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
const MAX_TIMEOUT = 10000;
const MAX_CONCURRENT_REQUESTS = 200;
const MAX_ESSAIS = 3;
const INPUT_FILE = process.argv[2] || 'proxy.txt';
const GOOD_FILE = 'good_v2.txt';
const sortiesEcrites = new Set();

function reponseHttp(sock, options) {
  return new Promise((resolve, reject) => {
    const req = http.request({ ...options, createConnection: () => { process.nextTick(() => sock.resume()); return sock; } });
    req.on('response', (res) => {
      const statut = res.statusCode; const location = String(res.headers.location || ''); res.destroy();
      if (statut === 200 || statut === 204 || (statut >= 300 && statut < 400 && /google\./i.test(location))) resolve({});
      else reject(new Error(`réponse ${statut}`));
    });
    req.on('error', reject); req.end();
  });
}

async function essai(cible, relais, ctx) {
  ctx.timeout = MAX_TIMEOUT;
  let sock = await R.tunnelVersCible(relais, cible, ctx);
  if (P.estSocks(cible)) {
    const r = await P.SOCKS.requeteHttp(P.SOCKS.lireLigne(cible.raw), 'https://www.gstatic.com/generate_204', {
      socket: sock, timeout: MAX_TIMEOUT, enteteSeulement: true, entetes: { 'User-Agent': R.UA }
    });
    if (r.statut !== 204 && r.statut !== 200) throw new Error(`réponse ${r.statut}`);
  } else if (cible.type === 'https') {
    const auth = cible.user ? `${cible.user}:${cible.pass || ''}` : '';
    await R.connect(sock, 'www.gstatic.com', 443, auth);
    sock = tls.connect({ socket: sock, servername: 'www.gstatic.com' }); ctx.sockets.push(sock);
    await new Promise((ok, ko) => { sock.once('secureConnect', ok); sock.once('error', ko); });
    await reponseHttp(sock, { method: 'GET', path: '/generate_204', headers: { Host: 'www.gstatic.com', 'User-Agent': R.UA } });
  } else {
    await reponseHttp(sock, { method: 'GET', path: 'http://www.google.com/',
      headers: { Host: 'www.google.com', 'User-Agent': R.UA,
        ...(cible.user ? { 'Proxy-Authorization': `Basic ${Buffer.from(`${cible.user}:${cible.pass || ''}`).toString('base64')}` } : {}) } });
  }
  return { raw: cible.raw };
}

async function main() {
  R.ignorerErreursReseauTardives();
  const [, , , relaisFile, latence, pays, concTest] = process.argv;
  if (!relaisFile) throw new Error('Usage : node checkeersV2.js <à_tester> <relais> [latence] [pays] [tests]');
  const cibles = R.lireCibles(INPUT_FILE);
  const suivi = { phase: 'Lecture des relais', total: 0, faits: 0, valides: 0 };
  const entete = Entete.demarrer({ titre: `Local Checker via relais ${P.etiquette(P.selection())}`,
    total: () => suivi.total, faits: () => suivi.faits,
    champs: () => [['Valides', suivi.valides, 'green'], ['Échecs', suivi.echecs || 0, 'red'], ['Étape', suivi.phase, 'yellow']] });
  console.log(`[${'LISTE'.cyan}] ${cibles.length} proxys à tester dans ${INPUT_FILE}`);
  if (!cibles.length) throw new Error('aucun proxy du protocole choisi');
  const relais = await R.preparerRelais(relaisFile, latence, pays, concTest, suivi);
  fs.writeFileSync(GOOD_FILE, '');
  const res = await R.testerViaRelais({ cibles, relais, maxTimeout: MAX_TIMEOUT,
    concurrence: MAX_CONCURRENT_REQUESTS, maxEssais: MAX_ESSAIS, essai, suivi,
    onBon: (c) => {
      const sortie = FormatProxy.formater(c, c.type, FORMAT_SORTIE);
      if (!sortiesEcrites.has(sortie)) { sortiesEcrites.add(sortie); fs.appendFileSync(GOOD_FILE, sortie + '\n'); }
    } });
  entete.terminer();
  console.log(`\n${res.bons}/${cibles.length} proxys valides dans ${GOOD_FILE}`.green);
}

main().then(() => process.exit(0)).catch((e) => { console.error(`Erreur : ${e.message}`.red); process.exit(1); });
