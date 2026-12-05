# Architecture et décisions

## Flux

```text
Navigateur HTTPS ── Caddy ── Next.js (rendu serveur des pages)
                         └─ /api/* → Express → session Redis
                                           → CSRF + contrôle Origin
                                           → utilisateur chargé en base
                                           → 2FA + rôle + propriété
                                           → transaction PostgreSQL / RLS
                                           → audit par triggers
Navigateur ── formulaire signé S3 ── quarantaine
Express ── signature fichier + ClamAV ── objet privé immuable
```

Même origine frontend/API ; aucune configuration CORS permissive pour l’API. Le S3 autorise uniquement l’origine de l’application, sans cookie.

## Authentification

Le cookie est un identifiant aléatoire de 256 bits. Redis utilise une empreinte HMAC de cet identifiant comme clé : le cookie brut n’est pas journalisé. TTL 1 h d’inactivité, rafraîchissement à la requête et limite absolue de 12 h. Rotation lors de la connexion et après le second facteur. Destruction serveur à la déconnexion et à la réinitialisation du mot de passe. Aucun secret dans localStorage/sessionStorage.

Le token CSRF aléatoire est lié à la session, récupéré depuis `/api/auth/csrf`, puis renvoyé en `X-CSRF-Token`. Le serveur contrôle également `Origin`. C’est un **synchronizer token**, pas un double-submit cookie ; ce choix évite une dépendance dépréciée. GET/HEAD n’ont aucune mutation métier.

`HttpOnly` empêche la lecture JavaScript du cookie, **mais ne neutralise pas une XSS** : un script injecté pourrait encore agir via la session du navigateur. React échappe les textes ; aucun HTML riche utilisateur n’est rendu. CSP avec nonce pour les scripts Next.js, `object-src 'none'`, `base-uri 'self'` et `frame-ancestors 'none'`. Le nonce doit être renouvelé à chaque réponse ; le rendu reste dynamique. Styles inline autorisés, scripts inline non autorisés sans nonce.

Argon2id : mémoire 64 Mio, trois itérations, parallélisme 1. Mot de passe minimum 15 caractères pour les comptes sans MFA ; contrôle HIBP par k-anonymat, fail-closed si indisponible. Pas de composition arbitraire.

Limites distribuées Redis : connexion 20/IP/15 min **et** 5/compte/15 min (plus strict que la seule combinaison IP+login), inscription 3/IP/h, oubli 10/IP/h et 3/email/h. MFA : cinq essais par utilisateur en 15 min, session de challenge cinq minutes, TOTP 30 s ±1 fenêtre, prévention de réutilisation d’un code validé. Secrets TOTP chiffrés AES-256-GCM ; codes de récupération hachés et supprimés atomiquement à leur usage.

## Autorisation

Tous les endpoints métier passent par authentification, exigence 2FA, restriction DPG puis rôle explicite/propriété. Les droits utilisateur sont relus en base, pas tirés d’un rôle potentiellement périmé dans Redis. L’API n’est pas directement publiée sur internet : `trust proxy=1` suppose **un unique proxy de confiance**. Toute modification de topologie nécessite une nouvelle revue des IP et du rate limiting.

| Opération | Admin | DPG | DP | Formateur | Apprenant |
|---|---|---|---|---|---|
| Créer district | oui | non | non | non | non |
| Créer formation | oui | non | district propre | non | non |
| Valider paiement | oui | non | district propre | non | non |
| Scanner badge | non | non | non | modules propres | non |
| Lire formations | toutes | toutes | toutes | affectées | publiées du niveau |
| Valider rapport | oui | oui | non | non | non |

**Contradiction résolue :** le plan accordait au DPG la création de district tout en imposant la lecture seule. Ici, la lecture seule prévaut ; création réservée à Admin. La seule exception métier DPG est la validation d’un rapport. Paramètres de sécurité personnels accessibles dans le routeur d’authentification.

Ressource hors périmètre : 404. Rôle interdit : 403. Session absente : 401. Validation d’entrée : 400. Conflit/doublon : 409. Aucun stack trace ni données secrètes dans les réponses.

## Fichiers et caméra

S3 privé : formulaire signé 15 min avec limites de contenu ; vérification serveur de taille et signature PDF/PNG/JPEG, scan ClamAV obligatoire. La copie vers un nouvel objet privé, soumise à l’ETag scanné, empêche de réutiliser la même URL signée pour remplacer un fichier validé. Les objets de quarantaine peuvent subsister après échec technique : prévoir un cycle de vie S3.

Les magic bytes seuls ne garantissent ni la validité exhaustive du PDF ni l’absence de polyglotte : scan et téléchargement `attachment` constituent des couches complémentaires. Pas de SVG, pas de rendu HTML de document fourni par un utilisateur.

**Contradiction caméra résolue :** `camera=()` partout empêcherait le pointage. L’autorisation `camera=(self)` n’est appliquée qu’à `/espace` ; le formateur doit ensuite consentir dans le navigateur. Les autres pages et l’API interdisent caméra/micro/géolocalisation. Le décodage natif BarcodeDetector dépend du navigateur ; fallback par saisie ou lecteur USB. Pas de suivi de caméra en arrière-plan.

## HSTS, TLS et données

HSTS activé, **preload non demandé par défaut**. N’ajoutez `preload` qu’après validation de tous les sous-domaines et engagement durable HTTPS. TLS ne suffit pas non plus à sécuriser une application mobile : le plan initial simplifiait excessivement ce point.

Production PostgreSQL : `rejectUnauthorized:true` (validation de CA et identité), pas seulement `sslmode=require`. Local Compose : TLS PostgreSQL désactivé sur réseau privé de développement. Données médicales volontairement exclues de la v0.1 ; modèle de droits, chiffrement et base légale à concevoir avant introduction.

Références de paiement : HMAC-SHA256 avec clé séparée, pas SHA256 brut. Un code à six chiffres possède un espace trop petit pour qu’un simple hash salé résiste à une fuite de base ; les codes sont donc protégés par HMAC, expiration et essais limités.

## Conformité RDC

Le Code du numérique est une référence à confirmer dans sa version officielle avec un conseil local. Ni l’article 192 cité ni la statistique CENAREF « 21 % » fournie ne sont présentés ici comme une vérification juridique ou statistique indépendante. Pas d’utilisation de cette statistique dans l’interface.

Consentement versionné/horodaté et export sont implémentés. Accepter une politique ne démontre pas à lui seul une base légale valide pour chaque traitement. L’effacement est une demande à instruire, **pas une anonymisation déjà exécutée**. Durées comptables, données sensibles, mineurs, transferts et prestataires à valider avant ouverture.
