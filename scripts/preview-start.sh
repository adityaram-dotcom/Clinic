#!/bin/sh
set -eu

export COOKIE_SECURE=1 TRUST_PROXY=1
export DATABASE_URL=$(sh scripts/preview-db.sh url)
npm run db:migrate
source_file=${PREVIEW_SQLITE_SOURCE:-data/preview.sqlite}
if [ -f "$source_file" ]; then
  npm run db:import -- "$source_file"
fi
exec npm start
