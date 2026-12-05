# Périmètre honnête et plan de finition

## Ce que cette livraison représente

Une **version de travail v0.1**, structurée pour GitHub, avec un parcours métier central implémenté et testé. Elle ne remplace pas les cinq à six mois de développement, recette terrain et exploitation annoncés dans le cahier de sécurité.

| Module | État |
|---|---|
| Auth cookie/CSRF/Redis, MFA, reset | implémenté ; intégration SMTP/Redis complète à recetter |
| RBAC et RLS centrales | implémentés, tests d’isolation |
| Districts et invitations | implémentés ; édition/suspension via API, pas UI dédiée complète |
| Comités, hiérarchie scoute, niveaux métier détaillés | à spécifier ; seulement RAS/professionnel pour la preuve de parcours |
| Dossier 7 étapes | sauvegarde/reprise ; validations métier fines et suggestions district à finaliser |
| Justificatif et code DP | implémentés ; pas de notifications asynchrones ni rejet DP dédié |
| Formations et modules | création/publication ; CRUD édition/archivage, pagination à compléter |
| Paiement manuel et badge formation | implémentés ; pas de PSP réel ni abonnement récurrent |
| QR personnel indépendant des formations | non implémenté ; badge QR délivré pour une inscription payée |
| Pointage | affectation et doublons contrôlés ; caméra native selon navigateur |
| Reporting DPG | agrégats simples/rapports, pas de BI avancée |
| Vie privée | politique brouillon, export applicatif structuré, demande d’effacement ; pas de purge exécutée |
| Données médicales | exclues ; ne pas les insérer dans les champs libres |
| Conformité mineurs/RDC/transferts | revue locale obligatoire, non certifiée |
| Alertes/sauvegardes/charge/ZAP | procédures fournies, services externes non déployés |

## Priorités avant pilote public

1. Validation du modèle des niveaux, comités, districts et droits ; maquettes des parcours de récupération.
2. Renvoi sécurisé d’invitation et de code, expiration/reprise, email durable via outbox transactionnelle et worker.
3. Finalisation des champs obligatoires du dossier, correction/complétion et règles mineurs.
4. Politique de confidentialité réelle : identité responsable, fournisseurs/pays, durées, bases légales, retrait et réclamations.
5. Traitement Admin des demandes d’effacement : pseudonymisation correctement documentée, suppression des pièces, maintien justifié de la comptabilité. Ne pas appeler « anonyme » un identifiant qui reste corrélable.
6. Déploiement privé de PostgreSQL avec TLS vérifié, secrets gérés, rôles de migration non superuser, stockage S3 least-privilege.
7. Test Docker réel de tous les services, emails, antivirus, CORS et session ; test navigateur caméra sur les appareils des formateurs.
8. Tests OWASP ZAP/pentest, charge et concurrence ; sauvegarde/restauration démontrée et supervision externe.

## Si l’abonnement devient une fonctionnalité

Définir plans/tarifs, cycles, renouvellement, annulation, impayés, facture, taxes, droits d’accès et fournisseur agréé. Ajouter des tables subscriptions/invoices/payment_events et des webhooks **authentifiés, idempotents, anti-rejeu** ; ne jamais activer un abonnement depuis une URL de retour ou le navigateur seul. Aucune clé PSP n’est livrée ni inventée.

Le paiement de votre abonnement à une autre plateforme relève de cette plateforme. Ce projet n’effectue aucune action sur cet abonnement.
