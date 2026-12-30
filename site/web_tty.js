'use strict';
// Préchargé (--require) dans la console web et dans CHAQUE outil qu'elle lance.
// But : faire croire aux programmes qu'ils écrivent sur un VRAI terminal, pour que
// tout s'affiche sur le site comme dans une console cmd/PowerShell (couleurs, barres
// de progression, compteurs en place, effacements d'écran) — xterm.js sait tout rendre.
// On NE passe PAS l'entrée readline en mode « terminal » : la saisie reste ligne par
// ligne (le site fait l'écho local), donc aucun double écho. Ne jamais casser un outil.
try {
  const cols = Number(process.env.ALPINE_COLS) || 120;
  const rows = Number(process.env.ALPINE_ROWS) || 40;

  for (const s of [process.stdout, process.stderr]) {
    if (!s) continue;
    try { s.isTTY = true; } catch (e) {}
    try { s.columns = cols; s.rows = rows; } catch (e) {}
    if (typeof s.getColorDepth !== 'function') s.getColorDepth = () => 24;
    if (typeof s.hasColors !== 'function') s.hasColors = () => true;
    if (typeof s.getWindowSize !== 'function') s.getWindowSize = () => [s.columns || cols, s.rows || rows];
    // Méthodes « terminal » (absentes sur un pipe) : on les émule en écrivant l'ANSI.
    if (typeof s.clearLine !== 'function') s.clearLine = (dir, cb) => {
      try { s.write(dir < 0 ? '\x1b[1K' : dir > 0 ? '\x1b[0K' : '\x1b[2K'); } catch (e) {}
      if (typeof dir === 'function') dir(); else if (cb) cb();
      return true;
    };
    if (typeof s.cursorTo !== 'function') s.cursorTo = (x, y, cb) => {
      if (typeof y === 'function') { cb = y; y = undefined; }
      try { s.write(y == null ? `\x1b[${(x | 0) + 1}G` : `\x1b[${(y | 0) + 1};${(x | 0) + 1}H`); } catch (e) {}
      if (cb) cb();
      return true;
    };
    if (typeof s.moveCursor !== 'function') s.moveCursor = (dx, dy, cb) => {
      try {
        let o = '';
        if (dx > 0) o += `\x1b[${dx}C`; else if (dx < 0) o += `\x1b[${-dx}D`;
        if (dy > 0) o += `\x1b[${dy}B`; else if (dy < 0) o += `\x1b[${-dy}A`;
        if (o) s.write(o);
      } catch (e) {}
      if (cb) cb();
      return true;
    };
    if (typeof s.clearScreenDown !== 'function') s.clearScreenDown = (cb) => {
      try { s.write('\x1b[0J'); } catch (e) {}
      if (cb) cb();
      return true;
    };
  }

  // readline : rester en mode LIGNE (terminal:false) pour éviter le double écho.
  const rl = require('readline');
  const orig = rl.createInterface.bind(rl);
  rl.createInterface = function (opts, ...rest) {
    if (opts && typeof opts === 'object' && opts.input && opts.terminal === undefined) {
      opts = Object.assign({}, opts, { terminal: false });
    }
    return orig(opts, ...rest);
  };
} catch (e) { /* ne jamais empêcher un outil de tourner */ }
