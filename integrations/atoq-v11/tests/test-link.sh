#!/bin/bash
# Run from a test copy of ATOQ only. Never reuse an existing cluster.
set -eu
kit="$(cd "$(dirname "$0")" && pwd)"
test -f tests/staff/test_owner_budget_local.py
test -f src/routes/api.atom.speak.tsx
unset DATABASE_URL PGHOST PGHOSTADDR PGPORT PGSERVICE PGUSER PGDATABASE PGPASSWORD PGOPTIONS
d="$(mktemp -d)"
trap 'pg_ctl -D "$d/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$d"' EXIT
initdb -D "$d/data" --auth-local=trust --auth-host=reject --username=postgres -E UTF8 --locale=C >/dev/null
sed -i '1i host postgres postgres 127.0.0.1/32 trust' "$d/data/pg_hba.conf"
pg_ctl -D "$d/data" -l "$d/log" -o "-h 127.0.0.1 -p 56188 -k ''" start -w >/dev/null
ATOM_TEST_ISOLATED=1 TEST_PG_PORT=56188 PYTHONDONTWRITEBYTECODE=1 node "$kit/link-fixture.cjs"
