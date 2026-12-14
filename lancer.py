"""
Lance AgriGuard en une commande :  python lancer.py

Crée la base si elle manque, installe et compile le site si besoin,
puis ouvre http://localhost:8000.

  python lancer.py --actualiser    remplace les données par 30 jours simulés jusqu'à maintenant
                                   (l'ancienne base est sauvegardée)
  python lancer.py --simuler       ajoute de fausses détections en direct
"""
import argparse
import shutil
import socket
import subprocess
import sys
import threading
import webbrowser
from http.server import ThreadingHTTPServer
from pathlib import Path

RACINE = Path(__file__).resolve().parent
sys.path.insert(0, str(RACINE / "api"))
import server  # noqa: E402


def npm(*args):
    exe = shutil.which("npm")
    if not exe:
        raise SystemExit("Node.js est introuvable : installez-le depuis https://nodejs.org puis relancez.")
    subprocess.run([exe, *args], cwd=RACINE, check=True)


def a_compiler():
    index = server.DIST / "index.html"
    if not index.exists():
        return True
    sources = [RACINE / "package.json", RACINE / "angular.json"]
    for dossier in ("src", "public"):
        sources += [f for f in (RACINE / dossier).rglob("*") if f.is_file()]
    return max(f.stat().st_mtime for f in sources) > index.stat().st_mtime


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--actualiser", action="store_true")
    p.add_argument("--simuler", action="store_true")
    p.add_argument("--sans-navigateur", action="store_true")
    a = p.parse_args()

    with socket.socket() as s:
        s.settimeout(1)
        if s.connect_ex(("127.0.0.1", a.port)) == 0:
            raise SystemExit(f"Le port {a.port} est déjà utilisé : arrêtez l'autre programme (Ctrl+C) "
                             f"ou essayez : python lancer.py --port {a.port + 1}")

    if a.actualiser or not server.DEFAULT_DB.exists():
        subprocess.run([sys.executable, str(RACINE / "api" / "generer_base.py")], check=True)
    if a_compiler():
        if not (RACINE / "node_modules").exists():
            print("Installation des dépendances (une seule fois, quelques minutes)…")
            npm("install")
        print("Compilation du site…")
        npm("run", "build")

    simu = subprocess.Popen([sys.executable, str(RACINE / "api" / "simulateur.py")]) if a.simuler else None
    adresse = f"http://localhost:{a.port}"
    http = ThreadingHTTPServer(("127.0.0.1", a.port), server.Handler)
    print(f"\nAgriGuard est prêt : {adresse}   (Ctrl+C pour arrêter)")
    if not a.sans_navigateur:
        threading.Timer(0.5, webbrowser.open, [adresse]).start()
    try:
        http.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt.")
    finally:
        if simu:
            simu.terminate()


if __name__ == "__main__":
    main()
