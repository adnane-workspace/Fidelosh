# Fidelosh

Fidelosh est un espace de fidélité multi-commerce en JavaScript. React/Vite sert l’interface, Express expose l’API et PostgreSQL conserve les comptes, les cartes, les transactions et les tâches Wallet. Drizzle définit le schéma, génère les migrations et exécute les requêtes paramétrées.

## Démarrage local

Prérequis : Node.js 22.13 ou plus récent (24 recommandé), pnpm 11 et une instance PostgreSQL accessible.

Créez la base `fidelosh` sur votre instance PostgreSQL et donnez à l’utilisateur de l’application les droits nécessaires pour y créer et modifier le schéma. Copiez ensuite `backend/.env.example` et renseignez `DATABASE_URL` avec l’hôte, le port et les identifiants de cette base.

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
$env:ALLOW_DEMO_SEED = '1'
pnpm db:seed
Remove-Item Env:ALLOW_DEMO_SEED
pnpm dev
```

- Interface sur [localhost:5173](http://localhost:5173)
- API sur [localhost:3001](http://localhost:3001/api/health)
- Pour tester la caméra sur un téléphone, servez le frontend et l’API avec la même origine HTTPS. Le navigateur accepte aussi généralement `localhost` sur la machine où il tourne. Renseignez `PUBLIC_ORIGIN` avec l’URL que le téléphone peut ouvrir.

## Démonstration

Sur la page Connexion, choisissez un rôle dans **Comptes de démonstration** pour remplir les deux champs, puis cliquez sur **Connexion**. Ces boutons apparaissent en développement avec `ALLOW_DEMO_LOGIN=1` et les données de démonstration chargées.

Tous les comptes ci-dessous utilisent `FideloshDemo2026!`. Le seed exige `ALLOW_DEMO_SEED=1` et refuse de s’exécuter en production.

| Compte | Adresse |
| --- | --- |
| Super administrateur | `admin@fidelosh.test` |
| Maison Moka | `maison-moka@fidelosh.test` |
| Le Jardin | `le-jardin@fidelosh.test` |
| Atelier 28 | `atelier-28@fidelosh.test` |
| Clients | `nora@fidelosh.test`, `adam@fidelosh.test`, `salma@fidelosh.test`, `mehdi@fidelosh.test` |

Pages publiques de démonstration : [Maison Moka](http://localhost:5173/b/maison-moka), [Le Jardin](http://localhost:5173/b/le-jardin), [Atelier 28](http://localhost:5173/b/atelier-28).

Un client reçoit une seule carte active par commerce. Un nouveau scan du QR du commerce ouvre la carte existante après connexion. Au comptoir, le QR identifie la carte et l’opérateur connecté vérifie le montant ou le nombre de tampons avant de confirmer. Le client garde la page de sa carte ouverte pour voir son solde se rafraîchir. Les clients utilisent une récompense en présentant leur carte en caisse.

Pour un programme à points, le client peut envoyer une photo JPEG ou PNG de son ticket (5 Mo maximum) depuis sa carte. La lecture locale tente de relever le total du ticket. Dans **Tickets de caisse**, le marchand vérifie la photo, valide le montant en DH ou refuse la demande avec un motif. Le client retrouve le résultat et les points crédités sur sa carte. Le même fichier est bloqué entre comptes d’un même commerce et chaque ticket est crédité une seule fois. Une nouvelle photo du même ticket demande une vérification du marchand.

## Architecture

- `frontend/src` contient la vitrine, les pages publiques personnalisées, le portefeuille, les espaces commerce et administration et le scanner.
- `backend/src/app.js` applique les permissions et contient les routes REST. Le marchand peut utiliser le scanner uniquement pour les cartes de ses commerces. Le portefeuille regroupe une carte active par commerce. Si plusieurs cartes existaient, la migration privilégie un programme actif puis la carte la plus ancienne. Les autres cartes et leurs soldes restent consultables dans l’historique de ce commerce.
- `backend/src/db/schema.js` contient les tables et leurs relations. Les migrations dans `backend/drizzle` ajoutent notamment les contraintes d’isolation relationnelle et les déclencheurs protégeant l’historique.
- Pour chaque crédit ou échange, la transaction PostgreSQL vérifie le rôle et le commerce, verrouille la carte, contrôle la clé d’idempotence, écrit le mouvement et planifie la synchronisation Wallet. Le marchand configure le nombre de points et le montant en DH de la tranche. L’API utilise des centimes et crédite les tranches complètes par achat.
- La langue par défaut est le français. `VITE_LOCALE=ar` active la direction RTL et les formats arabes pour préparer la traduction. Les textes de l’interface restent en français.

## Vérifications

```powershell
    pnpm lint
pnpm build
```

Pour faire évoluer le schéma, modifiez `backend/src/db/schema.js`, lancez `pnpm db:generate`, relisez la migration générée puis appliquez-la avec `pnpm db:migrate`.

## Déploiement

Compilez le frontend avec `pnpm build`. Servez `frontend/dist` derrière HTTPS avec un repli vers `index.html` pour les routes de l’application, et transmettez `/api` à Express sur la même origine. Appliquez les migrations avant de lancer `pnpm --filter ./backend start`. Configurez `NODE_ENV=production`, `PUBLIC_ORIGIN=https://votre-domaine` et la connexion PostgreSQL. Activez `TRUST_PROXY=1` uniquement si un seul proxy de confiance est devant l’API et remplace les en-têtes de transfert. Le limiteur de requêtes est local au processus.

Pour le premier super administrateur, injectez `ADMIN_EMAIL`, `ADMIN_NAME` et `ADMIN_PASSWORD` (14 caractères minimum), exécutez `pnpm admin:create` puis retirez ces variables. Les abonnements sont attribués manuellement depuis l’administration. Configurez la sauvegarde de PostgreSQL, le contrôle d’accès aux journaux, la rétention des sessions expirées et la surveillance des tâches Wallet avant de mettre une instance en service.

[API REST](docs/api.md) · [Configuration Wallet](docs/wallet.md)
# Fidelosh
