'use strict';
// Lanceur de la console web du site local.
// Il lance le MENU index.js du dossier v3 et fait en sorte que TOUT s'affiche sur le
// site comme dans une console cmd/PowerShell : chaque outil lancé par le menu est
// préchargé avec web_tty.js, qui lui fait croire qu'il écrit sur un vrai terminal
// (couleurs, barres de progression, compteurs, effacements) — xterm.js sait tout
// rendre. Rien n'est modifié dans index.js ni dans les outils sur le disque.
const path = require('path');
const cp = require('child_process');

// Ce lanceur est dans site/ ; index.js est dans le dossier parent.
const ici = __dirname;
const V3 = path.resolve(ici, '..');
const INDEX = path.join(V3, 'index.js');
const WEB_TTY = path.join(ici, 'web_tty.js');   // toujours à côté de ce lanceur

process.env.FORCE_COLOR = process.env.FORCE_COLOR || '1';
process.env.ALPINE_WEB = '1';

// 1) Ce processus (le menu index.js) : terminal web + readline en ligne.
try { require(WEB_TTY); } catch (e) { /* non bloquant */ }

// 2) Les OUTILS lancés par index.js ne reçoivent PAS web_tty : forcer isTTY=true dans
//    un outil peut bloquer certains require (ex: Playwright) dans ce contexte. On leur
//    passe seulement ALPINE_WEB (+ taille) ; main.js/mainV2 affichent déjà leur compteur
//    et leurs barres grâce à ce drapeau, et les autres outils écrivent en console.log.
void cp;

// Effacement d'écran explicite (utile aussi si web_tty n'a pas pu s'appliquer).
const EFFACER = '\x1b[2J\x1b[3J\x1b[H';
console.clear = () => { try { process.stdout.write(EFFACER); } catch (e) { /* ignore */ } };

// index.js démarre le menu quand argv[2] !== '--executer'. On présente un argv propre.
process.argv = [process.argv[0], INDEX];
require(INDEX);
