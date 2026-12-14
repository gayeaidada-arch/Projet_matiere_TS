"""
Génère des données de démonstration SIMULÉES (mais plausibles) dans agriguard.db.

Lancement :  python api/generer_base.py              (30 jours jusqu'à maintenant)
             python api/generer_base.py --jours 60 --graine 7

Crée la base si elle n'existe pas. Sinon, une copie datée est faite avant de
remplacer les détections et les émissions ; les tables espece et cri sont gardées.

Hypothèses du modèle (à ajuster ci-dessous) :
  - quéléa : bandes, surtout tôt le matin et en fin d'après-midi, rien la nuit ;
  - moineau doré : toute la journée, creux aux heures chaudes ;
  - rat roussard : surtout aube et crépuscule, un peu la nuit ;
  - un animal reste un moment (« visite ») et déclenche plusieurs détections ;
  - le cri est joué quand la présence est confirmée, et peut écourter la visite.
"""
import argparse
import random
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parents[2] / "agriguard.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS cri(
  id INTEGER PRIMARY KEY, predateur TEXT UNIQUE NOT NULL,
  fichier_audio TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS espece(
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, nom TEXT NOT NULL,
  nom_scientifique TEXT, type TEXT CHECK(type IN ('oiseau','rongeur')),
  seuil_confiance REAL DEFAULT 0.7, cri_id INTEGER REFERENCES cri(id));
CREATE TABLE IF NOT EXISTS detection(
  id INTEGER PRIMARY KEY, espece_id INTEGER NOT NULL REFERENCES espece(id),
  horodatage TEXT NOT NULL, confiance REAL NOT NULL, duree_s REAL);
CREATE TABLE IF NOT EXISTS emission(
  id INTEGER PRIMARY KEY,
  detection_id INTEGER UNIQUE NOT NULL REFERENCES detection(id),
  cri_id INTEGER NOT NULL REFERENCES cri(id), horodatage TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_detection_espece_date ON detection(espece_id, horodatage);
INSERT OR IGNORE INTO cri VALUES
  (1, 'Épervier shikra', 'cris/shikra.wav'), (2, 'Chouette effraie', 'cris/effraie.wav');
INSERT OR IGNORE INTO espece VALUES
  (1, 'quelea', 'Travailleur à bec rouge', 'Quelea quelea', 'oiseau', 0.7, 1),
  (2, 'moineau_dore', 'Moineau doré', 'Passer luteus', 'oiseau', 0.7, 1),
  (3, 'rat_roussard', 'Rat roussard', 'Arvicanthis niloticus', 'rongeur', 0.7, 2);
"""

# heures : (poids, heure moyenne, écart-type en h) ; visites : nombre moyen par jour
# duree : minutes ; ecart : minutes entre détections ; fuite : proba de partir après un cri
PROFILS = {
    "quelea": dict(visites=4.5, heures=[(5, 7.8, 0.7), (4, 17.3, 0.8), (1, 12.0, 2.5)],
                   plage=(6.7, 18.9), duree=(10, 35), ecart=2.2, confiance=(8, 3), fuite=0.60),
    "moineau_dore": dict(visites=3.5, heures=[(4, 9.2, 1.3), (3, 16.2, 1.3), (2, 12.5, 2.5)],
                         plage=(6.9, 18.8), duree=(8, 25), ecart=2.8, confiance=(7, 3), fuite=0.40),
    "rat_roussard": dict(visites=2.6, heures=[(4, 19.2, 1.0), (3, 6.4, 0.8), (2, 23.5, 2.2)],
                         plage=None, duree=(8, 25), ecart=3.2, confiance=(6, 3), fuite=0.10),
}


def heure_visite(rng, p):
    while True:
        _, mu, sigma = rng.choices(p["heures"], weights=[h[0] for h in p["heures"]])[0]
        h = rng.gauss(mu, sigma)
        if p["plage"] is None:
            return h % 24
        if p["plage"][0] <= h <= p["plage"][1]:
            return h


def generer(rng, especes, debut, fin):
    """Renvoie [(horodatage, espece_id, confiance, duree_s, cri_id ou None)] trié par date."""
    lignes = []
    for esp_id, code, seuil, cri_id in especes:
        p = PROFILS.get(code)
        if not p:
            continue
        occupe = debut  # une seule visite à la fois par espèce
        departs = []
        jour = debut
        while jour <= fin:
            intensite = rng.lognormvariate(0, 0.35)  # jours calmes et jours chargés
            n = min(12, max(0, round(rng.gauss(p["visites"] * intensite, 1))))
            departs += [jour + timedelta(hours=heure_visite(rng, p)) for _ in range(n)]
            jour += timedelta(days=1)
        for t in sorted(departs):
            if t < occupe:
                continue
            depart = t + timedelta(minutes=rng.uniform(*p["duree"]))
            vues, dernier_cri = 0, None
            while t < depart and t <= fin:
                confiance = min(0.98, max(0.4, rng.betavariate(*p["confiance"])))
                confiance = round(confiance, 2)
                vues += 1
                cri = (cri_id is not None and confiance >= seuil and vues >= 3
                       and (dernier_cri is None or t - dernier_cri > timedelta(minutes=8)))
                duree = round(min(6.0, max(0.5, rng.lognormvariate(0.55, 0.4))), 1)
                lignes.append((t.strftime("%Y-%m-%dT%H:%M:%S"), esp_id, confiance, duree,
                               cri_id if cri else None))
                if cri:
                    dernier_cri = t
                    if rng.random() < p["fuite"]:
                        depart = min(depart, t + timedelta(minutes=rng.uniform(0.5, 3)))
                t += timedelta(minutes=0.2 + rng.expovariate(1 / p["ecart"]))
            occupe = depart + timedelta(minutes=15)
    return sorted(lignes, key=lambda x: x[:2])


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--db", default=str(DEFAULT_DB))
    a.add_argument("--jours", type=int, default=30)
    a.add_argument("--graine", type=int, default=42, help="même graine = même tirage")
    a = a.parse_args()
    if a.jours < 1:
        raise SystemExit("--jours doit être supérieur ou égal à 1")

    db = Path(a.db).resolve()
    maintenant = datetime.now()
    marque = maintenant.strftime("%Y%m%d-%H%M%S")
    existait = db.exists()
    con = sqlite3.connect(db)
    if existait:
        copie = db.with_name(f"{db.stem}.avant-{marque}.db")
        dest = sqlite3.connect(copie)
        con.backup(dest)
        dest.close()
        print(f"Ancienne base sauvegardée : {copie.name}")

    con.executescript(SCHEMA)
    especes = con.execute("SELECT id, code, coalesce(seuil_confiance, 0.7), cri_id FROM espece").fetchall()
    minuit = maintenant.replace(hour=0, minute=0, second=0, microsecond=0)
    lignes = generer(random.Random(a.graine), especes, minuit - timedelta(days=a.jours - 1), maintenant)

    with con:
        con.execute("DELETE FROM emission")
        con.execute("DELETE FROM detection")
        for i, (h, esp, conf, duree, cri) in enumerate(lignes, 1):
            con.execute("INSERT INTO detection VALUES (?, ?, ?, ?, ?)", (i, esp, h, conf, duree))
            if cri is not None:
                con.execute("INSERT INTO emission (detection_id, cri_id, horodatage) VALUES (?, ?, ?)", (i, cri, h))
    con.close()

    # La sauvegarde du simulateur ne correspond plus : on l'écarte pour que
    # « simulateur.py --restaurer » ne ramène pas l'ancienne base.
    bak = db.with_suffix(db.suffix + ".bak")
    if bak.exists():
        bak.rename(db.with_name(f"{db.stem}.bak-{marque}.db"))

    print(f"{len(lignes)} détections simulées, {sum(l[4] is not None for l in lignes)} cris, sur {a.jours} jours.")


if __name__ == "__main__":
    main()
