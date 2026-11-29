#!/bin/bash

# Update script for Health Hub - runs ON the production server.
# Pulls the latest code, builds backend and frontend, restarts the PM2 process.

set -e

export NVM_DIR="${NVM_DIR:-/root/.nvm}"
# shellcheck disable=SC1091
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
# Angular 22 requires Node >= 22.22.3; the server's default alias is older.
command -v nvm >/dev/null 2>&1 && nvm use 22 >/dev/null

echo "🚀 Health Hub update"
echo "   Node: $(node -v)"

git pull

# npm ci installs exactly the lockfile and never rewrites it, so the next pull stays clean.
cd server
npm ci
npm run build
cd ..

cd frontend
npm ci
npm run build
cd ..

# pm2 is installed under the default Node version, not the build version.
command -v nvm >/dev/null 2>&1 && nvm use default >/dev/null

PM2_APP="${PM2_APP:-healthhub}"
pm2 restart "$PM2_APP"
echo "✅ Update complete"
pm2 status "$PM2_APP"
