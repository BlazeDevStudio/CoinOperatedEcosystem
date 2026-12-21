#!/bin/sh
# Run on Linux with OpenSSL, flock and the packaged payload as the first argument.
set -eu
export BP_HOME="$(cd "$1" && pwd)"
BP_DATA=$(mktemp -d);export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448
acct() { sh "$BP_HOME/accounts" "$@"; }
submit() { printf '%s\n' "$@" | acct; }
saved() { submit "$@" | grep -qx Saved; }
denied() { submit "$@" | grep -q '403 Forbidden'; }
mkdir "$BP_DATA/web"
first=$(openssl rand -hex 12)
next=$(openssl rand -hex 12)
other=$(openssl rand -hex 12)
# Legacy bootstrap and migration must preserve the original user.
printf '%s\n' "$first" > "$BP_DATA/web/password"
acct initialize
saved 'accounts add' "$first" second second "$other" end
denied 'accounts edit' "$other" admin admin "$next" end
denied 'accounts remove' "$first" admin admin '' end
denied 'accounts add' "$first" second second "$other" end
HTTPS=off denied accounts
saved 'accounts edit' "$first" admin operator "$next" end
test ! -e "$BP_DATA/web/password"
REMOTE_USER=operator
denied 'accounts edit' "$first" operator operator "$other" end
saved 'accounts remove' "$next" second second '' end
sum=$(sha256sum "$BP_DATA/web/realm");acct initialize;test "$sum" = "$(sha256sum "$BP_DATA/web/realm")"
test "$(submit accounts | tail -n 2)" = "$(printf 'operator\noperator')"
printf 'PASS migration, authenticated add, edit, removal, protected current account, repair persistence\n'
if test -f "$BP_HOME/initial-admin.hash";then
 BP_DATA="$BP_DATA/fresh";mkdir -p "$BP_DATA";acct initialize
 test ! -f "$BP_DATA/web/password"
 test "$(awk -F: '$1=="/admin"{print $3}' "$BP_DATA/web/realm")" = "$(cat "$BP_HOME/initial-admin.hash")"
 echo 'PASS owner default on fresh install'
 BP_DATA=${BP_DATA%/fresh}
fi
