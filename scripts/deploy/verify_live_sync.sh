#!/usr/bin/env bash
set -euo pipefail

APP_URL="${1:-https://twiggy-genie-6ibw.onrender.com}"
EXPECTED_SHA="$(git rev-parse HEAD)"

echo "Checking live sync: ${APP_URL}/health/details vs HEAD ${EXPECTED_SHA}"

DEADLINE=$((SECONDS + 65))
BODY=""
while true; do
  if BODY="$(curl -fsS --max-time 20 "${APP_URL}/health/details" 2>/dev/null)"; then
    break
  fi
  if [ "$SECONDS" -ge "$DEADLINE" ]; then
    echo "FAIL: Could not reach ${APP_URL}/health/details within 65s (cold-start/outage)."
    exit 1
  fi
  sleep 4
done

LIVE_SHA="$(printf '%s' "$BODY" | node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(JSON.parse(readFileSync(0,"utf8")).revision ?? "null");')"
echo "Live /health/details: ${BODY}"
echo "Live revision: ${LIVE_SHA}"
echo "Local HEAD:    ${EXPECTED_SHA}"

if [ "$LIVE_SHA" = "$EXPECTED_SHA" ]; then
  echo "PASS: Live deployment matches local HEAD."
  exit 0
fi

echo "NOTICE: Live deployment is behind HEAD (render.yaml has autoDeployTrigger: off)."
echo "Action: Open Render dashboard for twiggy-genie -> Manual Deploy -> Deploy latest commit."
exit 2
