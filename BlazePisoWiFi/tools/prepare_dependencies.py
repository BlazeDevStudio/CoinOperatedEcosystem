"""Fetch official dependencies for build_dependencies.py; never install packages.

APK preparation requires apk-tools 3 on the build host (Linux/OpenWrt).
The target router verifies original repository signatures at installation time.
"""
import argparse
import concurrent.futures
import gzip
import hashlib
import json
from pathlib import Path
import re
import subprocess
import urllib.request

PROFILES = {
    '25.12.2-mips_24kc-apk': ('25.12.2', 'mips_24kc', 'apk', 'ath79/generic', 'mips_24kc'),
    '25.12.2-mipsel_24kc-apk': ('25.12.2', 'mipsel_24kc', 'apk', 'ramips/mt7621', 'mipsel_24kc'),
    '24.10.1-mipsel_24kc-opkg': ('24.10.1', 'mipsel_24kc', 'opkg', 'ramips/mt7621', 'opkg-24.10.1-mipsel_24kc'),
}
ROOTS = ['sqlite3-cli', 'openssl-util', 'ip-bridge', 'flock', 'jsonfilter', 'uhttpd']


def fetch(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        return response.read()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('profile', choices=PROFILES)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--apk', default='apk', help='apk-tools 3 executable; APK profiles only')
    args = parser.parse_args()
    release, arch, manager, target, folder = PROFILES[args.profile]
    root = (args.out / folder).resolve()
    root.mkdir(parents=True, exist_ok=True)
    base = 'https://downloads.openwrt.org/releases/' + release + '/'
    urls = {f: base + ('targets/' + target + '/packages' if f == 'core' else 'packages/' + arch + '/' + f)
            for f in ['base', 'packages', 'core']}
    records = {}
    for feed, url in urls.items():
        directory = root / feed
        directory.mkdir(exist_ok=True)
        if manager == 'apk':
            (directory / 'packages.adb').write_bytes(fetch(url + '/packages.adb'))
        else:
            raw = gzip.decompress(fetch(url + '/Packages.gz'))
            (directory / 'Packages').write_bytes(raw)
            (directory / 'Packages.sig').write_bytes(fetch(url + '/Packages.sig'))
            for block in raw.decode().split('\n\n'):
                row = dict(line.split(': ', 1) for line in block.splitlines()
                           if ': ' in line and not line.startswith(' '))
                if 'Package' in row:
                    row['feed'] = feed
                    records[row['Package']] = row
    if manager == 'apk':
        repos = root / 'repositories'
        repos.write_text(''.join(str(root / feed / 'packages.adb') + '\n' for feed in urls), encoding='utf-8')
        command = [args.apk, '--arch', arch, '--repositories-file', str(repos), '--no-network',
                   'query', '--recursive', '--from', 'repositories', '--format', 'json', '--fields', 'all']
        rows = json.loads(subprocess.check_output(command + ROOTS))
    else:
        providers = {v.strip(): name for name, row in records.items()
                     for v in row.get('Provides', '').split(',') if v.strip()}
        selected = {}

        def pick(name):
            if name in selected:
                return
            row = records[name]
            selected[name] = row
            for dependency in row.get('Depends', '').split(','):
                if not dependency.strip():
                    continue
                choices = [re.split(r'[ (]', part.strip())[0] for part in dependency.split('|')]
                if choices == ['libc']:
                    continue  # Already required in the compatible OpenWrt base OS.
                match = next((n if n in records else providers[n] for n in choices
                              if n in records or n in providers), None)
                if not match:
                    raise ValueError('Unresolved dependency: ' + dependency)
                pick(match)

        for name in ROOTS:
            pick(name)
        rows = list(selected.values())

    def download(row):
        if manager == 'apk':
            path = Path(row['download-url'])
            feed, name, size = path.parent.name, path.name, row['file-size']
        else:
            feed, name, size = row['feed'], row['Filename'], int(row['Size'])
        if feed not in urls or not re.fullmatch(r'[A-Za-z0-9_+.~-]+\.(apk|ipk)', name):
            raise ValueError('Unsafe package filename')
        raw = fetch(urls[feed] + '/' + name)
        if len(raw) != size:
            raise ValueError('Package size changed: ' + name)
        if manager == 'opkg' and hashlib.sha256(raw).hexdigest() != row['SHA256sum']:
            raise ValueError('Package hash changed: ' + name)
        (root / feed / name).write_bytes(raw)

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(download, rows))
    (root / 'resolved.json').write_text(json.dumps(rows, indent=2), encoding='utf-8')
    print(args.profile, len(rows), 'packages prepared; target signature and solver checks remain required')


if __name__ == '__main__':
    main()
