using System;
using System.Diagnostics;
using System.ServiceProcess;
using System.IO;

public class TechDineService : ServiceBase
{
    private Process _process;

    public TechDineService()
    {
        this.ServiceName = "TechDineLocalServer";
    }

    protected override void OnStart(string[] args)
    {
        try
        {
            string exePath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "TechDineServer.exe");
            _process = new Process();
            _process.StartInfo.FileName = exePath;
            _process.StartInfo.WorkingDirectory = AppDomain.CurrentDomain.BaseDirectory;
            _process.StartInfo.WindowStyle = ProcessWindowStyle.Hidden;
            _process.StartInfo.CreateNoWindow = true;
            _process.StartInfo.UseShellExecute = false;
            _process.Start();
        }
        catch (Exception ex)
        {
            EventLog.WriteEntry("TechDineLocalServer", "Error starting TechDineServer.exe: " + ex.Message, EventLogEntryType.Error);
        }
    }

    protected override void OnStop()
    {
        try
        {
            if (_process != null && !_process.HasExited)
            {
                _process.Kill();
            }
            
            // Just in case it spawned children or got detached
            foreach (var process in Process.GetProcessesByName("TechDineServer"))
            {
                process.Kill();
            }
        }
        catch (Exception ex)
        {
            EventLog.WriteEntry("TechDineLocalServer", "Error stopping TechDineServer.exe: " + ex.Message, EventLogEntryType.Error);
        }
    }

    public static void Main()
    {
        ServiceBase.Run(new TechDineService());
    }
}
