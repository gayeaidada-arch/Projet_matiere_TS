"""
Simulateur de détections pour tester le tableau de bord en direct.

Ajoute une fausse détection dans agriguard.db toutes les quelques secondes,
avec l'heure actuelle, comme le ferait le vrai programme de détection.
Si la confiance dépasse le seuil de l'espèce, un cri est "émis" (table emission).

Lancement :  python api/simulateur.py               (une détection toutes les 3 à 8 s)
             python api/simulateur.py --intervalle 2
Arrêt : Ctrl+C

Au premier lancement, une copie de la base est faite (agriguard.db.bak).
Pour revenir à la base d'origine : python api/simulateur.py --restaurer
"""
import argparse
import random
import shutil
import sqlite3
import time
from datetime import datetime
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parents[2] / "agriguard.db"

# Poids : le quéléa est le plus fréquent
POIDS = {"quelea": 5, "moineau_dore": 3, "rat_roussard": 2}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--db", default=str(DEFAULT_DB))
    p.add_argument("--intervalle", type=float, default=None, help="secondes entre deux détections")
    p.add_argument("--restaurer", action="store_true", help="remet la base telle qu'avant la simulation")
    a = p.parse_args()

    db = Path(a.db).resolve()
    sauvegarde = db.with_suffix(db.suffix + ".bak")

    if a.restaurer:
        if not sauvegarde.exists():
            print("Aucune sauvegarde trouvée, rien à restaurer.")
            return
        shutil.copy2(sauvegarde, db)
        print(f"Base restaurée depuis {sauvegarde.name}.")
        return

    if not sauvegarde.exists():
        shutil.copy2(db, sauvegarde)
        print(f"Sauvegarde créée : {sauvegarde.name}")

    con = sqlite3.connect(db)
    especes = con.execute("SELECT id, code, nom, seuil_confiance, cri_id FROM espece").fetchall()
    poids = [POIDS.get(e[1], 1) for e in especes]
    print(f"Simulation en cours sur {db.name}… (Ctrl+C pour arrêter)")

    try:
        while True:
            esp_id, code, nom, seuil, cri_id = random.choices(especes, weights=poids)[0]
            maintenant = datetime.now().strftime("%Y-%m-%dT%H:%M:%S")
            confiance = round(random.uniform(0.45, 0.98), 2)
            duree = round(random.uniform(1.0, 3.2), 1)

            cur = con.execute(
                "INSERT INTO detection (espece_id, horodatage, confiance, duree_s) VALUES (?, ?, ?, ?)",
                (esp_id, maintenant, confiance, duree),
            )
            cri = confiance >= (seuil or 0.7) and cri_id is not None
            if cri:
                con.execute(
                    "INSERT INTO emission (detection_id, cri_id, horodatage) VALUES (?, ?, ?)",
                    (cur.lastrowid, cri_id, maintenant),
                )
            con.commit()
            print(f"{maintenant[11:]}  {nom:<25} {confiance:.0%}  cri : {'oui' if cri else 'non'}")
            time.sleep(a.intervalle or random.uniform(3, 8))
    except KeyboardInterrupt:
        print("\nSimulation arrêtée.")
    finally:
        con.close()


if __name__ == "__main__":
    main()
