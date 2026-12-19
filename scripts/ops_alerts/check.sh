#!/bin/sh
# OPS-ALERTS-1: the migration, its checks, and the migration once more. THROWAWAY local Postgres; nothing live, no key.
M=supabase/migrations/2026_12_19_ops_alerts.sql
exec sh "$(dirname "$0")/../sqlcheck/run.sh" scripts/ops_alerts/stub.sql $M scripts/ops_alerts/checks.sql $M
