#!/bin/bash

# Health Hub deployment: pushes local commits, then runs update.sh on the server.
# Server details come from deploy.env (gitignored); see deploy.env.example.

set -e

DEPLOY_CONFIG="$(dirname "$0")/deploy.env"
if [ ! -f "$DEPLOY_CONFIG" ]; then
    echo "❌ $DEPLOY_CONFIG is missing. Copy deploy.env.example and fill it in."
    exit 1
fi
# shellcheck disable=SC1090
source "$DEPLOY_CONFIG"

SERVER_USER="${SERVER_USER:-root}"
PM2_APP="${PM2_APP:-healthhub}"
: "${SERVER_HOST:?SERVER_HOST is not set in deploy.env}"
: "${SERVER_PATH:?SERVER_PATH is not set in deploy.env}"

echo "🚀 Health Hub Deployment"
echo "=================="
echo "📡 Server: $SERVER_USER@$SERVER_HOST"
echo "📁 Target: $SERVER_PATH"
echo "⚙️  PM2:    $PM2_APP"
echo ""

if [ -n "$(git status --porcelain)" ]; then
    echo "⚠️  Uncommitted changes detected — these will NOT be deployed."
    echo ""
fi

echo "📤 Pushing local commits to origin/main..."
if ! git push origin main; then
    echo "❌ Git push failed — deployment aborted."
    exit 1
fi
echo ""

echo "🔄 Running update on the server..."
ssh "$SERVER_USER@$SERVER_HOST" << ENDSSH
    set -e

    if [ ! -d "$SERVER_PATH" ]; then
        echo "❌ $SERVER_PATH does not exist on the server."
        exit 1
    fi

    cd "$SERVER_PATH"

    chmod +x update.sh
    PM2_APP="$PM2_APP" bash update.sh
ENDSSH

echo ""
echo "🎉 Deployment complete${APP_URL:+ — $APP_URL}"
