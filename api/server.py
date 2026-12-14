"""
API du tableau de bord AgriGuard (Python standard, aucune dépendance).

Lit agriguard.db et sert du JSON au tableau de bord Angular.
Lancement :  python api/server.py            (port 8000)
             python api/server.py --db chemin/vers/agriguard.db

Routes :
  GET /api/overview                      chiffres du jour, activité par heure, répartition, dernières détections
  GET /api/detections?periode=today|7d|30d&espece=<code>
  GET /api/heatmap?periode=7d|30d&espece=<code>   détections par jour et par heure
  GET /api/efficacite                    détections moyennes 10 min avant / après un cri
  GET /api/recommandations
  GET /api/journee?jour=AAAA-MM-JJ       toutes les détections d'un jour, pour le rejouer
  GET /api/previsions?espece=<code>      activité attendue pour les 24 prochaines heures

Si le site a été compilé (npm run build), il est servi aussi sur le même port.
"""
import argparse
import json
import mimetypes
import sqlite3
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

DEFAULT_DB = Path(__file__).resolve().parents[2] / "agriguard.db"
COULEURS = {"quelea": "#c8372d", "moineau_dore": "#e0a020", "rat_roussard": "#2f62b0"}
DIST = Path(__file__).resolve().parents[1] / "dist" / "agriguard" / "browser"
HISTORIQUE_J = 14  # jours utilisés pour une prévision
TEST_J = 7  # jours rejoués pour vérifier les prévisions
CRENEAUX = 6  # nombre d'heures « à risque » retenues par jour
FENETRE_MIN = 10  # fenêtre avant/après un cri pour mesurer l'efficacité

DB_PATH = DEFAULT_DB


def connect():
    con = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    return con


def jour_reference(con):
    """Aujourd'hui s'il y a des détections, sinon le dernier jour présent dans la base."""
    aujourdhui = datetime.now().date().isoformat()
    row = con.execute("SELECT max(date(horodatage)) FROM detection").fetchone()
    dernier = row[0] or aujourdhui
    return aujourdhui if dernier >= aujourdhui else dernier


def especes(con):
    return [
        {
            "code": r["code"],
            "nom": r["nom"],
            "nomCourt": "Quéléa" if r["code"] == "quelea" else r["nom"],
            "couleur": COULEURS.get(r["code"], "#777777"),
        }
        for r in con.execute("SELECT code, nom FROM espece ORDER BY id")
    ]


DETECTION_SQL = """
SELECT d.id, d.horodatage, d.confiance, d.duree_s, e.code AS espece,
       (em.id IS NOT NULL) AS cri
FROM detection d
JOIN espece e ON e.id = d.espece_id
LEFT JOIN emission em ON em.detection_id = d.id
"""


def ligne_detection(r):
    t = datetime.fromisoformat(r["horodatage"])
    return {
        "id": r["id"],
        "date": t.strftime("%d/%m/%Y"),
        "heure": t.strftime("%H:%M"),
        "espece": r["espece"],
        "confiance": round(r["confiance"] * 100),
        "duree": r["duree_s"],
        "cri": bool(r["cri"]),
    }


def overview():
    with connect() as con:
        jour = jour_reference(con)
        par_heure = {
            r[0]: r[1]
            for r in con.execute(
                "SELECT cast(strftime('%H', horodatage) AS int), count(*) FROM detection "
                "WHERE date(horodatage) = ? GROUP BY 1",
                (jour,),
            )
        }
        # Plage 6 h - 19 h par défaut, élargie si des détections tombent en dehors
        debut_h = min([6, *par_heure.keys()])
        fin_h = max([19, *par_heure.keys()])
        heures = [{"heure": h, "nombre": par_heure.get(h, 0)} for h in range(debut_h, fin_h + 1)]
        total = sum(par_heure.values())

        repartition = [
            {"espece": r[0], "nombre": r[1]}
            for r in con.execute(
                "SELECT e.code, count(d.id) FROM espece e "
                "LEFT JOIN detection d ON d.espece_id = e.id AND date(d.horodatage) = ? "
                "GROUP BY e.id ORDER BY count(d.id) DESC",
                (jour,),
            )
        ]
        for r in repartition:
            r["pct"] = round(100 * r["nombre"] / total) if total else 0

        cris = con.execute(
            "SELECT count(*) FROM emission WHERE date(horodatage) = ?", (jour,)
        ).fetchone()[0]
        premiere = con.execute(
            "SELECT min(horodatage) FROM detection WHERE date(horodatage) = ?", (jour,)
        ).fetchone()[0]
        dernieres = con.execute(
            DETECTION_SQL + " WHERE date(d.horodatage) = ? ORDER BY d.horodatage DESC, d.id DESC LIMIT 5",
            (jour,),
        ).fetchall()
        pic = max(heures, key=lambda h: h["nombre"])

        return {
            "jour": jour,
            "estAujourdhui": jour == datetime.now().date().isoformat(),
            "especes": especes(con),
            "total": total,
            "depuis": premiere[11:13] if premiere else None,
            "cris": cris,
            "pic": pic,
            "parHeure": heures,
            "repartition": repartition,
            "dernieres": [ligne_detection(r) for r in dernieres],
            "conseil": recommandations_de(con)[0],
        }


def detections(periode="today", espece=None):
    with connect() as con:
        jour = datetime.fromisoformat(jour_reference(con))
        jours = {"today": 0, "7d": 6, "30d": 29}.get(periode, 0)
        debut = (jour - timedelta(days=jours)).date().isoformat()
        sql = DETECTION_SQL + " WHERE date(d.horodatage) >= ?"
        params = [debut]
        if espece and espece != "all":
            sql += " AND e.code = ?"
            params.append(espece)
        sql += " ORDER BY d.horodatage DESC, d.id DESC LIMIT 5000"
        return {"especes": especes(con), "lignes": [ligne_detection(r) for r in con.execute(sql, params)]}


def heatmap(periode="7d", espece=None):
    """Une ligne par jour (le plus récent en premier), 24 colonnes ; les jours vides sont inclus."""
    with connect() as con:
        fin = datetime.fromisoformat(jour_reference(con))
        nb_jours = {"7d": 7, "30d": 30}.get(periode, 7)
        jours = [(fin - timedelta(days=i)).date().isoformat() for i in range(nb_jours)]
        grille = {j: [0] * 24 for j in jours}
        sql = (
            "SELECT date(d.horodatage), cast(strftime('%H', d.horodatage) AS int), count(*) "
            "FROM detection d JOIN espece e ON e.id = d.espece_id "
            "WHERE date(d.horodatage) BETWEEN ? AND ?"
        )
        params = [jours[-1], jours[0]]
        if espece and espece != "all":
            sql += " AND e.code = ?"
            params.append(espece)
        for jour, heure, n in con.execute(sql + " GROUP BY 1, 2", params):
            grille[jour][heure] = n
        return {"especes": especes(con), "jours": [{"jour": j, "heures": grille[j]} for j in jours]}


def efficacite_de(con):
    """Pour chaque espèce : nombre moyen de détections dans les 10 min avant et après un cri."""
    res = []
    for e in con.execute("SELECT id, code FROM espece ORDER BY id").fetchall():
        row = con.execute(
            f"""
            SELECT count(*) AS n,
              avg((SELECT count(*) FROM detection x WHERE x.espece_id = :id
                   AND x.horodatage >= strftime('%Y-%m-%dT%H:%M:%S', em.horodatage, '-{FENETRE_MIN} minutes')
                   AND x.horodatage <  strftime('%Y-%m-%dT%H:%M:%S', em.horodatage))) AS avant,
              avg((SELECT count(*) FROM detection x WHERE x.espece_id = :id
                   AND x.horodatage >  strftime('%Y-%m-%dT%H:%M:%S', em.horodatage)
                   AND x.horodatage <= strftime('%Y-%m-%dT%H:%M:%S', em.horodatage, '+{FENETRE_MIN} minutes'))) AS apres
            FROM emission em JOIN detection d ON d.id = em.detection_id
            WHERE d.espece_id = :id
            """,
            {"id": e["id"]},
        ).fetchone()
        avant, apres = row["avant"] or 0, row["apres"] or 0
        variation = round(100 * (apres - avant) / avant) if avant else 0
        if variation <= -50:
            label = "Forte baisse"
        elif variation <= -25:
            label = "Baisse modérée"
        elif variation < 0:
            label = "Effet faible"
        else:
            label = "Aucun effet"
        res.append({
            "espece": e["code"], "avant": round(avant, 1), "apres": round(apres, 1),
            "variation": variation, "label": label, "nbCris": row["n"],
        })
    return res


def efficacite():
    with connect() as con:
        return {"especes": especes(con), "fenetre": FENETRE_MIN, "resultats": efficacite_de(con)}


def recommandations_de(con):
    recos = []
    noms = {e["code"]: e for e in especes(con)}

    # 1. Espèce la plus active et son créneau de pointe (7 derniers jours)
    top = con.execute(
        "SELECT e.code, count(*) n FROM detection d JOIN espece e ON e.id = d.espece_id "
        "WHERE d.horodatage >= strftime('%Y-%m-%dT%H:%M:%S', (SELECT max(horodatage) FROM detection), '-7 days') "
        "GROUP BY e.code ORDER BY n DESC LIMIT 1"
    ).fetchone()
    if top:
        h = con.execute(
            "SELECT cast(strftime('%H', d.horodatage) AS int) h, count(*) n FROM detection d "
            "JOIN espece e ON e.id = d.espece_id WHERE e.code = ? GROUP BY h ORDER BY n DESC LIMIT 1",
            (top["code"],),
        ).fetchone()
        court = noms[top["code"]]["nomCourt"]
        recos.append({
            "priorite": "haute",
            "titre": f"{court}s très actifs vers {h['h']:02d} h" if top["code"] == "quelea"
                     else f"{court} très actif vers {h['h']:02d} h",
            "detail": f"Pic entre {h['h']:02d} h et {h['h'] + 1:02d} h.",
            "action": f"inspectez la parcelle avant {h['h']:02d} h.",
        })

    # 2. Espèce sur laquelle le cri marche le moins
    eff = [e for e in efficacite_de(con) if e["nbCris"] > 0]
    if eff:
        faible = max(eff, key=lambda e: e["variation"])
        if faible["variation"] > -25:
            rongeur = faible["espece"] == "rat_roussard"
            recos.append({
                "priorite": "moyenne",
                "titre": f"Le cri a peu d’effet sur le {noms[faible['espece']]['nom'].lower()}",
                "detail": (f"Baisse d’environ {abs(faible['variation'])} % après le cri."
                           if faible["variation"] < 0 else
                           f"Aucune baisse après le cri ({faible['variation']:+d} %)."),
                "action": "cherchez les terriers et débroussaillez les bordures." if rongeur
                          else "essayez un autre cri de prédateur pour cette espèce.",
            })

    # 3. Risque d'habituation : un même cri très utilisé sur la dernière journée
    cri = con.execute(
        "SELECT c.predateur, count(*) n FROM emission em JOIN cri c ON c.id = em.cri_id "
        "WHERE em.horodatage >= strftime('%Y-%m-%dT%H:%M:%S', (SELECT max(horodatage) FROM emission), '-1 day') "
        "GROUP BY c.id ORDER BY n DESC LIMIT 1"
    ).fetchone()
    if cri and cri["n"] >= 10:
        recos.append({
            "priorite": "surveiller",
            "titre": "Risque d’habituation",
            "detail": f"Le cri « {cri['predateur']} » a été joué {cri['n']} fois en 24 h.",
            "action": "alternez plusieurs cris de prédateurs.",
        })

    if not recos:
        recos.append({"priorite": "surveiller", "titre": "Rien à signaler",
                      "detail": "Pas encore assez de détections.", "action": "laissez le système écouter."})
    return recos


def recommandations():
    with connect() as con:
        return {"recommandations": recommandations_de(con)}


def journee(jour=None):
    with connect() as con:
        jours = [r[0] for r in con.execute(
            "SELECT DISTINCT date(horodatage) FROM detection ORDER BY 1 DESC LIMIT 60")]
        if jour not in jours:
            jour = jours[min(1, len(jours) - 1)] if jours else None  # par défaut, la dernière journée complète
        lignes = []
        for r in con.execute(DETECTION_SQL + " WHERE date(d.horodatage) = ? ORDER BY d.horodatage, d.id", (jour,)):
            t = datetime.fromisoformat(r["horodatage"])
            lignes.append({
                "t": t.hour * 3600 + t.minute * 60 + t.second,
                "espece": r["espece"], "confiance": round(r["confiance"] * 100), "cri": bool(r["cri"]),
            })
        return {"especes": especes(con), "jour": jour, "jours": jours, "detections": lignes}


def previsions(espece=None):
    """Moyenne par heure des derniers jours complets, vérifiée sur les jours déjà passés."""
    with connect() as con:
        maintenant = datetime.now()
        reference = datetime.fromisoformat(jour_reference(con)).date()
        sql = ("SELECT date(d.horodatage), cast(strftime('%H', d.horodatage) AS int), count(*) "
               "FROM detection d JOIN espece e ON e.id = d.espece_id WHERE date(d.horodatage) < ?")
        params = [reference.isoformat()]
        if espece and espece != "all":
            sql += " AND e.code = ?"
            params.append(espece)
        compte = {(j, h): n for j, h, n in con.execute(sql + " GROUP BY 1, 2", params)}
        premier = con.execute("SELECT min(date(horodatage)) FROM detection").fetchone()[0]

        def jours_avant(fin, n):
            """Les n jours avant `fin`, sans remonter avant le début des mesures."""
            js = [(fin - timedelta(days=i)).isoformat() for i in range(1, n + 1)]
            return [j for j in js if premier and j >= premier]

        def profil(js):
            return [sum(compte.get((j, h), 0) for j in js) / len(js) if js else 0 for h in range(24)]

        base = jours_avant(reference, HISTORIQUE_J)
        moyenne = profil(base)
        heures = []
        for i in range(24):
            h = (maintenant.hour + 1 + i) % 24
            heures.append({
                "heure": h, "demain": maintenant.hour + 1 + i >= 24, "attendu": round(moyenne[h], 1),
                "presence": round(100 * sum((j, h) in compte for j in base) / len(base)) if base else 0,
            })

        # Contrôle : pour chaque jour passé, on prévoit avec les seuls jours qui le précèdent
        captees = total = testes = 0
        for jour in jours_avant(reference, TEST_J):
            avant = jours_avant(datetime.fromisoformat(jour).date(), HISTORIQUE_J)
            if len(avant) < 7:
                continue
            p = profil(avant)
            top = sorted(range(24), key=lambda h: -p[h])[:CRENEAUX]
            testes += 1
            captees += sum(compte.get((jour, h), 0) for h in top)
            total += sum(compte.get((jour, h), 0) for h in range(24))
        return {
            "especes": especes(con), "heures": heures, "joursUtilises": len(base),
            "controle": {"jours": testes, "creneaux": CRENEAUX, "hasard": round(100 * CRENEAUX / 24),
                         "captees": round(100 * captees / total) if total else None},
        }


ROUTES = {
    "/api/overview": lambda q: overview(),
    "/api/detections": lambda q: detections(q.get("periode", ["today"])[0], q.get("espece", [None])[0]),
    "/api/heatmap": lambda q: heatmap(q.get("periode", ["7d"])[0], q.get("espece", [None])[0]),
    "/api/efficacite": lambda q: efficacite(),
    "/api/journee": lambda q: journee(q.get("jour", [None])[0]),
    "/api/previsions": lambda q: previsions(q.get("espece", [None])[0]),
    "/api/recommandations": lambda q: recommandations(),
}


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlparse(self.path)
        route = ROUTES.get(url.path)
        if not route:
            if not url.path.startswith("/api/") and (DIST / "index.html").is_file():
                return self._fichier(unquote(url.path))
            return self._send(404, {"erreur": "route inconnue"})
        try:
            code, data = 200, route(parse_qs(url.query))
        except Exception as exc:  # renvoyé au navigateur pour faciliter le débogage
            code, data = 500, {"erreur": str(exc)}
        self._send(code, data)

    def _fichier(self, chemin):
        """Sert le site compilé ; toute adresse inconnue renvoie index.html (routes Angular)."""
        f = (DIST / chemin.lstrip("/")).resolve()
        if not f.is_relative_to(DIST.resolve()) or not f.is_file():
            f = DIST / "index.html"
        # Types fixés ici : sous Windows, le registre peut donner un mauvais type aux .js
        types = {".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8",
                 ".svg": "image/svg+xml", ".wav": "audio/wav", ".mp3": "audio/mpeg"}
        self._repondre(200, types.get(f.suffix) or mimetypes.guess_type(f.name)[0]
                       or "application/octet-stream", f.read_bytes())

    def _send(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self._repondre(code, "application/json; charset=utf-8", body)

    def _repondre(self, code, type_, body):
        try:
            self.send_response(code)
            self.send_header("Content-Type", type_)
            if type_.startswith("application/json"):
                self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except ConnectionError:
            pass  # page fermée avant la réponse

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--db", default=str(DEFAULT_DB))
    p.add_argument("--port", type=int, default=8000)
    a = p.parse_args()
    DB_PATH = Path(a.db).resolve()
    print(f"API AgriGuard : http://localhost:{a.port}  (base : {DB_PATH})")
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()
