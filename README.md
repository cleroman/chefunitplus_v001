# Chefuniteplus

**Plateforme web de formation scoute — livraison v0.1, à recetter avant production.**

Next.js 16 / React 19 · API Express 5 / TypeScript · PostgreSQL 17 / RLS · Redis · S3 · Caddy.

Ce dépôt fournit du code exécutable, une interface en français, des migrations, une configuration Docker Compose, des tests et une documentation. Ce n’est ni un audit de sécurité indépendant, ni une certification de conformité, ni une plateforme de paiement agréée.

## Parcours disponibles

- Inscription et confirmation d’email ; compte RAS activé après confirmation.
- Connexion par cookie `__Host-cup_session`, sessions Redis, déconnexion et renouvellement avec limite absolue de 12 heures.
- TOTP et dix codes de récupération ; **2FA obligatoire pour Admin, DPG et DP**.
- Création de districts par Admin, invitations DP/DPG/formateur ; DP limité aux formateurs de son district.
- Modification des rôles et suspension via l’API Admin, avec révocation des sessions.
- Dossier en sept étapes sauvegardé côté serveur ; justificatif professionnel privé, antivirus puis approbation DP et code email.
- Création de formations, modules et syllabus PDF ; publication après création d’un module.
- Souscription, déclaration de référence mobile money, contrôle indépendant par DP, validation atomique, badge PDF/QR.
- Scan QR par formateur affecté au module ; doublons interdits ; export CSV.
- Supervision, rapports et exception de validation DPG ; traces d’audit expurgées.
- Export JSON, rectification du nom et dépôt d’une demande d’effacement.

**Non finalisé :** API mobile money réelle, véritable abonnement récurrent, gestion complète des comités et nomenclature des niveaux scouts, notifications asynchrones, suppression/anonymisation automatique, données médicales, règles pour mineurs, supervision externe, sauvegardes planifiées et homologation légale. Consultez [le périmètre](docs/PERIMETRE.md).

## Aperçus de l’interface

Rendus statiques des composants, sans simulation de paiement :

![Connexion desktop](docs/apercus/connexion-desktop.png)

[Connexion mobile](docs/apercus/connexion-mobile.png) · [Espace DP initial](docs/apercus/espace-dp-initial.png)

## Démarrage local avec Docker

Prérequis : Docker Engine avec Compose v2, accès internet et environ 4 Go de RAM disponibles (antivirus compris). Node 22+ uniquement si vous développez hors conteneurs.

```sh
cp .env.example .env
```

1. Remplacez `MFA_ENCRYPTION_KEY` et `TOKEN_PEPPER` par **deux clés différentes** de 32 octets, chacune en hexadécimal :

```sh
openssl rand -hex 32
openssl rand -hex 32
```

2. Remplacez les mots de passe de démonstration ; gardez cohérents les mots de passe de `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `REDIS_URL` et des services correspondants. Encodez les caractères spéciaux dans les URL.
3. Renseignez le nom et le numéro du destinataire de paiement. Les valeurs « A CONFIGURER » ne sont pas des instructions de paiement valides.
4. Lancez :

```sh
docker compose up --build -d
# Contrôler le résultat de la migration et du stockage
docker compose logs migrate storage-init api
```

Accès : `https://localhost` et `https://storage.localhost`. Caddy utilise des certificats locaux ; **importez la CA de développement dans votre navigateur**. Ne désactivez pas la vérification TLS du navigateur en production. Les sous-domaines `.localhost` doivent résoudre vers 127.0.0.1. Pour une première importation :

```sh
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-local-root.crt
```

Importez ce fichier dans le magasin de confiance local. Le serveur S3 doit être lui aussi approuvé. La boîte de réception de développement est disponible sur `http://127.0.0.1:8025` (Mailpit). Le téléchargement initial des signatures ClamAV peut prendre plusieurs minutes ; un scan indisponible rejette le fichier par sécurité.

### Premier administrateur

Aucun compte ni mot de passe administrateur n’est livré. Créez votre compte avec les variables d’environnement suivantes, **localement, sans les committer** :

```sh
# Saisir sans écrire le mot de passe dans la commande ou dans l’historique
export ADMIN_EMAIL='votre-email@example.org'
export ADMIN_NAME='Votre nom'
read -r -s -p 'Mot de passe (15 caractères min.) : ' ADMIN_PASSWORD; echo
export ADMIN_PASSWORD
docker compose exec -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD api node apps/api/dist/admin.js
unset ADMIN_PASSWORD
```

La vérification HIBP nécessite internet. Connectez-vous, activez la 2FA, conservez vos codes hors ligne. Ensuite : créez les districts, invitez le DP et le formateur. Les invitations expirent après 15 minutes et utilisent le formulaire **Réinitialiser** de la page d’accueil. Il n’existe pas encore de renvoi d’invitation en libre-service.

## Validation d’un paiement

Cette version **ne débite personne** et ne valide pas un paiement sur la foi d’un texte envoyé par un apprenant.

1. DP : crée la formation, ajoute un module avec un formateur, puis publie.
2. Apprenant actif : s’inscrit, règle auprès de l’opérateur et déclare la référence.
3. DP de ce district : vérifie **indépendamment dans l’outil officiel de l’opérateur** la réception, le montant et le destinataire ; saisit la référence vérifiée.
4. Le serveur compare l’empreinte HMAC, valide le paiement et active le badge dans la **même transaction**.
5. L’apprenant télécharge le badge ; le formateur scanne uniquement son module.

Sans accès réel au fournisseur, aucune réception de fonds n’est vérifiée automatiquement. Le paiement d’un abonnement à un service tiers, y compris un service d’IA, **n’est pas géré par ce dépôt**.

## Développement et tests

```sh
npm ci
npm run typecheck
npm test
npm run build
```

53 tests sont fournis : cryptographie, CSRF, rôles/2FA, RLS et parcours paiement → badge → présence. Les tests de base de données utilisent PGlite (moteur PostgreSQL embarqué) : même migration, sauf l’instruction d’installation `pgcrypto` omise, UUID natifs conservés. Les tests métier utilisent les véritables routes Express, un adaptateur PGlite et des mocks des services externes. **Ce ne sont pas des tests E2E Docker du navigateur ou de l’authentification complète.**

Pour lancer une API hors Docker, chargez `.env` dans votre environnement et adaptez les hôtes PostgreSQL/Redis/SMTP/S3. Les ports des services ne sont volontairement pas exposés dans Compose. La commande web de développement peut fonctionner seule, mais les endpoints API doivent être acheminés par un proxy HTTPS commun ; ne remplacez pas les cookies Secure par des cookies non sécurisés.

## Publication sur GitHub

Créez vous-même un dépôt vide, puis, depuis ce dossier :

```sh
git init
git add .
git commit -m "feat: socle web Chefuniteplus v0.1"
git branch -M main
git remote add origin https://github.com/VOTRE-COMPTE/chefuniteplus.git
git push -u origin main
```

Ne publiez pas `.env`, bases, clés, pièces justificatives, logs ou certificats privés. **GitHub Pages ne peut pas héberger cette application serveur.** Utilisez GitHub pour le code et un hébergeur pour les services.

## Documentation

- [Architecture et décisions de sécurité](docs/ARCHITECTURE.md)
- [Modèle PostgreSQL](docs/DATABASE.md)
- [Endpoints et formats](docs/API.md)
- [Recette et limites vérifiées](docs/VALIDATION.md)
- [Périmètre et plan de finition](docs/PERIMETRE.md)
- [Déploiement et exploitation](docs/DEPLOIEMENT.md)
- [Procédure de vulnérabilité](SECURITY.md)

Aucune licence open source n’est présumée. L’organisation propriétaire doit choisir une licence avant une publication destinée à la réutilisation par des tiers.
