#!/bin/sh
set -eu
lib=/usr/lib/blazepiso
mkdir -p /etc/blazepiso
asset='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII='
printf '%s' "$asset" | sh "$lib/media-library" save shop
[ "$(sh "$lib/media-library" load shop)" = "$asset" ]
sh "$lib/media-library" list | grep '^shop|'
if printf '%s' "$asset" | sh "$lib/media-library" save ../bad;then exit 1;fi
if printf 'data:text/html;base64,AAAA' | sh "$lib/media-library" save unsafe;then exit 1;fi
mkdir -p /tmp/low-storage
printf '#!/bin/sh\necho "disk 100 100 0 100%% /etc/blazepiso"\n' > /tmp/low-storage/df;chmod +x /tmp/low-storage/df
if printf '%s' "$asset" | PATH=/tmp/low-storage:$PATH sh "$lib/media-library" save shop;then exit 1;fi
[ "$(sh "$lib/media-library" load shop)" = "$asset" ]
for i in $(seq 1 23);do printf '%s' "$asset" | sh "$lib/media-library" save "item$i";done
if printf '%s' "$asset" | sh "$lib/media-library" save overflow;then exit 1;fi
sh "$lib/media-library" delete shop
if sh "$lib/media-library" load shop;then exit 1;fi
mkdir -p /etc/blazepiso/web/roles;echo viewer > /etc/blazepiso/web/roles/reader
if REMOTE_USER=reader sh "$lib/access-policy" media-save;then exit 1;fi
echo MEDIA_LIBRARY_STORAGE_VALIDATION_AND_ROLE_TESTS_PASSED
