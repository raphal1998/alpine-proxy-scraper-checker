// Console web Alpine-scrape : le menu « node index.js » dans le navigateur, sur ce PC.
// Si un outil tourne déjà, la page s'y rattache au lieu d'en lancer un second.
(function () {
  const API = "/api";
  const $ = (id) => document.getElementById(id);

  let csrf = "";
  let running = false;
  let since = 0;
  let outTimer = null, idle = 0;
  let term = null, fit = null, inbuf = "";

  async function api(path, body) {
    const resp = await fetch(API + path, {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
      body: JSON.stringify(body || {}),
    });
    return resp.json();
  }

  // ---- Terminal -----------------------------------------------------------
  function initTerm() {
    term = new window.Terminal({
      // convertEol : le menu est piloté par pipe (pas de PTY), sauts de ligne en LF seul ;
      // sans cela, xterm ne revient pas en colonne 0 (texte en escalier).
      convertEol: true, cursorBlink: true, scrollback: 8000,
      fontFamily: "Consolas, 'Cascadia Mono', 'DejaVu Sans Mono', monospace",
      fontSize: 14, allowProposedApi: true,
      theme: { background: "#0b0e14", foreground: "#e6edf3", cursor: "#818cf8",
               selectionBackground: "#2b3650" },
    });
    fit = new window.FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open($("term"));
    doFit();
    window.addEventListener("resize", doFit);
    term.onData(onKey);
  }
  function doFit() { try { fit.fit(); } catch (e) { /* ignore */ } }

  // Saisie ligne par ligne avec écho local (le processus, piloté par pipe, n'écho pas).
  function onKey(d) {
    if (!running) return;
    for (const ch of d) {
      if (ch === "\r" || ch === "\n") { term.write("\r\n"); sendInput(inbuf + "\n"); inbuf = ""; }
      else if (ch === "\x7f" || ch === "\b") { if (inbuf.length) { inbuf = inbuf.slice(0, -1); term.write("\b \b"); } }
      else if (ch === "\x03") { stopSession(); }
      else if (ch >= " ") { inbuf += ch; term.write(ch); }
    }
  }
  function sendInput(data) { api("/console/input", { data }).catch(() => {}); }

  // ---- Sortie -------------------------------------------------------------
  function startOutputPolling() { stopOutputPolling(); idle = 0; outTimer = setInterval(pollOutput, 300); pollOutput(); }
  function stopOutputPolling() { if (outTimer) { clearInterval(outTimer); outTimer = null; } }

  async function pollOutput() {
    const from = since;
    let j;
    try {
      const r = await fetch(API + "/console/output?since=" + from, { credentials: "same-origin" });
      j = await r.json();
    } catch (e) { return; }
    if (from !== since) return;                    // réponse dépassée
    if (j.data) {
      const bin = atob(j.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      term.write(bytes);
    }
    since = j.next;
    running = !!j.running;
    updateControls();
    if (running) idle = 0;
    else if (++idle >= 3) stopOutputPolling();     // arrêté et vidé : on cesse de sonder
  }

  function attach() {
    since = 0; inbuf = "";
    term.reset();
    updateControls();
    startOutputPolling();                          // rejoue le tampon : menu OU outil en cours
    term.focus();
  }

  async function startSession() {
    if (running) { attach(); return; }
    let j;
    try { j = await api("/console/start", { cols: term.cols, rows: term.rows }); } catch (e) { return; }
    if (!j.ok) { attach(); term.write("\r\n  \x1b[31m" + (j.error || "Lancement impossible.") + "\x1b[0m\r\n"); return; }
    running = true;
    attach();
  }
  async function stopSession() { try { await api("/console/stop", {}); } catch (e) {} finally { startOutputPolling(); } }

  function updateControls() {
    $("dot").className = "dot" + (running ? " on" : "");
    $("dot").title = running ? "en cours" : "arrêté";
    const btn = $("toggle");
    btn.textContent = running ? "Arrêter" : "Démarrer";
    btn.classList.toggle("stop", running);
  }

  async function boot() {
    let state;
    try {
      const r = await fetch(API + "/console/state", { credentials: "same-origin" });
      state = await r.json();
    } catch (e) { $("gate-msg").textContent = "Site injoignable : lance start-proxy-website.bat."; $("gate").hidden = false; return; }

    csrf = state.csrf_token || "";
    running = !!state.running;
    $("app").hidden = false;
    initTerm();
    $("toggle").addEventListener("click", () => (running ? stopSession() : startSession()));
    $("save-hint").textContent = "txt → " + (state.folder || "");
    $("save-hint").title = "Les listes .txt sont enregistrées dans " + (state.folder || "le dossier du projet");
    attach();
  }

  boot();
})();
