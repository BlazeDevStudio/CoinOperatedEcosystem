#!/bin/sh
# Run on an installed router. Only the temporary settings directory is written.
set -eu
BP_HOME=${BP_HOME:-/usr/lib/blazepiso}
BP_DATA=$(mktemp -d /tmp/blaze-design-test.XXXXXX)
export BP_HOME BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
sh "$BP_HOME/save-theme" < "$BP_HOME/default-theme.json"
[ "$(jsonfilter -i "$BP_DATA/portal.json" -e '@.brand')" = 'Blaze PisoWiFi' ]
. /usr/share/libubox/jshn.sh
json_load "$(cat "$BP_HOME/default-theme.json")"
json_add_string custom_html '<h2 class="status">Station</h2><div data-component="purchase"></div>'
json_add_string custom_css '.status { color: navy; }'
json_add_string sound_open 'data:audio/mpeg;base64,SUQz'
json_dump | sh "$BP_HOME/save-theme"
[ "$(jsonfilter -i "$BP_DATA/portal.json" -e '@.custom_css')" = '.status { color: navy; }' ]
cp "$BP_DATA/portal.json" "$BP_DATA/published"
if printf '%s' '{"brand":"incomplete"}' | sh "$BP_HOME/save-theme";then exit 1;fi
cmp -s "$BP_DATA/portal.json" "$BP_DATA/published"
echo 'PASS valid theme published and invalid edit preserved the published design'
