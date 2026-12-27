using System;
using System.Drawing;
using System.IO;
using System.IO.Ports;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Blaze {
 internal sealed class ControllerSetup : Form {
  const string Source = "BlazePisoWiFi-ESP8266-RemoteCS.zip";
  const string Firmware = "BlazePisoWiFi-ESP8266-RemoteCS.bin";
  readonly ComboBox ports = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 130 };
  readonly FlowLayoutPanel controls = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true };
  readonly TextBox log = new TextBox { Multiline = true, ReadOnly = true, Dock = DockStyle.Fill, ScrollBars = ScrollBars.Vertical };
  readonly Button cancel = new Button { Text = "Cancel operation", AutoSize = true, Enabled = false };
  CancellationTokenSource active;

  public ControllerSetup() {
   Text = "ESP8266 setup"; Font = new Font("Segoe UI",10); StartPosition = FormStartPosition.CenterParent;
   ClientSize = new Size(640,395); MinimumSize = new Size(570,380);
   var panel = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(16), ColumnCount = 1, RowCount = 6 };
   Controls.Add(panel);
   panel.Controls.Add(new Label { Text = "Wireless coin-slot controller", AutoSize = true, Font = new Font(Font,FontStyle.Bold) });
   panel.Controls.Add(new Label { Text = "NodeMCU ESP8266  Ã‚Â·  4 MB flash  Ã‚Â·  USB", AutoSize = true, Margin = new Padding(3,4,3,12) });
   var portRow = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true };
   panel.Controls.Add(portRow);portRow.Controls.Add(new Label { Text = "Serial port", AutoSize = true });portRow.Controls.Add(ports);
   var refresh = new Button { Text = "Refresh USB", AutoSize = true };portRow.Controls.Add(refresh);refresh.Click += (s,e) => RefreshPorts();
   panel.Controls.Add(controls);
   Add("Flash firmware", Flash); Add("Read setup login (USB)", SetupLogin); Add("Open controller setup", ct => {System.Diagnostics.Process.Start("http://192.168.4.1/");return Task.FromResult(0);}); Add("Save firmware (.bin)", ct => Export(Firmware,ct));
   Add("Export Arduino source (.zip)", ct => Export(Source,ct));
   panel.Controls.Add(log);panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
   panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
   panel.RowStyles.Add(new RowStyle(SizeType.Percent,100));panel.RowStyles.Add(new RowStyle(SizeType.AutoSize));
   panel.Controls.Add(cancel);cancel.Click += (s,e) => { if(active!=null)active.Cancel(); };
   FormClosing += (s,e) => { if(active!=null){e.Cancel=true;active.Cancel();} };
   RefreshPorts();
  }
  void RefreshPorts() {
   string previous=ports.Text;ports.Items.Clear();ports.Items.AddRange(SerialPort.GetPortNames());
   if(ports.Items.Contains(previous))ports.SelectedItem=previous;else if(ports.Items.Count>0)ports.SelectedIndex=0;
   log.Text=ports.Items.Count==0?"No serial port detected. Firmware and Arduino source are available below.":"Select the controller port to flash its firmware.";
  }
  void Add(string title,Func<CancellationToken,Task> operation) {
   var button=new Button { Text=title,AutoSize=true };controls.Controls.Add(button);
   button.Click+=async (s,e)=>{
    if(active!=null)return;
    using(active=new CancellationTokenSource()){
     controls.Enabled=false;ports.Parent.Enabled=false;cancel.Enabled=true;
     try{await operation(active.Token);}
     catch(OperationCanceledException){Append("Operation cancelled.");}
     catch(Exception ex){Append(ex.Message);}
     finally{controls.Enabled=true;ports.Parent.Enabled=true;cancel.Enabled=false;active=null;}
    }
   };
  }
  void Append(string message){log.AppendText(Environment.NewLine+message);}
  async Task Flash(CancellationToken ct){
   string port=ports.Text;
   await Window.FlashBoard(port,null,ct,Append,()=>MessageBox.Show(this,"Replace the detected 4 MB ESP8266 firmware on "+port+"?","Confirm firmware replacement",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes);
   Append("Firmware written and verified by esptool. Next choose Read setup login (USB), join the displayed Wi-Fi, then open controller setup.");
  }
  async Task SetupLogin(CancellationToken ct){
   string port=ports.Text;
   string[] login=await Task.Run(()=>{
    using(var serial=new SerialPort(port,115200){ReadTimeout=500,DtrEnable=false,RtsEnable=false}){
     serial.Open();serial.DiscardInBuffer();serial.WriteLine("SETUP");
     string data="";var until=DateTime.UtcNow.AddSeconds(8);
     while(DateTime.UtcNow<until){ct.ThrowIfCancellationRequested();try{data+=serial.ReadExisting();}catch(TimeoutException){}
      var ap=System.Text.RegularExpressions.Regex.Match(data,@"BlazePwifi setup AP: ([^\r\n]+)");
      var pass=System.Text.RegularExpressions.Regex.Match(data,@"Setup password: ([^\r\n]+)");
      if(ap.Success&&pass.Success)return new[]{ap.Groups[1].Value.Trim(),pass.Groups[1].Value.Trim()};
      Thread.Sleep(100);
     }throw new IOException("No setup response. Wait for the controller to boot and try again.");
    }
   },ct);
   using(var dialog=new Form{Text="Connect to sub-vendo setup",Size=new Size(560,290),StartPosition=FormStartPosition.CenterParent}){
    var flow=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,Padding=new Padding(15)};
    dialog.Controls.Add(flow);
    flow.Controls.Add(new Label{Text="Join Wi-Fi network "+login[0],AutoSize=true});
    flow.Controls.Add(new Label{Text="Setup password (also the web password for admin)",AutoSize=true});
    var secret=new TextBox{Text=login[1],UseSystemPasswordChar=true,Width=470};flow.Controls.Add(secret);
    var reveal=new CheckBox{Text="Show password",AutoSize=true};reveal.CheckedChanged+=(s,e)=>secret.UseSystemPasswordChar=!reveal.Checked;flow.Controls.Add(reveal);
    flow.Controls.Add(new Label{Text="Open 192.168.4.1 and use Connect and bind sub-vendo.\nEnter the router Wi-Fi, server address, slot ID and pairing key.",AutoSize=true});
    dialog.ShowDialog(this);
   }
  }
  async Task Export(string resource,CancellationToken ct){
   using(var dialog=new SaveFileDialog{FileName=resource,Filter=resource==Source?"Arduino source and dependencies (*.zip)|*.zip":"ESP8266 firmware (*.bin)|*.bin"}){
    if(dialog.ShowDialog(this)!=DialogResult.OK)return;
    string destination=dialog.FileName;
    await Task.Run(()=>Transport.ExportAsset(resource,destination,ct),ct);
    Append("Saved "+destination);
   }
  }
 }
}
