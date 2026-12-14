# Lancer le tableau de bord AgriGuard

## Première installation (chaque membre du groupe)

Il faut Node.js et Python. La base `agriguard.db` n'est pas dans le dépôt git : chacun la crée chez soi.

```
npm install
python api/generer_base.py
```

La deuxième commande crée `../agriguard.db` avec 30 jours de données **simulées**.
On peut la relancer à tout moment pour avoir des données jusqu'à aujourd'hui (l'ancienne base est sauvegardée).

## Démarrage

Ouvrir **3 terminaux** dans ce dossier (`Dashboard`) :

| Terminal | Commande | Rôle |
|---|---|---|
| 1 | `python api/server.py` | API qui lit `../agriguard.db` (port 8000) |
| 2 | `npm start` | Tableau de bord Angular |
| 3 | `python api/simulateur.py` | *(optionnel)* ajoute de fausses détections en direct |

Puis ouvrir **http://localhost:4200**. Le tableau de bord se met à jour tout seul toutes les 5 secondes.

- Arrêter un programme : `Ctrl+C` dans son terminal.
- Remettre la base comme avant la simulation : `python api/simulateur.py --restaurer`
- Utiliser une autre base : `python api/server.py --db chemin/vers/base.db`

## Brancher la vraie base
Le vrai programme de détection doit écrire dans les mêmes tables que le simulateur :
une ligne dans `detection` (espece_id, horodatage `AAAA-MM-JJTHH:MM:SS`, confiance entre 0 et 1, duree_s),
et une ligne dans `emission` quand un cri est joué. Rien d'autre à changer côté tableau de bord.
