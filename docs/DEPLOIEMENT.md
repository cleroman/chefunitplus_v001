# Déploiement et exploitation

## Développement livré

Le Compose est volontairement limité à la machine locale : seuls Caddy (80/443) et Mailpit (8025) sont publiés sur 127.0.0.1. PostgreSQL, Redis, API, S3 et antivirus ne possèdent aucun port public. Ne copiez pas ce Compose tel quel sur internet en le considérant durci.

## Préparation production

- Domaine réel + DNS + certificats publics ; remplacer `storage.localhost` dans Caddy, `.env`, la CSP et les CORS S3 par le domaine S3 choisi. Pour R2, vérifier la disponibilité des formulaires POST signés ; si non pris en charge, adapter l’envoi avec PUT signé **et** conserver les contrôles côté serveur, antivirus et promotion immutable.
- Hébergement serveur, pas GitHub Pages. Vérifier reverse proxy unique, trusts, ACL réseau, IP réelle ; ne pas exposer l’API en parallèle du proxy.
- Secrets distincts, robustes, hors Git et hors images ; service de secrets/KMS. App S3 limitée au seul bucket ; les identifiants administrateur MinIO du prototype ne conviennent pas en production.
- PostgreSQL managé/privé, validation CA+nom via TLS, owner migration non superuser, app NOBYPASSRLS. La rotation de MFA_ENCRYPTION_KEY exige rechiffrement contrôlé des secrets ; la rotation de TOKEN_PEPPER invalide les sessions/empreintes et nécessite un plan de migration des paiements/codes.
- Redis privé, authentification, TLS `rediss://` si trafic hors réseau de confiance, éviction adéquate, métriques ; indisponibilité = accès bloqué, jamais bypass.
- SMTP de production avec SPF/DKIM/DMARC ; désactiver Mailpit. Remplacer les envois synchrones dans les transactions par une outbox+worker idempotent avant forte charge.
- Les images Docker sont taguées mais pas verrouillées par digest ; choisir, scanner et fixer les digests approuvés. Vérifier actualité des versions, source des images et dépendances au moment du déploiement.
- La politique et les durées de conservation doivent être finalisées avant l’inscription de vrais utilisateurs.

## Sauvegardes (à planifier par l’exploitant)

Ne pas livrer une commande qui écrit un dump non chiffré puis affirmer « sauvegardes chiffrées ». Exemple opérateur avec `age` et une clé destinataire publique, en streaming :

```sh
set -o pipefail
docker compose exec -T postgres pg_dump -U chefunite_owner chefuniteplus | age -r "$AGE_RECIPIENT" > "backup-$(date +%F).sql.age"
```

Le rôle bootstrap de développement ci-dessus doit être remplacé par un compte de sauvegarde limité en production. Conserver les sauvegardes hors hôte, chiffrées, avec rétention définie et accès tracé. Sauvegarder les pièces S3 et protéger séparément les clés de chiffrement. PostgreSQL seul ne couvre pas S3 ni Redis.

Restaurer régulièrement **dans un environnement isolé non productif** : déchiffrement vers stdin de psql, contrôles de contraintes, comptage, droits, paiements et téléchargement de pièces. Définir RPO/RTO et vérifier le temps réel de restauration. Aucun job planifié n’est livré activé.

## Supervision à connecter

Les logs structurés stdout doivent être collectés hors serveur. Pas de mots de passe, codes, tokens complets, pièces ou body dans les logs. Les événements métier d’authentification et paiement contiennent un identifiant pseudonyme/acteur, état, IP et date ; limiter leur rétention.

Configurer réellement les alertes : dix échecs par compte/h, pic de 401/403/429/500, tentative de validation hors périmètre, anomalies audit, indisponibilité Redis/PG/SMTP/antivirus, échec backup/migration et échéance certificats. Les échecs hors district sont exposés comme 404 : corréler le log payment_validation avec la réponse, sans révéler les ressources au client. Le code **émet des événements, pas des emails d’alerte automatiques**.

Le `/api/health` vérifie le processus ; ajouter une readiness contrôlée des dépendances sans exposer leurs détails.

## Incident

1. Isoler l’accès compromis, révoquer sessions/compte, préserver les traces utiles sans exporter des données inutilement.
2. Évaluer périmètre, paiements, documents et comptes sensibles ; impliquer responsable du traitement.
3. Rotation contrôlée des secrets ; ne pas perdre les clés nécessaires au déchiffrement des données conservées.
4. Informer selon les obligations applicables en RDC après avis juridique ; ne pas inventer un délai universel.
5. Restaurer, corriger, tester puis rouvrir progressivement.
