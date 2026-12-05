#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=app_pwd="$DB_APP_PASSWORD" --set=read_pwd="$DB_READONLY_PASSWORD" <<'SQL'
CREATE ROLE chefunite_app LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD :'app_pwd';
CREATE ROLE chefunite_readonly LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD :'read_pwd';
CREATE ROLE chefunite_audit NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT chefunite_audit TO chefunite_owner;
SQL
