#!/bin/sh
set -eu

base=${PREVIEW_PG_ROOT:-/var/lib/postgresql/clinic-ledger-preview}
case "$base" in
  /var/lib/postgresql/clinic-ledger-preview|/tmp/clinic-ledger-pg.*) ;;
  *) printf '%s\n' 'Invalid private PostgreSQL directory.' >&2; exit 1 ;;
esac
case "$base" in
  *[!a-zA-Z0-9_./-]*|*/../*|*/..) exit 1 ;;
esac

socket=$base/socket
data=$base/data
port=55433
bindir=$(pg_config --bindir 2>/dev/null || true)

installed() { test -n "$bindir" && test -x "$bindir/initdb"; }
ready() { installed && "$bindir/psql" -X -w -h "$socket" -p "$port" -U clinic_ledger -d clinic_ledger -Atqc 'select 1' >/dev/null 2>&1; }
admin() { runuser -u postgres -- "$bindir/psql" -X -w -h "$socket" -p "$port" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }

case "$1" in
  check|ready) ready ;;
  install)
    if ! installed; then
      apt-get update
      DEBIAN_FRONTEND=noninteractive apt-get install -y postgresql
    fi
    ;;
  start)
    installed
    install -d -m 0711 "$base"
    install -d -m 0700 -o postgres -g postgres "$data" "$socket"
    exec 9>"$base/launch.lock"
    flock -w 20 9
    if ! runuser -u postgres -- "$bindir/pg_ctl" -D "$data" status >/dev/null 2>&1; then
      if [ ! -f "$data/PG_VERSION" ]; then
        runuser -u postgres -- "$bindir/initdb" -D "$data" --encoding=UTF8 --locale=C.UTF-8 --auth-local=peer --auth-host=reject >/dev/null
      fi
      printf '%s\n' 'local all postgres peer' 'local clinic_ledger,clinic_ledger_test clinic_ledger peer map=clinic_ledger' 'local all all reject' >"$data/pg_hba.conf"
      printf '%s\n' 'clinic_ledger root clinic_ledger' >"$data/pg_ident.conf"
      runuser -u postgres -- "$bindir/pg_ctl" -D "$data" -l "$data/server.log" -o "-c listen_addresses='' -k '$socket' -p $port -c unix_socket_permissions=0700" -w -t 20 start 9>&-
    fi
    if [ "$(admin -Atqc "SELECT 1 FROM pg_roles WHERE rolname = 'clinic_ledger'")" != 1 ]; then
      admin -qc 'CREATE ROLE clinic_ledger LOGIN'
    fi
    if [ "$(admin -Atqc "SELECT 1 FROM pg_database WHERE datname = 'clinic_ledger'")" != 1 ]; then
      admin -qc 'CREATE DATABASE clinic_ledger OWNER clinic_ledger'
    fi
    ready
    ;;
  url) printf 'postgresql://clinic_ledger@localhost:%s/clinic_ledger?host=%s\n' "$port" "$socket" ;;
  stop) runuser -u postgres -- "$bindir/pg_ctl" -D "$data" -m fast -w -t 20 stop ;;
  *) exit 2 ;;
esac
