#!/bin/sh
# Run on an installed router. Only the temporary settings directory is written.
set -eu
BP_HOME=${BP_HOME:-/usr/lib/blazepiso}
BP_DATA=$(mktemp -d /tmp/blaze-design-test.XXXXXX)
export BP_HOME BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
sh "$BP_HOME/save-theme" < "$BP_HOME/default-theme.json"
[ "$(jsonfilter -i "$BP_DATA/portal.json" -e '@.brand')" = 'Blaze PisoWiFi' ]
cp "$BP_DATA/portal.json" "$BP_DATA/published"
if printf '%s' '{"brand":"incomplete"}' | sh "$BP_HOME/save-theme";then exit 1;fi
cmp -s "$BP_DATA/portal.json" "$BP_DATA/published"
echo 'PASS valid theme published and invalid edit preserved the published design'
