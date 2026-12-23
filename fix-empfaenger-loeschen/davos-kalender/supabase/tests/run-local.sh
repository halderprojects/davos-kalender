#!/usr/bin/env bash
# Führt die Datenbanktests gegen eine lokale, leere PostgreSQL-Datenbank aus.
# Aufruf: ./supabase/tests/run-local.sh "postgresql://postgres@localhost:5432/postgres"
# ACHTUNG: Nur gegen eine Wegwerf-Datenbank ausführen, niemals gegen Supabase-Produktion!
set -euo pipefail
URL="${1:?Bitte Verbindungs-URL einer leeren Test-Datenbank angeben}"
DIR="$(cd "$(dirname "$0")" && pwd)"
psql "$URL" -q -c 'drop database if exists davos_test' -c 'create database davos_test'
TEST_URL="${URL%/*}/davos_test"
psql "$TEST_URL" -q -f "$DIR/00_supabase_stub.sql"
psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f "$DIR/../migrations/20261206000000_init.sql"
psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f "$DIR/../migrations/20261221000000_empfaenger_loeschen.sql"
psql "$TEST_URL" -q -f "$DIR/10_rls_und_validierung.sql" 2>&1 | grep -E 'OK|FEHL|ERROR|ALLE'
