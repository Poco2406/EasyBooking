# Tests automatisés — Backend EasyBooking

Outils : **Vitest** (lanceur de tests), **Supertest** (requêtes HTTP sur l'API),
**mongodb-memory-server** (vraie base MongoDB lancée en mémoire, aucune installation nécessaire).

## Lancer les tests

```bash
cd backend
npm install

npm test                  # toute la suite
npm run test:unit         # tests unitaires
npm run test:integration  # tests d'intégration
npm run test:security     # tests de sécurité
npm run test:performance  # tests de performance
npm run test:coverage     # avec couverture de code (rapport HTML dans coverage/index.html)
npm run test:report       # couverture + exports JUnit/JSON dans test-results/ (pour la fiche de tests)
                          # (les tests de performance sont lancés à part, sans couverture,
                          #  pour que la mesure de couverture ne fausse pas les temps)
```

Aucun fichier `.env` n'est nécessaire : les variables de test sont définies dans `vitest.config.mts`.

## Organisation

| Dossier | Type | Fichiers | Cas de test |
|---|---|---|---|
| `tests/unit/` | Unitaires : fonctions isolées, base de données simulée (mocks) | middleware JWT, contrôleurs auth et réservation, modèles | 52 |
| `tests/integration/` | Intégration : API + vraie base MongoDB | auth, chambres et filtres, réservations, parcours complet | 43 |
| `tests/security/` | Sécurité : injections, JWT, IDOR, cookies, en-têtes, force brute | `security.test.ts` | 27 |
| `tests/performance/` | Performance : temps de réponse, débit, endurance, concurrence | `performance.test.ts` | 12 |
| `tests/helpers/` | Outils partagés (base en mémoire, jeux de données, faux req/res) | | |

Chaque cas porte un identifiant (`UT-…`, `IT-…`, `SEC-…`, `PERF-…`) à reprendre dans la fiche de tests.
Les mesures de performance sont exportées dans `test-results/performance.json`.

## Anomalies détectées (tests `[ANOMALIE]`)

Ces tests utilisent `it.fails` : ils décrivent le comportement **attendu**, et Vitest les compte
comme « expected fail » tant que le bug existe. Une fois le bug corrigé, le test devient rouge :
il suffit alors de remplacer `it.fails` par `it`.

| ID | Gravité | Anomalie |
|---|---|---|
| PERF-12 | Critique | Double réservation : 10 réservations simultanées du même créneau, jusqu'à 10 acceptées (vérification puis création non atomiques) |
| SEC-23 | Haute | Pas de limitation des tentatives de connexion (`express-rate-limit` installé mais non utilisé) |
| SEC-24 | Moyenne | Énumération des e-mails par le temps de réponse (~170 ms d'écart : bcrypt n'est exécuté que si l'e-mail existe) |
| SEC-22 | Moyenne | JSON mal formé : page HTML avec pile d'appels et chemins du serveur (pas de gestionnaire d'erreurs global) |
| SEC-15 | Faible | Un JWT copié reste valide après la déconnexion, jusqu'à son expiration |
| IT-BOOK-09 | Moyenne | Réservation possible dans le passé |
