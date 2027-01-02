#!/bin/sh
# Lanza el flujo Blood, espera y muestra los errores del compilador (para iterar sin abrir la web). Uso: sh scripts/blood-ci.sh
set -eu
git push -q 2>&1 | tail -1 || true
sleep 20
R=$(gh run list --workflow Blood --limit 1 --json databaseId --jq '.[0].databaseId')
gh run watch "$R" --interval 10 >/dev/null 2>&1 || true
gh run view "$R" --json conclusion --jq '.conclusion'
gh run view "$R" --log-failed 2>/dev/null | sed 's/^[^\t]*\t[^\t]*\t[0-9TZ:.-]* //' | grep -v '^$\|\[36;1m\|^env\|^  \|^shell\|##\[' | tail -${1:-40}
echo "run $R"
