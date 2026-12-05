# Rapport de validation de la livraison

Vérifications réalisées le 5 décembre 2026. Les résultats portent sur le code livré, pas sur un déploiement internet.

## Vérifié

- Installation npm avec lockfile, Node 22.
- Compilation TypeScript API et Next.js réussie.
- Build de production des deux applications réussi, routes web dynamiques.
- **53 tests réussis**, quatre suites : 7 crypto, 19 autorisation/CSRF/signatures, 13 RLS, 14 parcours API paiement/badge/pointage.
- Migration exécutée dans PGlite avec instruction d’extension pgcrypto omise uniquement pour le moteur embarqué ; politiques de district/rôle, protections audit et contexte transactionnel contrôlés.
- Parcours métier : souscription, montant serveur, référence HMAC, refus DP hors district, refus DPG, mauvaise référence, validation atomique, double validation, PDF/PNG avec décodage du QR PNG et comparaison au payload attendu, pointage et doublons.
- Audit npm au moment de la livraison : **0 vulnérabilité signalée** après actualisation des dépendances. Ce résultat n’est ni permanent ni un pentest.
- Revue visuelle de rendus statiques issus des composants React : connexion desktop/mobile et tableau de bord initial DP ; pas de débordement horizontal, texte lisible. Les captures ne prouvent pas le fonctionnement des interactions ou de la CSP au navigateur.

## Non vérifié dans cet environnement

- Exécution Docker réelle, téléchargement et démarrage de toutes les images.
- PostgreSQL réseau 17, bootstrap des rôles par init.sh et TLS de production.
- Redis réel, cycle d’authentification complet, email SMTP et application TOTP réelle.
- Upload S3 signé/CORS, ClamAV réseau et compatibilité R2.
- Décodage du QR du PDF par un lecteur indépendant et lecture par une caméra physique. Le QR PNG est décodé automatiquement dans les tests ; prévoir la recette matérielle.
- E2E navigateur Next/Express/Redis/SMTP, cookies/CSP à travers Caddy et comportement sous charge.
- ZAP, pentest indépendant, sauvegarde/restauration et conformité juridique.

## Recette manuelle de bout en bout

1. `docker compose up --build -d` ; migration terminée, bucket privé/CORS OK, ClamAV à jour. Certificats localhost et storage.localhost approuvés.
2. Créer Admin ; authentifier ; toute opération métier bloquée avant MFA ; activer TOTP, sauvegarder dix codes.
3. Inviter DP, DPG et formateur ; vérifier email puis mot de passe ; TOTP obligatoire pour DP/DPG.
4. S’inscrire comme RAS, confirmer email ; mauvais code refusé, trois essais maximum ; brouillon retrouvé après déconnexion.
5. Professionnel : PDF valide accepté et pièce malveillante/relabelisée refusée ; DP autre district ne voit pas la pièce ; code d’activation reçu directement par email.
6. DP crée formation/module et publie ; apprenant mauvais niveau ne voit pas l’offre ; DP autre district ne peut modifier ni valider.
7. Apprenant soumet référence ; vérifier que le montant navigateur n’est pas accepté ; aucune référence brute en liste/log.
8. DP compare l’outil officiel de l’opérateur, valide ; badge disponible seulement après validation ; tenter une double validation concurrente.
9. Décoder le QR PNG puis celui du PDF ; payload identique au badge attendu ; formateur pointe cinq apprenants ; doublon et module non affecté refusés.
10. DPG : vérifier toutes écritures métier interdites sauf validation de rapport, y compris via requêtes HTTP directes.
11. Test CSRF token absent/faux + Origin différent ; vérifier les cookies HttpOnly/Secure/Lax et la rotation/révocation Redis.
12. Lire CSP/nonces/HSTS et tester aucune XSS sur champs texte ; aucune donnée de dossier dans logs.
13. Export profil ; contrôler données du compte ; enregistrer demande d’effacement et tester sa procédure effective avant d’annoncer une suppression disponible.
14. Réaliser ZAP/pentest, test de charge, alertes et restauration.

## Go / No-Go

**No-Go production publique** tant que les points non vérifiés et les obligations légales ne sont pas validés par l’exploitant. Le statut de cette livraison est « code v0.1 prêt à recetter et à publier dans un dépôt », pas « production certifiée ».
