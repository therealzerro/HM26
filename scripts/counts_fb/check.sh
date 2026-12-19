#!/usr/bin/env bash
# COUNTS-FB-1: the migration and its checks in a THROWAWAY local database. Touches nothing live: no project, no key, no network.
set -euo pipefail
cd "$(dirname "$0")/../.."; N=hm-counts-check
docker rm -f $N >/dev/null 2>&1 || true
docker run -d --name $N -e POSTGRES_PASSWORD=x --tmpfs /var/lib/postgresql/data -m 400m postgres:16-alpine >/dev/null
trap 'docker rm -f $N >/dev/null 2>&1' EXIT
for i in $(seq 1 30); do docker exec $N pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done; sleep 2
M=supabase/migrations/2026_12_18_counts_fb.sql
for f in scripts/counts_fb/stub.sql $M scripts/counts_fb/checks.sql $M; do echo "== $f"; docker exec -i $N psql -U postgres -v ON_ERROR_STOP=1 -q < "$f" || { echo "FAILED in $f"; exit 1; }; done
echo "OK: applied, checked, applied again"
