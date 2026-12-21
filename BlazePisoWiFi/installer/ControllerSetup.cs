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
   panel.Controls.Add(new Label { Text = "NodeMCU ESP8266  ·  4 MB flash  ·  USB", AutoSize = true, Margin = new Padding(3,4,3,12) });
   var portRow = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true };
   panel.Controls.Add(portRow);portRow.Controls.Add(new Label { Text = "Serial port", AutoSize = true });portRow.Controls.Add(ports);
   var refresh = new Button { Text = "Refresh USB", AutoSize = true };portRow.Controls.Add(refresh);refresh.Click += (s,e) => RefreshPorts();
   panel.Controls.Add(controls);
   Add("Flash firmware", Flash); Add("Save firmware (.bin)", ct => Export(Firmware,ct));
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
   Append("Firmware written and verified by esptool.");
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
