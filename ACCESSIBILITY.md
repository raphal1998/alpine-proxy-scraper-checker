# Accessibility / Accessibilité

## English
Alpine-scrape is a developer tool that runs on your own Windows PC: a menu in a command window, and the
same menu as a local web console (http://127.0.0.1:8765). We want it to stay usable for as many people
as possible, within the limits of a small free project.

**What we try to do**
- The terminal menu is fully keyboard-driven (numbered choices); no mouse is required.
- The local web console aims to work with the keyboard and to keep readable contrast.
- Settings are remembered, so you don't have to redo them each time.

**Supported environments**
- Windows, with a recent terminal (command window) and Node.js 18 or newer.
- For the web console: a recent browser, plus Python 3.10 or newer.

**Known limitations**
- The project has **not** been formally audited for accessibility (e.g. WCAG).
- The terminal interface relies on colour and compact output; a screen reader may read it imperfectly.
- The local web console is intentionally simple and may be missing some ARIA labels.
- Several menus and messages are in French only.

**Report a barrier**
Tell us what blocked you and your setup (OS, terminal or browser, and a screen reader if you use one):
- Email: contact@alpine-makers.ch
- Discord: "raphal1998"
- or open an Issue.

## Français
Alpine-scrape est un outil de développement qui tourne sur ton propre PC Windows : un menu dans une
fenêtre de commande, et le même menu sous forme de console web locale (http://127.0.0.1:8765). On veut
qu'il reste utilisable par le plus de monde possible, dans les limites d'un petit projet gratuit.

**Ce qu'on essaie de faire**
- Le menu en terminal se pilote entièrement au clavier (choix numérotés) ; pas besoin de souris.
- La console web locale vise à fonctionner au clavier et à garder un contraste lisible.
- Les réglages sont mémorisés, pour ne pas avoir à les refaire à chaque fois.

**Environnements pris en charge**
- Windows, avec un terminal récent (fenêtre de commande) et Node.js 18 ou plus récent.
- Pour la console web : un navigateur récent, et Python 3.10 ou plus récent.

**Limites connues**
- Le projet n'a **pas** fait l'objet d'un audit d'accessibilité formel (par ex. WCAG).
- L'interface en terminal repose sur la couleur et un affichage compact ; un lecteur d'écran peut mal
  la restituer.
- La console web locale est volontairement simple et peut manquer de certains libellés ARIA.
- Plusieurs menus et messages sont uniquement en français.

**Signaler un obstacle**
Dis-nous ce qui t'a bloqué et ta configuration (OS, terminal ou navigateur, lecteur d'écran si tu en
utilises un) :
- E-mail : contact@alpine-makers.ch
- Discord : « raphal1998 »
- ou ouvre une Issue.
