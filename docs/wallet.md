# Configuration des portefeuilles

Configurez les intégrations sur le serveur, avec `PUBLIC_ORIGIN` réglé sur l’origine HTTPS qui sert le frontend et les routes API. Les secrets se placent dans le gestionnaire de secrets du déploiement ou dans un fichier d’environnement local ignoré.

## Google Wallet

1. Créez un émetteur dans la console Google Wallet, activez l’API et autorisez le compte de service à gérer ses objets.
2. Renseignez `GOOGLE_WALLET_ISSUER`, `GOOGLE_WALLET_EMAIL`, `GOOGLE_WALLET_PRIVATE_KEY` et `PUBLIC_ORIGIN`. La clé privée accepte les sauts de ligne PEM ou des séquences littérales `\n`.
3. Indiquez une URL de logo HTTPS par commerce, ou définissez `GOOGLE_WALLET_LOGO_URL` comme logo de secours.
4. En mode émetteur de démonstration Google, utilisez un compte de test autorisé dans leur console. Vérifiez les autorisations de publication avant la diffusion.
5. Ajoutez une carte depuis le portefeuille Fidelosh, puis confirmez qu’un crédit et un échange mettent son solde à jour dans Google Wallet.

La classe représente le programme et l’objet représente une carte. Le serveur signe le lien d’ajout JWT après avoir provisionné l’objet. Sans identifiants, `GOOGLE_WALLET_MOCK=1` active une simulation hors production. La simulation enregistre le suivi local et n’émet aucun lien de sauvegarde Google.

[Guide Google Wallet pour les cartes de fidélité](https://developers.google.com/wallet/retail/loyalty-cards/web)

## Apple Wallet

1. Créez un identifiant Pass Type dans votre compte Apple Developer. Émettez son certificat, puis exportez le certificat de signature et sa clé privée en PEM.
2. Renseignez `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_SIGNER_CERT`, `APPLE_SIGNER_KEY` et `APPLE_WWDR_CERT`. Les trois dernières variables sont des chemins de fichiers lisibles par le processus Express. Si la clé PEM est protégée, renseignez `APPLE_SIGNER_KEY_PASSPHRASE`.
3. Générez et conservez une clé de chiffrement stable avec `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`, puis affectez-la à `WALLET_ENCRYPTION_KEY`. Elle chiffre les jetons des passes et des appareils. Remplacer directement cette clé rend les pass existants impossibles à synchroniser.
4. Exposez `/api/wallet/apple/v1` sur l’origine HTTPS. Le serveur doit pouvoir joindre `api.push.apple.com` pour envoyer les mises à jour. Vérifiez le certificat WWDR correspondant au certificat Pass Type.
5. Téléchargez le SVG officiel du bouton depuis le compte Apple Developer autorisé, placez-le dans `frontend/public` et renseignez `VITE_APPLE_WALLET_BADGE_URL` à la compilation, par exemple `/apple-wallet-fr.svg`. Une action textuelle est disponible avant l’ajout du visuel.
6. Sur un iPhone, ouvrez la page d’une carte et ajoutez le pass. Vérifiez la signature, l’inscription du terminal et la réception d’une mise à jour après crédit ou échange.

En l’absence des variables de configuration requises, Apple Wallet reste désactivé. Les fichiers `.pkpass` sont générés à la demande à partir du solde actuel. Ils utilisent un numéro de série stable et une couleur et un nom propres au commerce.

[Protocole Apple de mise à jour des passes](https://developer.apple.com/documentation/WalletPasses/adding-a-web-service-to-update-passes)

## Reprises et exploitation

L’API enregistre les tâches Wallet dans PostgreSQL après une opération de fidélité. Le worker les traite par lots. Un échec déclenche des reprises à délai croissant, jusqu’à huit essais. Les tâches terminées en échec gardent `last_error` et `attempts` dans `wallet_sync_jobs`. Une fois l’incident fournisseur résolu, un opérateur peut replanifier une tâche ciblée en remettant `finished=false`, `attempts=0` et `run_at=now()`.

Les tests locaux couvrent la simulation Google, les reprises et la désactivation Apple sans certificats. La validation des deux intégrations en service nécessite des identifiants fournisseur et, pour Apple, un appareil réel.

[Badge officiel Apple Wallet](https://developer.apple.com/wallet/add-to-apple-wallet-guidelines/) · [Badge officiel Google Wallet](https://developers.google.com/wallet/retail/loyalty-cards/resources/brand-guidelines)
