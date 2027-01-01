"""Compile the tiny Linux helper with a pinned Zig C cross compiler."""
from pathlib import Path
import subprocess,hashlib,json
TARGETS={'x86_64':'x86_64-linux-musl','i386':'x86-linux-musl','aarch64':'aarch64-linux-musl','arm':'arm-linux-musleabi','mips':'mips-linux-musl','mipsel':'mipsel-linux-musl'}
def build(zig,out):
 out=Path(out);out.mkdir(parents=True,exist_ok=True)
 root=Path(__file__).resolve().parents[1];rows={}
 source=root/'controllers/serial/serial-lines.c'
 initial=hashlib.sha256(source.read_bytes().replace(b'\r\n',b'\n')).hexdigest()
 for name,target in TARGETS.items():
  dest=out/name
  subprocess.run([str(zig),'cc','-target',target,'-Os','-static','-s','-Wall','-Wextra','-Werror','-Wno-unused-variable',str(root/'controllers/serial/serial-lines.c'),'-o',str(dest)],check=True)
  data=dest.read_bytes();rows[name]={'target':target,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()};print(name,len(data),flush=True)
 rows['_source_sha256']=hashlib.sha256((root/'controllers/serial/serial-lines.c').read_bytes().replace(b'\r\n',b'\n')).hexdigest()
 assert rows['_source_sha256']==initial,'Source changed during compilation; rebuild all targets'
 (out/'manifest.json').write_text(json.dumps(rows,indent=2),encoding='utf-8')
if __name__=='__main__':
 import sys
 build(Path(sys.argv[1]),Path(sys.argv[2]))
