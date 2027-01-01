#!/usr/bin/env bash
# Rulează migrațiile + testele pe o bază goală. Cere PGHOST/PGUSER etc. Folosește PostGIS dacă există, altfel shim-ul de test.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${1:-h360_test}"; KEEP="${KEEP:-}"
psql -qd postgres -c "drop database if exists $DB" -c "create database $DB"
run(){ psql -qX -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
run -f supabase/tests/bootstrap.sql
if [ "$(psql -XtAd postgres -c "select count(*) from pg_available_extensions where name='postgis'")" = 1 ]; then
  echo "Mod: PostGIS real"; for f in supabase/migrations/*.sql; do run -f "$f"; done
else
  echo "Mod: SHIM (fără PostGIS) — geografia este doar aproximată"; run -f supabase/tests/postgis_shim.sql
  for f in supabase/migrations/*.sql; do sed -E 's/create extension if not exists postgis[^;]*;//; s/(geometry|geography)\([A-Za-z]+,4326\)/\1/g; /using gist/d' "$f" | run; done
fi
run -f supabase/tests/security_test.sql; run -f supabase/tests/petitions_test.sql; run -f supabase/tests/accounts_test.sql; run -f supabase/tests/docs_test.sql; run -f supabase/tests/competences_test.sql; run -f supabase/tests/filing_test.sql; run -f supabase/tests/authors_test.sql
[ -n "$KEEP" ] || psql -qd postgres -c "drop database $DB"
