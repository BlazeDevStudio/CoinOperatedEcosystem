"""Convert a reviewed, local LuCI zoneinfo.uc snapshot to the compact router list.

No downloads occur during a product build. See docs/Timezones-Provenance.md.
"""
import argparse,re
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('source',type=Path)
p.add_argument('output',type=Path)
args=p.parse_args()
rows=re.findall(r"'([^']+)': '([^']*)'",args.source.read_text(encoding='utf-8'))
if len(rows)<400:raise ValueError('Expected a complete LuCI timezone mapping')
zones={'UTC':'UTC0'}
for name,rule in rows:
    if not re.fullmatch(r'[A-Za-z0-9_+/-]{1,80}',name):raise ValueError('Invalid zone name')
    if not re.fullmatch(r'[A-Za-z0-9+<>:,./-]{1,100}',rule):raise ValueError('Invalid timezone rule')
    if name in zones:raise ValueError('Duplicate zone')
    zones[name]=rule
args.output.write_text(''.join(name+'|'+rule+'\n' for name,rule in zones.items()),encoding='utf-8',newline='\n')
print(len(zones),'named zones written')
