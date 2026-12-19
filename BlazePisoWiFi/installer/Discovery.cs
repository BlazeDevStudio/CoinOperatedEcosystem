using System;
using System.Linq;
using System.Collections.Generic;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using System.Text;
namespace Blaze {
 internal class Adapter {
  public string Name;public IPAddress Local,Mask;public int Index;
  public override string ToString(){return Name+"   "+Local;}
  public static IEnumerable<Adapter> All(){
   foreach(var nic in NetworkInterface.GetAllNetworkInterfaces()){
    if(nic.OperationalStatus!=OperationalStatus.Up||nic.NetworkInterfaceType==NetworkInterfaceType.Loopback)continue;
    var props=nic.GetIPProperties();
    foreach(var ip in props.UnicastAddresses.Where(x=>x.Address.AddressFamily==AddressFamily.InterNetwork))
     yield return new Adapter{Name=nic.Name+" · "+nic.Description,Index=props.GetIPv4Properties().Index,Local=ip.Address,Mask=ip.IPv4Mask};
   }
  }
  public bool Contains(IPAddress ip){
   if(ip.AddressFamily!=AddressFamily.InterNetwork)return false;
   var a=Local.GetAddressBytes();var b=ip.GetAddressBytes();var m=Mask.GetAddressBytes();
   return Enumerable.Range(0,4).All(i=>(a[i]&m[i])==(b[i]&m[i]));
  }
  public async Task<List<string>> Find(CancellationToken ct){
   byte[] prefix=Local.GetAddressBytes();bool privateNet=prefix[0]==10||(prefix[0]==172&&prefix[1]>=16&&prefix[1]<32)||(prefix[0]==192&&prefix[1]==168)||(prefix[0]==169&&prefix[1]==254);
   if(!privateNet)throw new InvalidOperationException("Select a private test adapter or enter the directly connected router address.");
   var candidates=Enumerable.Range(1,254).Select(i=>new IPAddress(new byte[]{prefix[0],prefix[1],prefix[2],(byte)i})).Where(ip=>Contains(ip)&&!ip.Equals(Local));
   var found=new List<string>();var limit=new SemaphoreSlim(16);
   await Task.WhenAll(candidates.Select(async ip=>{
    await limit.WaitAsync(ct);
    try{using(var tcp=Route.Socket(Local,Index)){
     var open=tcp.ConnectAsync(ip,22);if(await Task.WhenAny(open,Task.Delay(400,ct))!=open)return;await open;
     var buf=new byte[96];var read=tcp.GetStream().ReadAsync(buf,0,buf.Length,ct);
     if(await Task.WhenAny(read,Task.Delay(600,ct))==read && Encoding.ASCII.GetString(buf,0,await read).StartsWith("SSH-")){
      lock(found)found.Add(ip.ToString());
     }
    }}catch(SocketException){}catch(System.IO.IOException){}finally{limit.Release();}
   }));return found;
  }
 }
}
