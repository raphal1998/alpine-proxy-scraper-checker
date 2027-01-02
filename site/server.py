"""Site local d'Alpine-scrape : le menu « node index.js » dans le navigateur.

Tout reste sur ce PC : le serveur n'écoute que sur 127.0.0.1, sans compte ni service extérieur.

    python site/server.py          démarre le site et ouvre le navigateur
    python site/server.py --stop   arrête le site
"""

from __future__ import annotations

import base64
import json
import os
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

SITE_DIR = Path(__file__).resolve().parent
SCRIPT_DIR = SITE_DIR.parent
STATIC_DIR = SITE_DIR / "static"
CONSOLE_RUNNER = SITE_DIR / "console_runner.js"
STATE_FILE = SITE_DIR / ".server.json"   # port et jeton d'arrêt du site en cours
HOST = "127.0.0.1"
PORT = int(os.environ.get("PROXY_SITE_PORT") or 8765)
BUF_MAX = 4_000_000                      # ~4 Mo de sortie gardés pour le rafraîchissement
ASSETS = {"app.js", "style.css", "xterm.js", "xterm.css", "xterm-addon-fit.js"}
NO_WINDOW = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0


class Console:
    """Une session « node index.js » : sortie relevée par le navigateur, entrée au clavier."""

    def __init__(self):
        self._lock = threading.Lock()
        self._proc = None
        self._buf = bytearray()
        self._base = 0          # position absolue de buf[0]
        self._total = 0         # octets produits depuis le démarrage

    def running(self) -> bool:
        with self._lock:
            return self._proc is not None and self._proc.poll() is None

    def start(self, cols: int, rows: int) -> "tuple[bool, str]":
        node = shutil.which("node")
        if not node:
            return False, "Node.js est introuvable sur ce PC."
        env = {**os.environ, "ALPINE_WEB": "1", "ALPINE_COLS": str(cols),
               "ALPINE_ROWS": str(rows), "FORCE_COLOR": "1"}
        with self._lock:
            self._terminate_locked()
            self._buf, self._base, self._total = bytearray(), 0, 0
            try:
                proc = subprocess.Popen(
                    [node, str(CONSOLE_RUNNER)], cwd=str(SCRIPT_DIR), stdin=subprocess.PIPE,
                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0, env=env,
                    creationflags=NO_WINDOW)
            except OSError as exc:
                print(f"[console] Lancement impossible : {exc}", file=sys.stderr)
                return False, "Lancement impossible : voir les journaux du serveur."
            self._proc = proc
            threading.Thread(target=self._pump, args=(proc,), daemon=True).start()
        return True, ""

    def _pump(self, proc):
        while True:
            chunk = proc.stdout.read(2048)
            if not chunk:
                return
            with self._lock:
                if self._proc is not proc:
                    return
                self._buf += chunk
                self._total += len(chunk)
                if len(self._buf) > BUF_MAX:
                    drop = len(self._buf) - BUF_MAX
                    del self._buf[:drop]
                    self._base += drop

    def write(self, data: str) -> bool:
        with self._lock:
            proc = self._proc
        if not proc or proc.poll() is not None:
            return False
        try:
            proc.stdin.write(data.encode("utf-8", "replace"))
            proc.stdin.flush()
            return True
        except (OSError, ValueError):
            return False

    def read(self, since: int) -> dict:
        running = self.running()
        with self._lock:
            start = min(max(since, self._base), self._total)
            data = bytes(self._buf[start - self._base:])
            return {"ok": True, "data": base64.b64encode(data).decode("ascii"),
                    "next": self._total, "running": running}

    def stop(self) -> None:
        with self._lock:
            self._terminate_locked()

    def _terminate_locked(self):
        proc, self._proc = self._proc, None
        if not proc or proc.poll() is not None:
            return
        if sys.platform == "win32":
            # /T : arrête aussi les outils lancés par le menu.
            subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                           capture_output=True, creationflags=NO_WINDOW)
        else:
            proc.kill()


def create_app(shutdown=None):
    from flask import Flask, abort, jsonify, request, send_from_directory

    app = Flask(__name__, static_folder=None)
    console = Console()
    csrf = secrets.token_hex(32)
    stop_token = secrets.token_hex(32)

    @app.before_request
    def guard():
        # Refuse tout nom d'hôte autre que ce PC (protège du « DNS rebinding »).
        if request.host.rsplit(":", 1)[0].lower() not in {"127.0.0.1", "localhost"}:
            abort(403)
        # Toute action exige le jeton de la page : un autre site ne peut pas le lire.
        if request.method == "POST" and request.path != "/api/shutdown" and not secrets.compare_digest(
                request.headers.get("X-CSRF-Token", "").encode(), csrf.encode()):
            abort(403)

    @app.after_request
    def headers(resp):
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "same-origin"
        resp.headers["Content-Security-Policy"] = (
            # style-src 'unsafe-inline' : xterm.js injecte ses styles de thème dynamiquement.
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; "
            "base-uri 'none'; form-action 'self'")
        return resp

    @app.route("/")
    def index():
        return send_from_directory(STATIC_DIR, "index.html")

    @app.route("/assets/<name>")
    def assets(name):
        if name not in ASSETS:
            abort(404)
        return send_from_directory(STATIC_DIR, name)

    @app.route("/api/console/state")
    def state():
        return jsonify({"ok": True, "csrf_token": csrf, "running": console.running(),
                        "folder": str(SCRIPT_DIR)})

    @app.route("/api/console/start", methods=["POST"])
    def start():
        if console.running():
            return jsonify({"ok": True, "attached": True})
        payload = request.get_json(silent=True) or {}
        cols, rows = payload.get("cols"), payload.get("rows")
        cols = cols if isinstance(cols, int) and 20 <= cols <= 500 else 120
        rows = rows if isinstance(rows, int) and 5 <= rows <= 300 else 40
        ok, error = console.start(cols, rows)
        return jsonify({"ok": True}) if ok else (jsonify({"ok": False, "error": error}), 400)

    @app.route("/api/console/input", methods=["POST"])
    def console_input():
        data = (request.get_json(silent=True) or {}).get("data")
        if not isinstance(data, str) or len(data) > 10000:
            return jsonify({"ok": False, "error": "Entrée invalide."}), 400
        return jsonify({"ok": console.write(data)})

    @app.route("/api/console/output")
    def output():
        return jsonify(console.read(max(0, request.args.get("since", default=0, type=int))))

    @app.route("/api/console/stop", methods=["POST"])
    def stop():
        console.stop()
        return jsonify({"ok": True})

    @app.route("/api/shutdown", methods=["POST"])
    def shutdown_route():
        # Réservé à « --stop » : le jeton n'est écrit que dans le fichier local STATE_FILE.
        if not secrets.compare_digest(request.headers.get("X-Stop-Token", "").encode(), stop_token.encode()):
            abort(403)
        console.stop()
        if shutdown:
            threading.Timer(0.3, shutdown).start()
        return jsonify({"ok": True})

    app.config["STOP_TOKEN"] = stop_token
    app.config["CONSOLE"] = console
    return app


def _call(port: int, path: str, token: str = "") -> bool:
    req = urllib.request.Request(f"http://{HOST}:{port}{path}", method="POST" if token else "GET",
                                 headers={"X-Stop-Token": token} if token else {})
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(req, timeout=5) as resp:
            return resp.status == 200
    except OSError:
        return False


def stop_running() -> int:
    try:
        state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        print("Le site n'est pas démarré.")
        return 0
    if _call(state["port"], "/api/shutdown", state["token"]):
        print("Site arrêté.")
    else:
        print("Le site n'était plus démarré.")
    STATE_FILE.unlink(missing_ok=True)
    return 0


def main() -> int:
    if "--stop" in sys.argv:
        return stop_running()
    url = f"http://{HOST}:{PORT}/"
    if _call(PORT, "/api/console/state"):
        print(f"Le site tourne déjà : {url}")
        webbrowser.open(url)
        return 0
    from werkzeug.serving import make_server

    server = None

    def shutdown():
        STATE_FILE.unlink(missing_ok=True)
        server.shutdown()

    app = create_app(shutdown)
    try:
        server = make_server(HOST, PORT, app, threaded=True)
    except (OSError, SystemExit):
        print(f"Le port {PORT} est occupé : définis PROXY_SITE_PORT avec un autre numéro.")
        return 1
    STATE_FILE.write_text(json.dumps({"port": PORT, "token": app.config["STOP_TOKEN"]}), encoding="utf-8")
    print(f"Site Alpine-scrape : {url}\nArrêt : stop-proxy-website.bat (ou Ctrl+C ici).")
    if not os.environ.get("PROXY_SITE_NO_BROWSER"):
        threading.Timer(0.5, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        app.config["CONSOLE"].stop()
        STATE_FILE.unlink(missing_ok=True)
    time.sleep(0.2)
    return 0


if __name__ == "__main__":
    sys.exit(main())
