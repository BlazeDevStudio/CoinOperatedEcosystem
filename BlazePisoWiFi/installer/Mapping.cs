using System;
using System.Drawing;
using System.Linq;
using System.Text.RegularExpressions;
using System.Windows.Forms;
namespace Blaze {
 internal static class Mapping {
  public static string[] Devices(string info,string mode){
   string prefix="slot_device="+mode+" ";
   return (info??"").Split('\n').Where(l=>l.StartsWith(prefix,StringComparison.Ordinal)).Select(l=>l.Substring(prefix.Length).Trim()).Where(d=>d.Length>0).Distinct().ToArray();
  }
  public static readonly string[] Keys={"esp","serial","usb","gpio"};
  public static readonly string[] Labels={"Wireless ESP8266","Onboard UART","USB serial","GPIO"};
  public static string Choose(string mode,string info){
   if(mode=="esp")return mode;
   var gpio=mode=="gpio";
   var devices=Devices(info,mode);
   if(devices.Length==0)throw new InvalidOperationException("No compatible "+mode+" device detected.");
   using(var form=new Form{Text="Coin-slot mapping",Size=new Size(435,gpio?450:260),StartPosition=FormStartPosition.CenterParent}){
    var flow=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(12)};form.Controls.Add(flow);
    var dev=new ComboBox{Width=330,DropDownStyle=ComboBoxStyle.DropDownList};dev.Items.AddRange(devices);dev.SelectedIndex=0;flow.Controls.Add(new Label{Text="Router device",AutoSize=true});flow.Controls.Add(dev);
    var values=new TextBox{Width=335,Text=gpio?"":"9600"};var hint=new Label{Width=370,Height=gpio?80:50,Text=gpio?"Enter input line, rising/falling edge, inhibit line, enable level, debounce ms and pulse-group ms, separated by spaces. Use the verified board mapping.":"Baud rate for the Blaze POLL / COIN / ACK serial protocol."};flow.Controls.Add(hint);flow.Controls.Add(values);
    var agree=new CheckBox{Width=375,Height=64,Text=gpio?"I verified line ownership, isolation, polarity and the hardware inhibit state when the line is released.":"I verified that this UART is dedicated to the coin controller."};flow.Controls.Add(agree);
    var ok=new Button{Text="Use mapping",AutoSize=true,DialogResult=DialogResult.OK};flow.Controls.Add(ok);form.AcceptButton=ok;
    if(form.ShowDialog()!=DialogResult.OK||!agree.Checked)throw new OperationCanceledException();
    string val=values.Text.Trim();
    if(!Regex.IsMatch(val,gpio?@"^\d{1,3} (rising|falling) \d{1,3} [01] [1-9]\d{0,2} [1-9]\d{0,3}$":@"^(9600|19200|38400|57600|115200)$"))throw new ArgumentException("Invalid hardware mapping.");
    return mode+" "+(gpio?System.IO.Path.GetFileName(dev.Text):dev.Text)+" "+val;
   }
  }
 }
}
