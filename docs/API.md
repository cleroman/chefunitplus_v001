# API v0.1

Base `/api`. JSON uniquement, validation stricte des champs, body 64 Ko maximum. IDs UUID. Toutes les mutations nécessitent cookie + `Origin` exact + en-tête `X-CSRF-Token`. Les routes anonymes exigent elles aussi le CSRF pour éviter login-CSRF.

## Authentification

| Méthode | Route sous /api/auth | Usage |
|---|---|---|
| GET | /csrf | crée/charge session anonyme, renvoie csrfToken |
| GET | /districts | liste publique nom/id |
| POST | /register | email,password,name,districtId,level,consent,legalVersion |
| POST | /verify-email | email,code |
| POST | /login | email,password ; requires2fa/setup2fa |
| POST | /login/2fa | code TOTP ou récupération |
| POST | /logout | révocation de la session |
| GET | /me | utilisateur courant, setup2fa |
| POST | /2fa/setup | secret et URI de provisionnement |
| GET | /2fa/qr | QR PNG, compte non encore configuré |
| POST | /2fa/confirm | code ; dix recoveryCodes, une seule fois |
| POST | /forgot-password | email ; réponse générique |
| POST | /reset-password | token,password |
| GET | /profile/export | JSON en téléchargement |
| PATCH | /profile | name |
| POST | /profile/deletion-request | demande d’effacement |

Inscription : `level` vaut RAS ou professionnel ; `legalVersion` vaut privacy-2026-12-v1. Code email 15 min, trois tentatives. Aucun renvoi de code email dans cette version ; traiter le besoin avant ouverture publique.

## Endpoints métier

| Route | Méthodes | Autorisation / contenu |
|---|---|---|
| /health | GET | disponibilité processus (pas readiness des dépendances) |
| /districts | GET, POST | liste authentifiée / Admin crée {name} |
| /districts/:id | PATCH, DELETE | Admin ; modification nom, suppression si aucune FK |
| /users | GET | Admin/DPG tous, DP son district ; limite 200 |
| /users/:id/role | PATCH | Admin ; {role,districtId}, révocation des sessions |
| /users/:id/suspend | POST | Admin, hors son propre compte et autres Admins |
| /invitations | POST | Admin ou DP (trainer propre district) ; {email,name,role,districtId} |
| /registration/draft | GET, PUT | apprenant ; {step,data}, champs autorisés seulement |
| /formations | GET, POST | visibilité serveur / création Admin/DP |
| /formations/:id/modules | POST | {title,trainerId,startsAt} ; dates ISO avec offset |
| /formations/:id/publish | POST | Admin/DP propre district, un module minimum |
| /formations/:id/enroll | POST | apprenant actif, niveau compatible |
| /modules | GET | modules accessibles ; formateur affecté uniquement |
| /enrollments | GET | filtrage RLS |
| /payment-instructions | GET | destinataire + prévention fraude, aucune initiation de débit |
| /payments | GET, POST | liste RLS / apprenant {enrollmentId,reference} |
| /payments/:id/validate | POST | Admin/DP ; {reference,confirmedRecipient:true,confirmedAmount:true} |
| /payments/:id/reject | POST | Admin/DP ; corps {} ; une nouvelle déclaration devient possible |
| /enrollments/:id/badge.png | GET | apprenant propriétaire, payé |
| /enrollments/:id/badge.pdf | GET | même contrôle |
| /attendance/scan | POST | formateur ; {moduleId,badge} ; badge format cup:badge:… |
| /attendance | GET | filtrage RLS |
| /attendance/export | GET | personnel autorisé, CSV UUID/date, limite 10 000 |
| /dashboard | GET | Admin/DPG/DP, agrégats selon contexte RLS |
| /reports | GET, POST | lecture responsables / création Admin/DP |
| /reports/:id/validate | POST | Admin/DPG, unique exception DPG |
| /audit | GET | Admin, 100 dernières traces |
| /files/presign | POST | {mime,size}, formulaire S3 signé + fileId |
| /files/:id/finalize | POST | contrôle + antivirus, propriétaire |
| /files/:id/download | GET | URL signée si propriétaire ou accès autorisé |
| /professional/submit | POST | apprenant professionnel {fileId} |
| /professional/reviews | GET | Admin/DP du district |
| /professional/:userId/approve | POST | code transmis uniquement par email |
| /professional/confirm | POST | apprenant {code} |

Formation à créer :

```json
{"title":"Formation de chefs","description":"Texte simple, sans HTML","districtId":"UUID","level":"RAS","price":12500,"currency":"CDF","syllabusId":null}
```

Dossier autorisé : name, phone (+243 puis 9 chiffres), birthDate (YYYY-MM-DD), group, address, emergencyContact, emergencyPhone. Coordonnées facultatives dans le prototype. Aucun champ médical.

La pagination par curseur, la recherche, le CRUD complet formation et les renvois d’email ne sont pas implémentés. La lecture de liste ne remplace pas un endpoint de recherche paginée en production.
