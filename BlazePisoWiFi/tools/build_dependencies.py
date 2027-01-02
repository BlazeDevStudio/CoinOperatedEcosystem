from pathlib import Path
import json,math,hashlib,tarfile,zipfile,io,sys
src=Path(sys.argv[1]);out=Path(sys.argv[2]);out.parent.mkdir(parents=True,exist_ok=True)
catalog=[]
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as zipout:
 for release,arch,manager,folder in [('25.12.2','mips_24kc','apk','mips_24kc'),('25.12.2','mipsel_24kc','apk','mipsel_24kc'),('24.10.1','mipsel_24kc','opkg','opkg-24.10.1-mipsel_24kc')]:
  root=src/folder;rows=json.loads((root/'resolved.json').read_text());profile=release+'-'+arch+'-'+manager;files={};sizes=[]
  for feed in ['base','packages','core']:
   for f in (['packages.adb'] if manager=='apk' else ['Packages','Packages.sig']):files[feed+'/'+f]=(root/feed/f).read_bytes()
  for p in rows:
   if manager=='apk':name=p['name'];version=p['version'];size=p['installed-size'];path=Path(p['download-url']);rel=path.parent.name+'/'+path.name
   else:name=p['Package'];version=p['Version'];size=int(p['Installed-Size']);rel=p['feed']+'/'+p['Filename']
   raw=(root/rel).read_bytes();files[rel]=raw;kib=4*math.ceil(size/4096);sha=hashlib.sha256(raw).hexdigest();sizes.append('|'.join(map(str,[name,version,kib,rel,sha])));catalog.append('|'.join(map(str,[profile,name,kib])))
  files['sizes.tsv']=('\n'.join(sizes)+'\n').encode();files['profile']=(release+' '+arch+' '+manager+'\n').encode()
  files['install.sh']=(Path(__file__).resolve().parents[1]/'openwrt/offline-dependencies').read_bytes().replace(b'\r\n',b'\n')
  target='ath79/generic' if arch=='mips_24kc' else 'ramips/mt7621'
  upstream='https://downloads.openwrt.org/releases/'+release+'/'
  feeds={f:upstream+('targets/'+target+'/packages' if f=='core' else 'packages/'+arch+'/'+f) for f in ['base','packages','core']}
  files['provenance.json']=json.dumps({'release':release,'arch':arch,'manager':manager,'source':upstream,'feeds':feeds,'packages':rows},indent=2).encode()
  files['UPSTREAM-NOTICES.txt']=(
   'Unmodified OpenWrt dependency packages. Each package retains its upstream license; this is not a license change.\n'
   'Package names, versions, license identifiers, upstream projects and origins are in provenance.json and the signed indexes.\n'
   'Download URLs: the feed URL in provenance.json plus the filename in sizes.tsv.\n'
   'OpenWrt build recipes/patches: https://git.openwrt.org/openwrt/openwrt.git and https://git.openwrt.org/feed/packages.git\n'
   'Release SDK/source references: '+upstream+'targets/'+target+'/\n'
   'Upstream source tarball mirror: https://sources.openwrt.org/\n'
   'These are laboratory artifacts for the owner, not a stable commercial release. Retain upstream license and source obligations when redistributing.\n'
  ).encode()
  files['SHA256SUMS']=''.join(hashlib.sha256(b).hexdigest()+'  '+n+'\n' for n,b in sorted(files.items())).encode()
  buf=io.BytesIO()
  with tarfile.open(fileobj=buf,mode='w:gz') as t:
   for name,raw in files.items():
    ti=tarfile.TarInfo('dependencies/'+name);ti.size=len(raw);ti.mode=0o644;t.addfile(ti,io.BytesIO(raw))
  zipout.writestr(profile+'.tgz',buf.getvalue());print(profile,len(buf.getvalue()))
 zipout.writestr('catalog.tsv','\n'.join(catalog)+'\n')
