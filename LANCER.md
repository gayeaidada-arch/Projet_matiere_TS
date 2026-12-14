# Lancer AgriGuard

Il faut **Python 3** et **Node.js** (https://nodejs.org). Dans ce dossier :

```
python lancer.py
```

C'est tout. La commande crée la base si elle manque, installe et compile le site la première fois
(quelques minutes), puis ouvre **http://localhost:8000**. `Ctrl+C` pour arrêter.

| Commande | Effet |
|---|---|
| `python lancer.py --actualiser` | remplace les données par 30 jours **simulés** jusqu'à maintenant (l'ancienne base est sauvegardée) |
| `python lancer.py --simuler` | ajoute de fausses détections en direct, pour montrer les alertes |
| `python lancer.py --port 8080` | utilise un autre port |
| `python api/simulateur.py --restaurer` | remet la base comme avant la simulation |

Le jour d'une présentation, lancez d'abord avec `--actualiser`.

La base `agriguard.db` est dans le dossier **parent** du projet et n'est pas dans git : chacun a la sienne.

## Modifier le site

Dans deux terminaux : `python api/server.py`, puis `npm install` et `npm start`.
Ouvrir http://localhost:4200 : la page se recharge à chaque modification.

## Brancher la vraie base

Le vrai programme de détection doit écrire dans les mêmes tables que le simulateur :
une ligne dans `detection` (espece_id, horodatage `AAAA-MM-JJTHH:MM:SS`, confiance entre 0 et 1, duree_s),
et une ligne dans `emission` quand un cri est joué. Rien d'autre à changer côté site.

## Ce qui est réel et ce qui est simulé

- Les détections créées par `generer_base.py` sont **simulées** : les pages Efficacité et Prévisions
  montrent alors les hypothèses du générateur, pas un résultat mesuré sur le terrain.
- Le laboratoire analyse de vrais sons, mais ne reconnaît pas les espèces.
