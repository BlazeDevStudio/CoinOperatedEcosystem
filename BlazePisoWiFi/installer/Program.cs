using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.IO.Ports;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Blaze {
 internal static class Deploy {
  public const string Verification="set -e; test -f /etc/blazepiso/owned; nft list set inet blazepiso paid >/dev/null; sh /usr/lib/blazepiso/check-web; sqlite3 /etc/blazepiso/ledger.db 'PRAGMA quick_check' | grep -x ok; cat /usr/lib/blazepiso/edition; echo 'Portal, dashboard, ledger and firewall verified'";
  public static byte[] Overlay(string edition){
   if(edition!="Full"&&edition!="Lite"&&edition!="UltraLight")throw new ArgumentException("Select an edition");
   using(var ms=new MemoryStream(Transport.Asset("BlazePisoWiFi-"+edition+".zip")))
   using(var zip=new ZipArchive(ms))using(var input=zip.GetEntry("overlay.tar.gz").Open())using(var output=new MemoryStream()){
    input.CopyTo(output);return output.ToArray();
   }
  }
  public static Task<string> Probe(Route r,string k,string p,CancellationToken ct){
   var script=Encoding.UTF8.GetString(Transport.Asset("probe.sh")).Replace("\r\n","\n");
   return Transport.Ssh(r,k,p,"sh -s",Encoding.UTF8.GetBytes(script),ct);
  }
  static string DependencyProfile(string info){return Value(info,"release")+"-"+Value(info,"package_arch")+"-"+Value(info,"manager");}
  static byte[] DependencyAsset(string name){using(var ms=new MemoryStream(Transport.Asset("BlazePisoWiFi-OfflineDependencies.zip")))using(var z=new ZipArchive(ms)){var e=z.GetEntry(name);if(e==null)return null;using(var input=e.Open())using(var output=new MemoryStream()){input.CopyTo(output);return output.ToArray();}}}
  static long DependencySize(string info){
   var raw=DependencyAsset("catalog.tsv");string prefix=DependencyProfile(info)+"|",installed=" "+Value(info,"installed_packages")+" ";bool found=false;long size=0;
   foreach(var row in Encoding.UTF8.GetString(raw).Split('\n'))if(row.StartsWith(prefix)){found=true;var f=row.Split('|');if(!installed.Contains(" "+f[1]+" "))size+=long.Parse(f[2]);}
   return found?size:-1;
  }
  static byte[] InstallInput(string edition,string password){
   if(password.IndexOfAny(new[]{'\r','\n','\0'})>=0)throw new IOException("The SSH password must be a single line.");
   byte[] first=Encoding.UTF8.GetBytes(password+"\n"),overlay=Overlay(edition),input=new byte[first.Length+overlay.Length];
   Buffer.BlockCopy(first,0,input,0,first.Length);Buffer.BlockCopy(overlay,0,input,first.Length,overlay.Length);Array.Clear(first,0,first.Length);return input;
  }
  public static async Task<string> Install(Route r,string k,string p,string ed,CancellationToken ct){
   string info=await Probe(r,k,p,ct),file="/tmp/blaze-deps-"+Guid.NewGuid().ToString("N")+".tgz";
   byte[] deps=ed=="UltraLight"?null:DependencyAsset(DependencyProfile(info)+".tgz");
   string available=" "+Value(info,"dependencies")+" ";
   var required=ed=="UltraLight"?new[]{"sqlite3","openssl","uhttpd","flock","jsonfilter"}:new[]{"sqlite3","openssl","uhttpd","flock","jsonfilter","bridge"};
   if(deps==null&&required.Any(n=>!available.Contains(" "+n+" ")))throw new IOException("No matching offline dependency bundle for "+DependencyProfile(info)+". Install the required dependencies for this exact OpenWrt release first, or use an installer containing its matching bundle.");
   string result=null;Exception error=null;
   try{
    if(deps!=null)await Transport.Ssh(r,k,p,"umask 077; cat > "+file,deps,ct);
    string unpack=deps==null?"":"tar xzf "+file+"; ";
    string cmd="set -e; IFS= read -r bootstrap; d=$(mktemp -d /tmp/blaze-install.XXXXXX); trap 'rm -rf \"$d\"' EXIT; cd \"$d\"; tar xzf -; sha256sum -c MANIFEST.sha256 >/dev/null; "+unpack+"printf '%s\\n' \"$bootstrap\" | sh install.sh auto bootstrap-stdin; unset bootstrap";
    byte[] input=InstallInput(ed,p);try{result=await Transport.Ssh(r,k,p,cmd,input,ct);}finally{Array.Clear(input,0,input.Length);}
   }catch(Exception e){error=e;}
   if(deps!=null){try{await Transport.Ssh(r,k,p,"rm -f "+file,null,CancellationToken.None);}catch{if(error==null)throw;}}
   if(error!=null)throw error;return result;
  }
  public static string Value(string info,string key){return info.Split('\n').Where(l=>l.StartsWith(key+"=")).Select(l=>l.Substring(key.Length+1).Trim()).FirstOrDefault()??"";}
  static long PackageSizeKiB(string edition){
   using(var ms=new MemoryStream(Transport.Asset("BlazePisoWiFi-"+edition+".zip")))
   using(var zip=new ZipArchive(ms))
   using(var reader=new StreamReader(zip.GetEntry("install-size-kib.txt").Open()))return long.Parse(reader.ReadToEnd());
  }
  public static string Recommend(string info){
   long free,flash,ram;
   if(!long.TryParse(Value(info,"free_kib"),out free)||!long.TryParse(Value(info,"flash_estimate_kib"),out flash)||!long.TryParse(Value(info,"ram_kib"),out ram))throw new IOException("Incomplete router capability report");
   string deps=" "+Value(info,"dependencies")+" ";
   if(!deps.Contains(" fw4 ")||!deps.Contains(" nft "))throw new IOException("This build requires firewall4 and nftables.");
   long bundled=DependencySize(info);
   long reserve=1024+(bundled>=0?bundled:new[]{"sqlite3","openssl","uhttpd","flock","bridge","jsonfilter"}.Count(n=>!deps.Contains(" "+n+" "))*3072);
   long lite=reserve+PackageSizeKiB("Lite");
   if(free<lite){
    long ultra=384+PackageSizeKiB("UltraLight");
    if(new[]{"sqlite3","openssl","uhttpd","flock","jsonfilter"}.All(n=>deps.Contains(" "+n+" "))&&free>=ultra)return "UltraLight";
    throw new IOException("Ultra Light needs "+ultra+" KiB plus preinstalled sqlite3, openssl, uhttpd, flock and jsonfilter. Lite needs "+lite+" KiB including dependency reserve.");
   }
   return flash>20480&&ram>=65536&&free>=reserve+PackageSizeKiB("Full")?"Full":"Lite";
  }
 }
 internal class Window:Form {
  readonly ComboBox adapters=new ComboBox(),hosts=new ComboBox(),edition=new ComboBox(),modes=new ComboBox();
  readonly TextBox password=new TextBox(),log=new TextBox();
  readonly FlowLayoutPanel actions=new FlowLayoutPanel(), fields=new FlowLayoutPanel();
  readonly FlowLayoutPanel primary=new FlowLayoutPanel(),maintenance=new FlowLayoutPanel(),controller=new FlowLayoutPanel();
  readonly Label status=new Label();readonly ProgressBar progress=new ProgressBar();
  Route route; string pin,verifiedAddress,capabilities;CancellationTokenSource active,tunnel;
  public Window(){
   Text="Blaze PisoWiFi Installer";BackColor=Color.FromArgb(239,245,251);ClientSize=new Size(915,700);MinimumSize=new Size(760,620);AutoScaleMode=AutoScaleMode.Dpi;Font=new Font("Segoe UI",10);
   var grid=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(18),RowCount=7,ColumnCount=1};Controls.Add(grid);
   grid.RowStyles.Add(new RowStyle(SizeType.Absolute,88));
   var banner=new Panel{Dock=DockStyle.Fill,BackColor=Color.FromArgb(16,38,61),Padding=new Padding(16,8,16,8)};
   banner.Controls.Add(new Label{Dock=DockStyle.Bottom,Text="Router installation  /  Controller setup",ForeColor=Color.FromArgb(154,215,237),Height=24});
   banner.Controls.Add(new Label{Dock=DockStyle.Top,Text="Blaze PisoWiFi",ForeColor=Color.White,Font=new Font("Segoe UI",21,FontStyle.Bold),Height=40});grid.Controls.Add(banner);
   fields.Dock=DockStyle.Fill;fields.AutoScroll=true;grid.RowStyles.Add(new RowStyle(SizeType.Absolute,180));grid.Controls.Add(fields);
   Field("Network adapter",adapters,360);Field("Router address",hosts,165);password.UseSystemPasswordChar=true;Field("Root password",password,170);
   edition.Items.AddRange(new object[]{"UltraLight","Lite","Full"});edition.SelectedIndex=0;Field("Edition",edition,85);
   Field("Detected coin-slot connection",modes,224);SetModes(null);
   foreach(var a in Adapter.All().OrderByDescending(x=>x.Name.ToLower().Contains("usb")))adapters.Items.Add(a);
   if(adapters.Items.Count>0)adapters.SelectedIndex=0;
   foreach(var c in new[]{adapters,edition,modes})c.DropDownStyle=ComboBoxStyle.DropDownList;
   actions.Dock=DockStyle.Fill;actions.AutoScroll=true;grid.RowStyles.Add(new RowStyle(SizeType.Absolute,190));grid.Controls.Add(actions);
   actions.WrapContents=false;actions.FlowDirection=FlowDirection.LeftToRight;
   Group("Installation",primary,265);Group("Station maintenance",maintenance,342);Group("Controllers",controller,186);

   Button("Discover",Discover);Button("Connect",Connect);Button("Install / Update",Install);Button("Verify",Verify);Button("Dashboard",Dashboard);Button("Web login",WebLogin);
   Button("Repair",Repair);Button("Set slot",async ()=>{NeedRouter();string mode=SelectedMode();string spec=Mapping.Choose(mode,capabilities);Log(await Cmd("sh /usr/lib/blazepiso/configure-driver slot1 "+spec));});Button("Uninstall",Remove);Button("Backup",Backup);Button("Restore settings",Restore);Button("ESP8266 setup",()=>{using(var dialog=new ControllerSetup())dialog.ShowDialog(this);return Task.FromResult(0);});
   var cancel=new Button{Text="Cancel",AutoSize=true};cancel.Click+=(s,e)=>{if(active!=null)active.Cancel();};maintenance.Controls.Add(cancel);
   var save=new Button{Text="Export log",AutoSize=true};save.Click+=(s,e)=>{using(var d=new SaveFileDialog{FileName="Blaze-install.log"})if(d.ShowDialog()==DialogResult.OK)File.WriteAllText(d.FileName,log.Text);};maintenance.Controls.Add(save);
   var toggle=new Button{Text="Show / hide log",AutoSize=true};toggle.Click+=(s,e)=>log.Visible=!log.Visible;maintenance.Controls.Add(toggle);
   grid.RowStyles.Add(new RowStyle(SizeType.Absolute,28));status.Dock=DockStyle.Fill;status.Text="Select the adapter connected to the test router.";grid.Controls.Add(status);
   grid.RowStyles.Add(new RowStyle(SizeType.Absolute,12));progress.Dock=DockStyle.Fill;grid.Controls.Add(progress);
   grid.RowStyles.Add(new RowStyle(SizeType.Percent,100));log.Multiline=true;log.ReadOnly=true;log.ScrollBars=ScrollBars.Vertical;log.Dock=DockStyle.Fill;grid.Controls.Add(log);
   hosts.TextChanged+=(s,e)=>Reset();adapters.SelectedIndexChanged+=(s,e)=>Reset();
   FormClosing+=(s,e)=>{if(active!=null)active.Cancel();Reset();};
  }
  void Group(string title,FlowLayoutPanel body,int width){
   var card=new GroupBox{Text=title,Width=width,Height=165,Padding=new Padding(7),ForeColor=Color.FromArgb(26,70,105),BackColor=Color.White};
   body.Dock=DockStyle.Fill;body.AutoScroll=true;card.Controls.Add(body);actions.Controls.Add(card);
  }
  void Field(string label,Control c,int width){var box=new FlowLayoutPanel{FlowDirection=FlowDirection.TopDown,WrapContents=false,Width=width+8,Height=70};box.Controls.Add(new Label{Text=label,AutoSize=true});c.Width=width;box.Controls.Add(c);fields.Controls.Add(box);}
  void Button(string label,Func<Task> handler){var b=new Button{Text=label,AutoSize=true,FlatStyle=FlatStyle.Flat,Padding=new Padding(7,3,7,3),BackColor=label=="Connect"||label=="Install / Update"?Color.FromArgb(6,120,158):Color.White,ForeColor=label=="Connect"||label=="Install / Update"?Color.White:Color.FromArgb(24,53,80)};b.FlatAppearance.BorderColor=Color.FromArgb(163,190,211);var group=label=="Set slot"||label=="ESP8266 setup"?controller:new[]{"Discover","Connect","Install / Update","Verify","Dashboard","Web login"}.Contains(label)?primary:maintenance;group.Controls.Add(b);b.Click+=async (s,e)=>{
   if(active!=null)return;active=new CancellationTokenSource();progress.Style=ProgressBarStyle.Marquee;fields.Enabled=false;status.Text=label+"…";
   try{await handler();Log(label+" completed.");}catch(Exception ex){Log(ex is OperationCanceledException?"Cancelled. Reconnect and verify router state.":ex.Message);}finally{active.Dispose();active=null;progress.Style=ProgressBarStyle.Blocks;fields.Enabled=true;}
  };}
  void SetModes(string info){
   modes.Items.Clear();
   for(int i=0;i<Mapping.Keys.Length;i++)if(Mapping.Devices(info,Mapping.Keys[i]).Length>0)modes.Items.Add(Mapping.Labels[i]);
   modes.Enabled=modes.Items.Count>0;if(!modes.Enabled)modes.Items.Add("Connect to detect hardware");
   modes.SelectedIndex=0;
  }
  string SelectedMode(){int i=Array.IndexOf(Mapping.Labels,modes.Text);if(i<0)throw new IOException("Connect and detect router hardware first.");return Mapping.Keys[i];}
  void Reset(){capabilities=null;SetModes(null);if(tunnel!=null){tunnel.Cancel();tunnel=null;}if(route!=null)route.Dispose();route=null;pin=null;verifiedAddress=null;}
  void Log(string value){log.AppendText(value+Environment.NewLine);status.Text=value.Split('\n').Last().Trim();}
  CancellationToken CT{get{return active.Token;}}
  async Task Discover(){var a=(Adapter)adapters.SelectedItem;var results=await a.Find(CT);hosts.Items.Clear();hosts.Items.AddRange(results.ToArray());if(results.Count>0)hosts.SelectedIndex=0;Log(results.Count+" SSH candidate(s). Connect to verify OpenWrt and model.");}
  async Task Connect(){
   Reset();var a=(Adapter)adapters.SelectedItem;IPAddress ip;
   if(!IPAddress.TryParse(hosts.Text,out ip)||!a.Contains(ip))throw new IOException("Enter a directly connected IPv4 address on the selected adapter.");
   route=new Route(a.Local,a.Index,ip);pin=await Transport.Fingerprint(route,CT);
   string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BlazePisoWiFi","hosts");Directory.CreateDirectory(dir);
   string known=Path.Combine(dir,ip.ToString()+".txt");
   if(File.Exists(known)&&File.ReadAllText(known)!=pin)throw new IOException("Pinned SSH identity changed. Verify the router before replacing the saved fingerprint.");
   if(!File.Exists(known)&&MessageBox.Show("Trust the SSH identity for "+ip+"?\n"+pin,Text,MessageBoxButtons.YesNo)!=DialogResult.Yes)throw new OperationCanceledException();
   var info=await Deploy.Probe(route,pin,password.Text,CT);capabilities=info;SetModes(info);int current=Array.IndexOf(Mapping.Keys,Deploy.Value(info,"current_slot_mode"));
   if(current>=0&&modes.Items.Contains(Mapping.Labels[current]))modes.SelectedItem=Mapping.Labels[current];
   Log(info);edition.SelectedItem=Deploy.Recommend(info);File.WriteAllText(known,pin);
   verifiedAddress=ip.ToString();Log("Connected to "+Deploy.Value(info,"model")+". Recommended "+edition.Text+".");
  }
  void NeedRouter(){if(route==null||verifiedAddress!=hosts.Text)throw new IOException("Connect and verify the router first.");}
  Task<string> Cmd(string cmd,byte[] data=null){NeedRouter();return Transport.Ssh(route,pin,password.Text,cmd,data,CT);}
  async Task Install(){NeedRouter();string mode=SelectedMode();
   string spec=Mapping.Choose(mode,capabilities);
   Log(await Deploy.Install(route,pin,password.Text,edition.Text,CT));
   Log(await Cmd("sh /usr/lib/blazepiso/configure-driver slot1 "+spec));
   await Verify();}
  async Task Repair(){NeedRouter();Log(await Deploy.Install(route,pin,password.Text,edition.Text,CT));await Verify();}
  async Task Verify(){Log(await Cmd(Deploy.Verification));}
  async Task Remove(){NeedRouter();if(MessageBox.Show("Remove the product guest network and services from "+verifiedAddress+"? The ledger and keys will be retained.",Text,MessageBoxButtons.YesNo)!=DialogResult.Yes)return;Log(await Cmd("sh /usr/lib/blazepiso/uninstall.sh"));}
  async Task Dashboard(){NeedRouter();if(tunnel!=null)tunnel.Cancel();tunnel=new CancellationTokenSource();string token=await Cmd("cat /etc/blazepiso/admin.key");
   if(!Regex.IsMatch(token,"^[0-9a-f]{64}$"))throw new IOException("Invalid dashboard token");
   var pick=new TcpListener(IPAddress.Loopback,0);pick.Start();int port=((IPEndPoint)pick.LocalEndpoint).Port;pick.Stop();
   var job=Transport.Ssh(route,pin,password.Text,"",null,tunnel.Token,"-N -L 127.0.0.1:"+port+":127.0.0.1:8488");string url="http://127.0.0.1:"+port+"/";
   for(int i=0;i<30;i++){if(job.IsCompleted){await job;throw new IOException("Tunnel closed");}try{using(var w=new WebClient())w.DownloadData(url);Process.Start(url+"#"+token);return;}catch(WebException){} await Task.Delay(150);}
   throw new IOException("Dashboard tunnel did not open");}
  async Task WebLogin(){
   NeedRouter();string address=await Cmd("uci -q get network.bpz.ipaddr");IPAddress guest;
   if(!IPAddress.TryParse(address,out guest))throw new IOException("Guest address unavailable");
   string pass=await Cmd("if test -s /etc/blazepiso/web/password; then cat /etc/blazepiso/web/password; fi");
   bool bootstrap=Regex.IsMatch(pass,"^[0-9a-f]{32}$");
   string fp=await Cmd("openssl x509 -in /etc/blazepiso/web/"+guest+"/server.crt -noout -fingerprint -sha256");
   string upstreamFingerprint=await Cmd("if test -s /etc/blazepiso/management-root; then cert=$(uci -q get uhttpd.main.cert || echo /etc/uhttpd.crt); openssl x509 -in \"$cert\" -noout -fingerprint -sha256 2>/dev/null || true; fi");
   using(var form=new Form{Text="Blaze web login",Size=new Size(575,String.IsNullOrEmpty(upstreamFingerprint)?365:475),StartPosition=FormStartPosition.CenterParent}){
    var box=new FlowLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(15),FlowDirection=FlowDirection.TopDown,WrapContents=false};form.Controls.Add(box);
    box.Controls.Add(new Label{AutoSize=true,Text="Guest network dashboard"});
    box.Controls.Add(new TextBox{ReadOnly=true,Width=500,Text="https://"+guest+"/admin/"});
    box.Controls.Add(new Label{AutoSize=true,Text=bootstrap?"Initial username: admin":"Fresh installations use admin and the SSH password entered during installation. Existing logins are managed in Accounts."});
    var field=new TextBox{ReadOnly=true,UseSystemPasswordChar=true,Text=pass,Width=380,Visible=bootstrap};box.Controls.Add(field);
    var show=new CheckBox{Text="Show initial password",Visible=bootstrap,AutoSize=true};show.CheckedChanged+=(s,e)=>field.UseSystemPasswordChar=!show.Checked;box.Controls.Add(show);
    box.Controls.Add(new Label{Width=510,Height=38,Text="Compare this certificate fingerprint on first sign-in from the guest network."});box.Controls.Add(new TextBox{ReadOnly=true,Width=500,Multiline=true,Height=52,Text=fp});
    if(!String.IsNullOrEmpty(upstreamFingerprint)){
     box.Controls.Add(new Label{AutoSize=true,Text="Management network dashboard and router certificate fingerprint"});
     box.Controls.Add(new TextBox{ReadOnly=true,Width=500,Text="https://"+verifiedAddress+"/pisowifiadmin/"});
     box.Controls.Add(new TextBox{ReadOnly=true,Width=500,Multiline=true,Height=52,Text=upstreamFingerprint});
    }
    form.ShowDialog(this);field.Clear();
   }
  }
  async Task Backup(){NeedRouter();using(var d=new SaveFileDialog{FileName="Blaze-settings.tgz"}){if(d.ShowDialog()!=DialogResult.OK)return;
   string value=await Cmd("sh /usr/lib/blazepiso/backup");File.WriteAllBytes(d.FileName,Convert.FromBase64String(value));Log("Saved private controller settings. Keep this file protected.");}}
  async Task Restore(){NeedRouter();using(var d=new OpenFileDialog{Filter="Blaze settings|*.tgz"}){if(d.ShowDialog()!=DialogResult.OK)return;
   if(new FileInfo(d.FileName).Length>1048576)throw new IOException("Settings archive is too large");
   var data=File.ReadAllBytes(d.FileName);Log(await Cmd("sh /usr/lib/blazepiso/restore",data));}}
  internal static async Task FlashBoard(string port,string expectedMac,CancellationToken ct,Action<string> log,Func<bool> confirm){
   if(!Regex.IsMatch(port,"^COM[0-9]+$"))throw new IOException("Select an ESP serial port.");
   if(!Environment.Is64BitOperatingSystem)throw new IOException("Flashing requires 64-bit Windows.");
   string tool=await GetFlashTool(ct);
   string detected=await Transport.Run(tool,"--chip esp8266 --port "+port+" flash-id",null,ct);log(detected);
   if(!Regex.IsMatch(detected,@"Detected flash size:\s*4\s*MB\b",RegexOptions.IgnoreCase))throw new IOException("This image requires a 4 MB ESP8266.");
   if(expectedMac!=null && !Regex.IsMatch(detected,@"MAC:\s*"+Regex.Escape(expectedMac)+@"\b",RegexOptions.IgnoreCase))throw new IOException("Connected board identity changed.");
   if(!confirm())throw new OperationCanceledException();
   string fw=Transport.FileAsset("BlazePisoWiFi-ESP8266-RemoteCS.bin");
   log(await Transport.Run(tool,"--chip esp8266 --port "+port+" write-flash --flash-mode dio --flash-size 4MB 0x0 "+Transport.Quote(fw),null,ct));
   log("Firmware verified. Starting the controller's open setup network...");
   string network=await StartControllerSetup(port,ct);
   log("Setup ready: join "+network+" (no password), then open http://192.168.4.1/. Choose a nearby Wi-Fi access point, save, and approve the controller in Coin slots.");
  }
  internal static Task<string> StartControllerSetup(string port,CancellationToken ct){
   if(!Regex.IsMatch(port,"^COM[0-9]+$"))throw new IOException("Select an ESP serial port.");
   return Task.Run(()=>{
    using(var serial=new SerialPort(port,115200){ReadTimeout=500,DtrEnable=false,RtsEnable=false}){
     serial.Open();string data="";var until=DateTime.UtcNow.AddSeconds(25);var next=DateTime.UtcNow.AddSeconds(2);
     while(DateTime.UtcNow<until){
      ct.ThrowIfCancellationRequested();
      if(DateTime.UtcNow>=next){serial.Write("\nSETUP\n");next=DateTime.UtcNow.AddSeconds(2);}
      data+=serial.ReadExisting();
      var match=Regex.Match(data,@"BlazePwifi setup AP: (BlazePwifi-Vendo-[0-9a-fA-F]+)");
      if(match.Success)return match.Groups[1].Value;
      if(data.Length>8192)data=data.Substring(data.Length-4096);
      Thread.Sleep(100);
     }
     throw new IOException("Firmware was written, but setup did not respond. Check USB power, then use Reopen setup (USB). Do not reflash just to retry setup.");
    }
   },ct);
  }
  internal static Task<string> GetFlashTool(CancellationToken ct){
   return Task.Run(()=>{
    string dir=Path.Combine(Transport.Temp,"esptool");
    if(!Directory.Exists(dir)){
     Directory.CreateDirectory(Transport.Temp);
     string archive=Path.Combine(Transport.Temp,"esptool.zip");
     Transport.ExportAsset("esptool.zip",archive,ct);
     string staging=dir+"-"+Guid.NewGuid().ToString("N");
     try {
      ZipFile.ExtractToDirectory(archive,staging);
      ct.ThrowIfCancellationRequested();
      Directory.Move(staging,dir);
     }finally{if(Directory.Exists(staging))Directory.Delete(staging,true);}
    }
    return Directory.GetFiles(dir,"esptool.exe",SearchOption.AllDirectories).Single();
   },ct);
  }
 }
 internal static class Program {
  [STAThread] static int Main(string[] args){
   try{
    if(args.Length>0)return Cli(args).GetAwaiter().GetResult();
    Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new Window());return 0;
   }catch(Exception e){Console.Error.WriteLine(e.Message);return 1;}
   finally{try{if(Directory.Exists(Transport.Temp))Directory.Delete(Transport.Temp,true);}catch(IOException){}}
  }
  static async Task<int> Cli(string[] args){
   if(args.Length==3 && args[0]=="--flash" && Regex.IsMatch(args[2],@"^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$")){
    await Window.FlashBoard(args[1],args[2],CancellationToken.None,Console.WriteLine,()=>true);return 0;
   }
   if(args.Length!=5||!Console.IsInputRedirected)throw new ArgumentException("Usage with redirected password: --probe|--verify|--discover|--install AdapterIPv4 RouterIPv4 SHA256:fingerprint UltraLight|Lite|Full");
   var a=Adapter.All().Single(x=>x.Local.ToString()==args[1]);var ip=IPAddress.Parse(args[2]);if(!a.Contains(ip))throw new IOException("Address outside adapter subnet");
   using(var r=new Route(a.Local,a.Index,ip)){
    if(args[0]=="--discover"){foreach(var host in await a.Find(CancellationToken.None))Console.WriteLine(host);return 0;}
    var pin=await Transport.Fingerprint(r,CancellationToken.None);if(pin!=args[3])throw new IOException("SSH fingerprint mismatch");
    string pass=Console.ReadLine();var info=await Deploy.Probe(r,pin,pass,CancellationToken.None);Console.WriteLine(info);string recommendation=Deploy.Recommend(info);
    if(args[0]=="--probe")return 0;
    if(args[0]=="--verify"){Console.WriteLine(await Transport.Ssh(r,pin,pass,Deploy.Verification,null,CancellationToken.None));return 0;}if(args[0]!="--install")throw new ArgumentException("Unknown command");
    Console.WriteLine(await Deploy.Install(r,pin,pass,args[4],CancellationToken.None));return 0;
   }
  }
 }
}
