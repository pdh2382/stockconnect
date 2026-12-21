#!/usr/bin/env bash
# This command never reads .env.local, connects to Supabase, or publishes a port.
set -euo pipefail
cd "$(dirname "$0")/.."
container=$(docker run --rm -d -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

for i in {1..40}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres -q; then break; fi
  sleep 1
done
docker exec "$container" pg_isready -h 127.0.0.1 -U postgres -q

sql() { docker exec -i "$container" psql -Xq -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1; }
sql <<'SQL'
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
SQL

for migration in supabase/migrations/00{1,2,3,4,5,6,7,8}_*.sql; do sql < "$migration"; done
sql <<'SQL'
DO $$
BEGIN
  IF has_table_privilege('authenticated', 'public.inventories', 'SELECT') THEN
    RAISE EXCEPTION 'The missing migration reproduction did not match the observed permissions';
  END IF;
END;
$$;
SQL
sql < supabase/migrations/009_inventory_rls_policies.sql
sql < tests/inventory-db.sql
printf 'PASS: registration, catalog reuse, duplicate rejection, and company/role isolation
'
