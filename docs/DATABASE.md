# PostgreSQL

Migration initiale : `apps/api/db/001_schema.sql`. Le migrateur utilise un verrou consultatif, un registre `schema_migrations` et une transaction dans la migration. Les prochaines migrations doivent être ajoutées explicitement au migrateur : il ne parcourt pas automatiquement un dossier.

## Relations principales

```mermaid
erDiagram
  districts ||--o{ users : affecte
  districts ||--o{ formations : organise
  formations ||--o{ modules : contient
  users ||--o{ modules : forme
  formations ||--o{ enrollments : recoit
  users ||--o{ enrollments : souscrit
  enrollments ||--o{ payments : regle
  modules ||--o{ attendance : pointe
  users ||--o{ files : depose
  users ||--o| professional_reviews : valide
  users ||--o{ user_consents : consent
  users ||--o| registration_drafts : reprend
```

## Tables

| Table | Objet |
|---|---|
| districts / users | identité, rôle, district, niveau, statut, MFA |
| user_consents | version de politique et date d’acceptation |
| email_codes / password_resets / recovery_codes | empreintes de secrets et échéances |
| registration_drafts | sept étapes et données explicitement autorisées |
| files / professional_reviews | quarantaine, statut antivirus, validation DP |
| formations / modules | offre, prix, devise, syllabus, formateur affecté |
| enrollments | souscription unique utilisateur/formation, badge chiffré |
| payments | référence unique HMAC, prix copié serveur, approbateur |
| attendance | une présence unique utilisateur/module |
| reports | rapport district et validation DPG |
| deletion_requests | demande, pas une preuve d’effacement |
| audit_log | journal append-only pour le rôle application |

## Rôles techniques

- `chefunite_owner` : bootstrap/migration uniquement. Le Compose de développement le crée via POSTGRES_USER, donc **superutilisateur de bootstrap**. En production, créer un rôle owner de migration non superuser après le bootstrap, fournir uniquement les privilèges nécessaires et ne jamais utiliser ses identifiants dans l’API.
- `chefunite_app` : NOSUPERUSER, NOBYPASSRLS ; CRUD applicatif, lecture audit mais aucune écriture audit ni modification du registre des migrations.
- `chefunite_readonly` : reporting métier, aucun secret d’authentification. Contexte RLS nécessaire ; un outil BI ne reçoit pas automatiquement une vue globale.
- `chefunite_audit` : NOLOGIN, privilèges minimaux d’insertion dans audit_log et d’usage de sa séquence. Propriétaire de la fonction SECURITY DEFINER, `search_path` fixé.

## RLS et contexte

RLS et FORCE RLS sur formations, modules, enrollments, payments, attendance. Les règles combinent rôle, district, utilisateur et affectation du module.

Le code appelle `BEGIN`, puis `set_config(..., true)` pour l’utilisateur, le rôle et le district ; les valeurs sont transactionnelles. COMMIT/ROLLBACK avant restitution de la connexion. Aucune valeur persistante ne doit rester dans le pool. Aucun contexte : accès sensible vide. Un rôle propriétaire/superuser n’est jamais la connexion applicative.

RLS n’est pas activée sur toutes les tables : notamment users, files, drafts et reports sont filtrées par des requêtes paramétrées et des contrôles API. Une RLS universelle, sans tenir compte des besoins d’authentification, serait trompeuse. Revue d’accès et extension des politiques à prévoir avant un environnement multi-organisations.

## Contraintes métier

- Unicité `(formation_id,user_id)` et `(module_id,user_id)`.
- Une référence de transaction ne peut être soumise deux fois ; un paiement pending/validated à la fois par inscription.
- Les montants sont `numeric(12,2)`, jamais des chaînes SQL concaténées ; conversion numérique uniquement lors de la validation d’entrée.
- Un badge ne peut être émis qu’après la validation, dans la même transaction.
- Références, codes et tokens ne sont jamais rendus dans les listes de paiement/audit.
- Audit avant/après des écritures, avec exclusion des secrets, identité, coordonnées du dossier et texte libre sensible.

L’audit ne constitue pas un stockage inviolable face au superutilisateur. Pour cela, expédier les traces vers un stockage séparé protégé avec rétention immuable.
