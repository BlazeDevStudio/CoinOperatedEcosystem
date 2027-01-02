"""Build the three router profiles, then optionally compile the firmware and Windows installer."""
from pathlib import Path
from controller_bundle import bundle
from admin_preview.build import build as build_preview
from portal_template import owner_portal
import json
import argparse, re, hashlib, io, os, shutil, subprocess, tarfile, tempfile, zipfile

ROOT = Path(__file__).resolve().parents[1]
def digest(data):
    return hashlib.sha256(data).hexdigest()

def package(edition, out, verifier=None, portal_template=None, serial_native=None):
    files = {}
    def add(dest, src):
        files[dest] = (ROOT/src).read_bytes().replace(b'\r\n', b'\n')
    if verifier is not None:
        files["payload/initial-admin.hash"] = verifier
    for name in ("common","schema.sql"):
        add("payload/"+name, "core/"+name)
    for name in ("migration","media-library","media-capacity","network-diagnostics","serial-device","serial-pulses","serial-account","serial-settings","gate","vendo-network","usb-diagnostics","usb-inventory","gpio-inventory","slot-delete","scheduler","domain-rules","session-transfer","radio-hardware","admin-audit","session-policy","plan-terms","service","driver","apply-schema","remote-config","admin-operations","management-extra","benefits","access-policy","network-settings","network-recover","lamp-state","system-settings","system-actions","backup","restore","restore-web","bandwidth","configure-driver","accounts","web-access","set-address","check-web"):
        add("payload/"+name,"openwrt/"+name)
    add("bootstrap-admin","openwrt/bootstrap-admin")
    for name in ("uninstall.sh","probe.sh","install.sh"):
        add(name, "openwrt/"+name)
    add("payload/probe.sh","openwrt/probe.sh")
    add("payload/uninstall.sh","openwrt/uninstall.sh")
    for area,script,endpoint in (("customer","public-api","api"),("admin","admin-api","manage"),("controller","controller-api","event")):
        add("payload/"+area+"/cgi-bin/"+endpoint,"openwrt/"+script)
    add("payload/admin/access-rules.js","portal/access-rules.js")
    add("payload/admin/audit.js","portal/audit.js")
    if edition!="UltraLight":
        add("payload/timezones","openwrt/timezones")
        add("LICENSE-LuCI","docs/licenses/LuCI-LICENSE.txt")
    full = edition=="Full"
    add("payload/controller/cgi-bin/enroll","openwrt/enroll")
    add("payload/admin/remote.js","portal/remote.js")
    add("payload/admin/management.js","portal/management.js")
    add("payload/admin/network.js","portal/network.js")
    add("payload/save-theme","openwrt/save-theme")
    add("payload/theme-library","openwrt/theme-library")
    add("payload/admin/studio.js","portal/studio.js")
    add("payload/admin/operations.js","portal/operations.js")
    add("payload/admin/benefits.js","portal/benefits.js")
    add("payload/admin/session-policies.js","portal/session-policies.js")
    add("payload/admin/plan-terms.js","portal/plan-terms.js")
    add("payload/local-admin","openwrt/local-admin")
    add("payload/uplink-cgi/access","openwrt/uplink-api")
    add("payload/uplink/index.html","portal/uplink-entry.html")
    add("payload/default-theme.json","portal/default-theme.json")
    add("payload/customer/cgi-bin/theme","openwrt/public-theme")
    add("payload/customer/customer.css","portal/customer.css")
    add("payload/customer/lpb.js","portal/lpb.js")
    add("payload/admin/units.js","portal/units.js")
    add("payload/admin/slots.js","portal/slots.js")
    add("payload/admin/accounts.js","portal/accounts.js")
    add("payload/admin/designer.js","portal/designer.js")
    add("payload/admin/scheduler.js","portal/scheduler.js")
    owner_html = None
    if portal_template and edition!="UltraLight":
        owner_html, css, animation, raw_template, raw_css = owner_portal(portal_template, (ROOT/"portal/customer.html").read_text(encoding="utf-8"))
        files["payload/customer/customer.css"] = (css+"\n.blaze-splash"+(ROOT/"portal/customer.css").read_text(encoding="utf-8").split(".blaze-splash",1)[1]).encode()
        files["payload/customer/coin-insert.gif"] = animation
        defaults = json.loads(files["payload/default-theme.json"])
        defaults.update(accent="#0000ff", accent2="#00ffff", background="#000000", text="#ffffff", custom_html=raw_template, custom_css=raw_css)
        files["payload/default-theme.json"] = json.dumps(defaults).encode()
    for kind in ("customer","admin"):
        add("payload/"+kind+"/base.css","portal/base.css")
        add("payload/"+kind+"/"+kind+".js","portal/"+kind+".js")
        html = owner_html if kind == "customer" and owner_html else (ROOT/("portal/"+kind+".html")).read_text(encoding="utf-8")
        if kind=="customer":
            html=html.replace('<script src="/customer.js">','<script src="/lpb.js"></script><script src="/customer.js">')
        html=html.replace("<!--VOUCHER-->",'<section data-part="vouchers" id="voucher-panel" class="panel" data-voucher><h2 data-theme="voucher_label">Voucher</h2><div class="row"><input id="code" aria-label="Voucher code" placeholder="Voucher code"><button id="redeem" class="action primary">Redeem</button></div><output id="voucher-msg" aria-live="polite"></output></section>' if full else '')
        html=html.replace("<!--VOUCHERNAV-->",'<a class="action" href="#voucher-panel" data-voucher data-theme="voucher_label">Voucher</a>' if full else '')
        html=html.replace("<!--FULL-->",'<section><h2>Reports and vouchers</h2><button data-action="daily">Daily sales</button><button data-action="history">Recent transactions</button><label>Voucher seconds<input id="duration" type="number" value="3600"></label><button data-form="voucher duration">Create voucher</button></section>' if full else '')
        html=html.replace("<!--PERCLIENT-->",'<label>Per client KiB/s<input type="number" min="0" id="clientrate" value="0"></label>' if full else "").replace(" PERCLIENTARG"," clientrate" if full else "")
        if kind=="admin":
            html=html.replace("<!--NETWORKCONTROLS-->",(ROOT/"portal/network-controls.html").read_text(encoding="utf-8"))
            html=html.replace('<!--REPORTNAV-->','<a href="#reports">Sales &amp; vouchers</a>' if full else '')
            html=html.replace('<section><h2>Reports and vouchers</h2>','<article id="reports" hidden><h1>Sales and vouchers</h1><section>').replace('Create voucher</button></section>','Create voucher</button></section></article>')
            if full:
                controls=(ROOT/"portal/report-controls.html").read_text(encoding="utf-8")
                html=html.replace('<h1>Sales and vouchers</h1>', '<h1>Sales and vouchers</h1>'+controls)
            files["payload/admin/admin/index.html"]=html.encode()
            add("payload/admin/station.css","portal/station.css")
        else:
            add("payload/customer/admin/index.html","portal/admin-redirect.html")
        files["payload/"+kind+"/index.html"]=html.encode()
    files["payload/edition"]=(edition+'\n').encode()
    if edition=="UltraLight":
        for optional in ["usb-inventory","gpio-inventory","media-library","media-capacity","scheduler","migration","slot-delete"]:
            del files["payload/"+optional]
        original=(ROOT/'portal/admin.html').read_text(encoding='utf-8')
        accounts=re.search(r'<article id="accounts".*?</article>',original,re.S).group()
        compact=(ROOT/'portal/ultra-admin.html').read_text(encoding='utf-8').replace('<!--ACCOUNTS-->',accounts)
        files['payload/admin/index.html']=files['payload/admin/admin/index.html']=compact.encode()
        add('payload/admin/admin.js','portal/ultra-admin.js')
        add('payload/admin/station.css','portal/ultra.css')
        for name in ['slots.js','management.js','network.js','operations.js','benefits.js','studio.js','designer.js','scheduler.js']:
            del files['payload/admin/'+name]
        del files['payload/customer/lpb.js']
        files['payload/customer/index.html']=files['payload/customer/index.html'].replace(b'<script src="/lpb.js"></script>',b'')
    files['payload/storage-reserve-kib']=(('384' if edition=='UltraLight' else '1024')+'\n').encode()
    add("payload/VERSION","VERSION")
    add("LICENSE","LICENSE")
    # Block rounding plus generated uplink pages and directory metadata. This is
    # deliberately larger than the compressed download or raw source byte count.
    sizes=[len(data) for name,data in files.items() if name.startswith("payload/")]
    sizes.extend(len(files["payload/"+area+"/index.html"]) for area in ("admin","customer"))
    estimate=128+sum(4*((size+4095)//4096) for size in sizes)
    files['install-size-kib.txt']=str(estimate).encode()
    if not serial_native:raise ValueError('Build the native serial helper and pass --serial-native DIR')
    native=json.loads((serial_native/'manifest.json').read_text(encoding='utf-8'))
    if native['_source_sha256']!=digest((ROOT/'controllers/serial/serial-lines.c').read_bytes().replace(b'\r\n',b'\n')):raise ValueError('Rebuild native serial helpers after source changes')
    maximum=0
    for arch in ('arm','aarch64','mips','mipsel','i386','x86_64'):
        raw=(serial_native/arch).read_bytes()
        if digest(raw)!=native[arch]['sha256']:raise ValueError('Native helper hash mismatch: '+arch)
        files['native/'+arch+'/serial-lines']=raw;maximum=max(maximum,len(raw))
    estimate+=4*((maximum+4095)//4096)
    files['install-size-kib.txt']=str(estimate).encode()
    add('LICENSE-musl','docs/licenses/musl-COPYRIGHT.txt')
    files["MANIFEST.sha256"]=''.join(digest(v)+'  '+k+'\n' for k,v in sorted(files.items())).encode()
    buffer=io.BytesIO()
    with tarfile.open(fileobj=buffer,mode="w:gz") as archive:
        for name,data in files.items():
            info=tarfile.TarInfo(name);info.size=len(data);info.mode=0o755 if '/cgi-bin/' in name or name.endswith('.sh') or name.split('/')[-1] in ('driver','gate','service') else 0o644
            archive.addfile(info,io.BytesIO(data))
    with zipfile.ZipFile(out/f'BlazePisoWiFi-{edition}.zip','w') as z:
        z.writestr("install-size-kib.txt",str(estimate))
        z.writestr("storage-reserve-kib.txt",'384' if edition=='UltraLight' else '1024')
        z.writestr('overlay.tar.gz',buffer.getvalue());z.writestr('MANIFEST.sha256',files['MANIFEST.sha256'])
    return buffer.getvalue()

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--esp-index',type=Path,help='ESP8266 board manager JSON for the complete controller source bundle')
    p.add_argument('--esp-downloads',type=Path,help='Arduino downloads/packages directory')
    p.add_argument('--firmware',type=Path,help='Prebuilt RemoteCS .bin; otherwise build with arduino-cli')
    p.add_argument('--portal-template',type=Path,help='Owner-supplied LPB 15.3 Blue design ZIP')
    p.add_argument('--dependency-bundles',type=Path,required=True)
    p.add_argument('--serial-native',type=Path,required=True,help='Directory built by tools/build_serial.py with manifest.json')
    p.add_argument('--packages-only',action='store_true')
    p.add_argument('--plink',type=Path,default=Path('C:/Program Files/PuTTY/plink.exe'))
    p.add_argument('--initial-admin-verifier',type=Path,help='Private first-install SHA512-crypt verifier')
    p.add_argument('--esptool-zip',type=Path,help='Official esptool v5.1.0 Windows amd64 archive')
    args=p.parse_args();out=args.out.resolve();out.mkdir(parents=True,exist_ok=True)
    verifier=args.initial_admin_verifier.read_bytes().strip() if args.initial_admin_verifier else None
    if verifier is not None and not re.fullmatch(rb'\$6\$[./0-9A-Za-z]{1,16}\$[./0-9A-Za-z]{86}',verifier):
        p.error('Invalid first-install verifier')
    for edition in ('UltraLight','Lite','Full'):package(edition,out,verifier,args.portal_template,args.serial_native)
    build_preview(out)
    if args.esp_index and args.esp_downloads:bundle(ROOT,out,args.esp_index,args.esp_downloads)
    if args.packages_only:return
    firmware=out/'BlazePisoWiFi-ESP8266-RemoteCS.bin'
    if args.firmware:shutil.copyfile(args.firmware,firmware)
    else:
        with tempfile.TemporaryDirectory() as build:
            subprocess.run(['arduino-cli','compile','--fqbn','esp8266:esp8266:nodemcuv2:eesz=4M1M','--output-dir',build,str(ROOT/'controller/RemoteCS')],check=True)
            shutil.copyfile(Path(build)/'RemoteCS.ino.bin',firmware)
    csc=Path(os.environ['WINDIR'])/'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    resources={name:out/name for name in ['BlazePisoWiFi-UltraLight.zip','BlazePisoWiFi-Lite.zip','BlazePisoWiFi-Full.zip',firmware.name]}
    if not args.esptool_zip or digest(args.esptool_zip.read_bytes()) != "f68a8f7728adfc59cd60f9424928199e76eac66372c7bdc23898aa32753a437a":
        p.error("Supply the official esptool v5.1.0 Windows amd64 ZIP using --esptool-zip")
    source = out/'BlazePisoWiFi-ESP8266-RemoteCS.zip'
    if not (args.esp_index and args.esp_downloads):
        p.error("Supply --esp-index and --esp-downloads to embed the current complete Arduino source")
    shutil.copyfile(args.dependency_bundles,out/'BlazePisoWiFi-OfflineDependencies.zip')
    resources.update({'BlazePisoWiFi-OfflineDependencies.zip':out/'BlazePisoWiFi-OfflineDependencies.zip'})
    resources.update({source.name:source,'esptool.zip':args.esptool_zip})
    resources.update({'plink.exe':args.plink,'PuTTY-LICENCE':args.plink.parent/'LICENCE','probe.sh':ROOT/'openwrt/probe.sh'})
    subprocess.run([str(csc),'/nologo','/codepage:65001','/target:winexe','/platform:anycpu','/optimize+','/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.IO.Compression.dll','/reference:System.IO.Compression.FileSystem.dll','/out:'+str(out/'BlazePisoWiFi-Installer.exe')]+['/resource:'+str(path)+','+name for name,path in resources.items()]+[str(f) for f in sorted((ROOT/'installer').glob('*.cs'))],check=True)
if __name__=='__main__':main()
