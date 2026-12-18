# Products API — Express + MongoDB + Redis

API REST en Node.js/Express qui importe les produits de [dummyjson.com](https://dummyjson.com/products) dans MongoDB et les expose avec pagination. Les réponses de `/products` sont mises en cache dans Redis en se basant sur l'URL complète de la requête.

Chaque réponse de `/products` contient :

- `cache` : `"HIT"` si la réponse vient de Redis, `"MISS"` si elle vient de MongoDB.
- `duration` : durée de traitement de la requête en millisecondes (recherche Redis pour un HIT, requête MongoDB pour un MISS).

## Stack

- **Node.js** (>= 18, testé avec Node 22)
- **Express 5**
- **MongoDB 7** (driver officiel `mongodb`)
- **Redis 7** (client officiel `redis`)
- **Docker Compose** pour lancer MongoDB et Redis localement

## Démarrage rapide

```bash
# 1. Installer les dépendances
npm install

# 2. Lancer MongoDB et Redis
docker compose up -d

# 3. (Optionnel) Copier la configuration
cp .env.example .env

# 4. Démarrer l'API
npm start
```

L'API écoute sur `http://localhost:3000`.

```bash
# 5. Importer les produits dummyjson dans MongoDB
curl -X POST http://localhost:3000/seed/products

# 6. Récupérer des produits
curl "http://localhost:3000/products?limit=5&skip=0"
```

## Endpoints

### `POST /seed/products` (ou `GET /seed/products`)

Récupère tous les produits de `https://dummyjson.com/products?limit=0` et les insère dans MongoDB **s'ils n'existent pas déjà** (upsert sur l'`id`).

L'opération est idempotente : relancer le seed ne crée pas de doublons et ne modifie pas les documents existants. Le cache `/products` est vidé après l'import.

Exemple de réponse :

```json
{
  "message": "Products seeded",
  "fetched": 194,
  "inserted": 194,
  "existing": 0,
  "total": 194,
  "cacheInvalidated": 0
}
```

### `GET /products?limit=30&skip=0`

Retourne une page de produits triés par `id` depuis MongoDB.

| Paramètre | Défaut | Contraintes |
|-----------|--------|-------------|
| `limit`   | `30`   | entier entre 1 et 100 |
| `skip`    | `0`    | entier >= 0 |

Exemple :

```bash
curl "http://localhost:3000/products?limit=2&skip=0"
```

Première requête (MISS, données lues dans MongoDB) :

```json
{
  "products": [
    { "id": 1, "title": "Essence Mascara Lash Princess", "...": "..." },
    { "id": 2, "title": "Eyeshadow Palette with Mirror", "...": "..." }
  ],
  "total": 194,
  "limit": 2,
  "skip": 0,
  "cache": "MISS",
  "duration": 13.67
}
```

Deuxième requête identique (HIT, données lues dans Redis) :

```json
{
  "products": ["..."],
  "total": 194,
  "limit": 2,
  "skip": 0,
  "cache": "HIT",
  "duration": 1.94
}
```

Le header `X-Cache: HIT|MISS` est également renvoyé.

### `GET /health`

Vérification simple de l'état de l'API : `{ "status": "ok", "uptime": 12.34 }`.

## Fonctionnement du cache

Le middleware [`src/middleware/products-cache.js`](src/middleware/products-cache.js) intercepte toutes les requêtes dont l'URL commence par `/products` :

1. La clé Redis est `cache:` + l'URL originale complète, par exemple `cache:/products?limit=5&skip=10`.
2. Si la clé existe → la réponse JSON est servie depuis Redis avec `cache: "HIT"`.
3. Sinon → la route interroge MongoDB, la réponse (sans `cache`/`duration`) est stockée dans Redis avec un TTL, puis renvoyée avec `cache: "MISS"`.
4. Le seed invalide les clés `cache:/products*` pour éviter des données périmées.

Le TTL est configurable via `CACHE_TTL` (60 secondes par défaut).

Si Redis n'est pas disponible, l'API continue de fonctionner : les réponses sont alors toutes des `MISS` et un avertissement est écrit dans les logs.

## Variables d'environnement

Voir [`.env.example`](.env.example).

| Variable | Défaut | Description |
|----------|--------|-------------|
| `PORT` | `3000` | Port HTTP de l'API |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017` | URI MongoDB |
| `MONGODB_DB` | `products_db` | Nom de la base |
| `MONGODB_COLLECTION` | `products` | Nom de la collection |
| `REDIS_URL` | `redis://127.0.0.1:6379` | URI Redis |
| `CACHE_TTL` | `60` | Durée de vie du cache en secondes |
| `DUMMYJSON_URL` | `https://dummyjson.com/products?limit=0` | Source des produits |

## Structure du projet

```
.
├── docker-compose.yml        # MongoDB + Redis
├── .env.example
├── package.json
└── src
    ├── server.js             # Application Express + démarrage
    ├── config.js             # Configuration / chargement du .env
    ├── db.js                 # Connexion MongoDB
    ├── cache.js              # Connexion Redis
    ├── middleware
    │   └── products-cache.js # Cache URL-based + champs cache/duration
    ├── routes
    │   └── index.js          # /seed/products et /products
    ├── services
    │   └── seed.js           # Import dummyjson -> MongoDB
    └── scripts
        └── seed-cli.js       # npm run seed (import sans passer par l'API)
```

## Scripts

| Commande | Description |
|----------|-------------|
| `npm start` | Démarre l'API |
| `npm run dev` | Démarre l'API avec rechargement automatique |
| `npm run seed` | Importe les produits directement en ligne de commande |

## Licence

MIT
