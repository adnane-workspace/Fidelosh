# API REST

Toutes les routes se trouvent sous `/api`. Les corps de requête sont en JSON, sauf indication contraire. Une connexion émet le cookie de session `fidelosh_session`. Envoyez-le sur les routes privées depuis la même origine. Les erreurs JSON utilisent `error` et, pour une erreur de validation, peuvent inclure `fields`.

## Public et comptes

| Méthode et chemin | Accès et données |
| --- | --- |
| GET `/health` | Public. État de l’API et de PostgreSQL. |
| GET `/auth/me` | Utilisateur et liste de ses espaces, ou utilisateur nul. |
| POST `/auth/register` | `name`, `email`, `password`, `type` (`merchant` ou `customer`). Pour un marchand, ajouter `business`. |
| POST `/auth/login` | `email` et `password`. |
| POST `/auth/logout` | Supprime la session courante. |
| POST `/auth/invite` | Acceptation avec `token`, `name`, `password`. Si l’adresse a déjà un compte équipe, connectez-vous d’abord avec ce compte. |
| GET `/public/:slug` | Commerce actif, programmes actifs et récompenses. |
| POST `/public/:slug/join` | Client. `programId` renvoie l’identifiant de la carte, y compris si la carte existe déjà. |
| GET `/customer/cards` | Toutes les cartes du client connecté. |
| GET `/customer/cards/:card` | Carte, récompenses et 50 derniers mouvements. |

Un objet commerce accepte `name`, `category` (café, restaurant, boulangerie, salon de beauté, barbier ou commerce), `description`, `color` au format hexadécimal et `logo` (URL HTTPS ou valeur nulle).

## Commerce et équipe

Préfixe `/tenants/:tenant`. Les routes de gestion sont réservées au marchand propriétaire. Les routes scanner sont aussi ouvertes aux employés de cet espace.

| Méthode et suffixe | Données |
| --- | --- |
| GET `/dashboard` | Indicateurs, activité sur sept jours et opérations récentes. |
| GET / POST `/businesses` | Lister les commerces ou créer un commerce. |
| PATCH `/businesses/:id` | Modifier l’identité visuelle avec l’objet commerce. |
| GET `/businesses/:id/qr` | Télécharger le QR public au format PNG. |
| GET / POST `/programs` | Lister ou créer avec `businessId`, `name`, `kind` (`points`, `stamps`), `spendMinor`, `reward` et `cost`. Utilisez `spendMinor: 1` pour les tampons. |
| PATCH `/programs/:id` | Enregistrer `name`, `active` et `spendMinor`. |
| POST `/programs/:id/rewards` | Ajouter une récompense avec `name` et `cost`. |
| PATCH `/programs/:id/rewards/:reward` | Modifier le nom ou le seuil de la récompense avec `name` et `cost`. |
| GET `/customers` | Liste paginée. Paramètres `q`, `sort` et `page`. |
| GET `/transactions` | Même pagination, filtre `filter=earn` ou `filter=redeem`. |
| GET / POST `/staff` | Liste de l’équipe ou création d’un lien d’invitation avec `email`. |
| DELETE `/staff/:id` | Retirer l’accès d’un membre. |
| GET `/scanner/:code` | Identifier une carte, son solde et les récompenses. Le code est la partie qui suit `fidelosh:` dans le QR. |
| POST `/scanner/:code/transactions` | Enregistrer un crédit ou un échange. |

Exemple de crédit avec `Idempotency-Key: <UUID>` :

```json
{ "kind": "earn", "amount": 2599 }
```

Cet exemple crédite un achat de 25,99 MAD pour un programme à points. Pour les tampons, `amount` désigne le nombre de tampons. Pour un échange, transmettez `{"kind":"redeem","rewardId":"<UUID>"}` avec une nouvelle clé. Réutilisez la même clé après une réponse perdue. Un rejeu exact répond `200` avec `replay: true`. Une création répond `201`. Une clé réutilisée avec un autre contenu ou un solde insuffisant donne `409`.

## Administration et Wallet

| Méthode et chemin | Données |
| --- | --- |
| GET `/admin` | Super administrateur. Statistiques, commerces, utilisateurs, plans et journal d’audit. Les listes de gestion affichent au plus 100 entrées récentes. |
| PUT `/admin/plans/:code` | Créer ou renommer un plan avec `name`. |
| PATCH `/admin/businesses/:id` | Activer/suspendre avec `active` ou affecter un `plan` au marchand du commerce. |
| PATCH `/admin/users/:id` | Activer/désactiver un compte avec `active`. |
| GET `/wallet/status` | Modes `live`, `mock` ou `disabled`. |
| POST `/customer/cards/:id/wallet/:provider` | Client propriétaire. `google` renvoie `url` ou une réponse de simulation, `apple` renvoie le fichier signé. |
| POST / DELETE `/wallet/apple/v1/devices/:device/registrations/:type/:serial` | Inscription et suppression Apple avec `Authorization: ApplePass <token>`. Inscription avec `pushToken`. |
| GET `/wallet/apple/v1/devices/:device/registrations/:type` | Pass modifiés pour ce terminal, avec `passesUpdatedSince` facultatif. |
| GET `/wallet/apple/v1/passes/:type/:serial` | Téléchargement actualisé avec l’autorisation du pass. |
| POST `/wallet/apple/v1/log` | Accusé de réception des journaux du client Wallet. |

Les mutations authentifiées peuvent répondre `401` ou `403`. Les ressources hors périmètre répondent `404`. Un programme suspendu refuse les opérations de fidélité.
