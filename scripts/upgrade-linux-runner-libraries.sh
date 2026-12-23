#!/usr/bin/env bash
# The AppImage also bundles libraries that come preinstalled on the CI runner,
# such as Avahi, CUPS and Kerberos. The runner image lags behind Ubuntu, and an
# outdated copy ships without its security fixes and has no source left in the
# archive for build-linux-system-sources.sh to collect.
#
# Run this after `apt-get update` and the pinned dependency install.

set -euo pipefail

outdated_libraries() {
  local plan
  # Ubuntu phases updates, but its Sources index drops the old version at once.
  plan=$(apt-get --simulate -o APT::Get::Always-Include-Phased-Updates=true upgrade) || return
  awk '$1 == "Inst" && $2 ~ /^lib/ && / \(.* Ubuntu:/ { print $2 }' <<<"$plan"
}

outdated=$(outdated_libraries)
if [[ -n $outdated ]]; then
  mapfile -t libraries <<<"$outdated"
  sudo apt-get install -y --only-upgrade --no-install-recommends "${libraries[@]}"
fi

outdated=$(outdated_libraries)
[[ -z $outdated ]] || {
  echo "error: runner libraries are still outdated: ${outdated//$'\n'/ }" >&2
  exit 1
}
echo "Runner libraries match Ubuntu's current versions"
