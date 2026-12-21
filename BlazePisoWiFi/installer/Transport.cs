using System;
using System.IO;
using System.IO.Pipes;
using System.Net;
using System.Net.Sockets;
using System.Diagnostics;
using System.Reflection;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Text.RegularExpressions;

namespace Blaze {
 internal sealed class Route : IDisposable {
  readonly TcpListener listener;
  readonly IPAddress bind, remote;
  readonly int index;
  public int Port {get {return ((IPEndPoint)listener.LocalEndpoint).Port;}}
  public Route(IPAddress local, int interfaceIndex, IPAddress target) {
   bind=local; index=interfaceIndex; remote=target;
   listener=new TcpListener(IPAddress.Loopback,0); listener.Start();
   Task.Run((Func<Task>)Accept);
  }
  public static TcpClient Socket(IPAddress local,int index) {
   var c=new TcpClient(new IPEndPoint(local,0));
   c.Client.SetSocketOption(SocketOptionLevel.IP,(SocketOptionName)31,IPAddress.HostToNetworkOrder(index));
   return c;
  }
  async Task Accept() {
   while(true) {TcpClient client;
    try{client=await listener.AcceptTcpClientAsync();}catch{return;}
    var active=Relay(client);active.ContinueWith(t=>{var ignored=t.Exception;},TaskContinuationOptions.OnlyOnFaulted);
   }
  }
  async Task Relay(TcpClient inbound){
   using(inbound)using(var outbound=Socket(bind,index)){
    await outbound.ConnectAsync(remote,22);
    var a=inbound.GetStream();var b=outbound.GetStream();
    await Task.WhenAny(a.CopyToAsync(b),b.CopyToAsync(a));
   }
  }
  public void Dispose(){listener.Stop();}
 }
 internal static class Transport {
  public static readonly string Temp=Path.Combine(Path.GetTempPath(),"BlazePisoWiFi-"+Guid.NewGuid().ToString("N"));
  public static byte[] Asset(string name) {
   using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))using(var m=new MemoryStream()){
    if(s==null)throw new IOException("Embedded asset missing "+name);
    s.CopyTo(m);return m.ToArray();
   }
  }
  public static void ExportAsset(string name,string destination,CancellationToken ct){
   string temp=destination+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{
    using(var src=Assembly.GetExecutingAssembly().GetManifestResourceStream(name)){
     if(src==null)throw new IOException("Embedded asset missing "+name);
     using(var output=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
      byte[] buffer=new byte[81920];int count;
      while((count=src.Read(buffer,0,buffer.Length))>0){ct.ThrowIfCancellationRequested();output.Write(buffer,0,count);}
     }
    }
    ct.ThrowIfCancellationRequested();
    if(File.Exists(destination))File.Replace(temp,destination,null);else File.Move(temp,destination);
   }finally{if(File.Exists(temp))File.Delete(temp);}
  }
  public static string FileAsset(string name){
   Directory.CreateDirectory(Temp);string path=Path.Combine(Temp,name);
   if(!File.Exists(path))File.WriteAllBytes(path,Asset(name));return path;
  }
  public static string Quote(string s){if(s.Contains("\""))throw new ArgumentException("Invalid process argument");return "\""+s+"\"";}
  public static string CommandArg(string value){return "\""+value.Replace("\"","\\\"")+"\"";}
  public static async Task<string> Run(string exe,string args,byte[] input,CancellationToken cancel,bool allowFailure=false){
   var info=new ProcessStartInfo(exe,args){UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true};
   using(var p=Process.Start(info))using(cancel.Register(()=>{try{p.Kill();}catch(InvalidOperationException){}})){
    var stdout=p.StandardOutput.ReadToEndAsync();var stderr=p.StandardError.ReadToEndAsync();
    if(input!=null)await p.StandardInput.BaseStream.WriteAsync(input,0,input.Length,cancel);
    p.StandardInput.Close();await Task.Run(()=>p.WaitForExit());cancel.ThrowIfCancellationRequested();
    string output=(await stdout)+"\n"+(await stderr);
    if(p.ExitCode!=0&&!allowFailure)throw new IOException(output.Trim());
    return output.Trim();
   }
  }
  public static async Task<string> Fingerprint(Route route,CancellationToken ct){
   string output=await Run(FileAsset("plink.exe"),"-v -ssh -batch -noagent -P "+route.Port+
    " -l root -hostkey SHA256:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA 127.0.0.1 exit",null,ct,true);
   Match key=Regex.Match(output,@"SHA256:(?!AAAA)[A-Za-z0-9+/]{43}=?");
   if(!key.Success)throw new IOException("Unable to read SSH host key. "+output);return key.Value;
  }
  public static async Task<string> Ssh(Route route,string key,string password,string command,byte[] input,CancellationToken ct,string options=""){
   string name="Blaze-"+Guid.NewGuid().ToString("N");
   var acl=new PipeSecurity();
   acl.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User,PipeAccessRights.FullControl,AccessControlType.Allow));
   using(var pipe=new NamedPipeServerStream(name,PipeDirection.Out,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous,1024,1024,acl)){
    var write=Task.Run(async ()=>{await Task.Factory.FromAsync(pipe.BeginWaitForConnection,pipe.EndWaitForConnection,null);
      var bytes=Encoding.UTF8.GetBytes(password+"\n");
      try{await pipe.WriteAsync(bytes,0,bytes.Length);await pipe.FlushAsync();}finally{Array.Clear(bytes,0,bytes.Length);}
      pipe.Dispose();
    });
    string args="-ssh -batch -noagent -T -P "+route.Port+" -l root -hostkey "+key+" -pwfile "+Quote(@"\\.\pipe\"+name)+" "+options+" 127.0.0.1 "+(command.Length==0?"":CommandArg(command));
    var run=Run(FileAsset("plink.exe"),args,input,ct);
    if(await Task.WhenAny(run,write)==write)await write;
    return await run;
   }
  }
 }
}

