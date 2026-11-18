#!/usr/bin/env bash
# Read-only smoke check for a deployed JUSTCTIS HUB instance.
# This intentionally sends NO login cookie, credentials or mutations.
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:3001}"
BASE_URL="${BASE_URL%/}"

case "${BASE_URL}" in
  http://*|https://*) ;;
  *) echo "Usage: bash scripts/qa-admin-smoke.sh [http://127.0.0.1:3001]" >&2; exit 2 ;;
esac

CURL_ARGS=(--silent --show-error --max-time 10 --connect-timeout 4
  --output /dev/null --write-out '%{http_code}')
if [[ "${CTIS_SMOKE_INSECURE_TLS:-0}" == "1" ]]; then
  echo "WARNING: TLS certificate verification has been disabled for this test only." >&2
  CURL_ARGS+=(--insecure)
fi

check() {
  local name="$1" path="$2" expected="$3" actual
  if ! actual=$(curl "${CURL_ARGS[@]}" "${BASE_URL}${path}"); then
    echo "FAIL: ${name}: server not reachable (${BASE_URL}${path})"
    return 1
  fi
  if [[ "${actual}" == "${expected}" ]]; then
    printf 'PASS  %-28s HTTP %s\n' "${name}" "${actual}"
  else
    printf 'FAIL  %-28s expected HTTP %s, got HTTP %s\n' "${name}" "${expected}" "${actual}"
    return 1
  fi
}

echo "JUSTCTIS HUB read-only anonymous administration smoke test"
echo "Target: ${BASE_URL}"
echo "No database writes, login secrets or user cookies are sent."
echo

check "Login page" "/login" "200"
check "Sector administration protected" "/api/v1/admin/sectors" "401"
check "Reference catalog protected" "/api/v1/admin/reference-options?category=organization_type" "401"
check "User list protected" "/api/v1/admin/users" "401"
check "Role list protected" "/api/v1/admin/roles" "401"
check "Audit list protected" "/api/v1/admin/audit" "401"
check "Activity import protected" "/api/v1/admin/import/activities?format=xlsx" "401"
check "VM import protected" "/api/v1/admin/import/vm-assets?format=xlsx" "401"

echo
echo "PASS: all anonymous API protection checks passed."
echo "NEXT: open /admin in a browser with your staging admin account to test real UI interactions."
