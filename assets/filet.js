// Filet anti-crash des outils réseau.
//
// En testant des milliers de proxys instables, un proxy peut couper la connexion au mauvais
// moment : le socket TLS vers le proxy émet alors un évènement « error » (ECONNRESET, EPROTO,
// « Client network socket disconnected before secure TLS connection was established »…) APRÈS
// que la requête (axios/http) a déjà échoué ou expiré et abandonné ce socket. Plus personne
// n'écoute cet évènement → Node lève « Unhandled 'error' event » et TOUT le run plante (code 1),
// même après avoir déjà écrit les bons proxys.
//
// Ce filet n'avale QUE ces erreurs réseau/TLS attendues (= « ce proxy a échoué », déjà compté
// par le checker) et laisse remonter normalement toute autre erreur (vrai bug → exit 1).
'use strict';

const CODES_RESEAU = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ECONNABORTED', 'EPIPE', 'EPROTO', 'ETIMEDOUT',
  'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTDOWN',
  'ERR_SOCKET_CONNECTION_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT',
]);

function estErreurReseau(e) {
  let n = 0;
  while (e && n++ < 6) {
    const code = String(e.code || '');
    if (CODES_RESEAU.has(code)) return true;
    if (/^ERR_SSL|^ERR_TLS|^ERR_PROXY|SSL|CERT/i.test(code)) return true;
    if (/secure TLS connection|socket hang up|socket disconnected|Client network socket|wrong version number|packet length|tlsv1|sslv3|alert |read ECONNRESET|write (?:EPIPE|ECONNRESET)|EPROTO|Parse Error/i.test(String(e.message || ''))) return true;
    e = e.cause;
  }
  return false;
}

let installe = false;
function installer() {
  if (installe) return;
  installe = true;
  process.on('uncaughtException', (e) => {
    if (estErreurReseau(e)) return;                 // proxy instable : ignoré, le run continue
    console.error(e && (e.stack || e.message) || e); // vraie erreur : comportement normal
    process.exit(1);
  });
  process.on('unhandledRejection', (raison) => {
    const e = raison instanceof Error ? raison : Object.assign(new Error(String(raison)), { code: raison && raison.code });
    if (estErreurReseau(e)) return;
    console.error(e && (e.stack || e.message) || e);
    process.exit(1);
  });
}

installer();
module.exports = { installer, estErreurReseau };
