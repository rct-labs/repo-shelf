using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Windows.Threading;
using RepoShelf.Core;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        // A watchdog makes a UI-context shutdown deadlock a failing process,
        // instead of hanging the test runner indefinitely.
        using var watchdog = new Timer(_ =>
        {
            Console.Error.WriteLine("FAIL: shutdown blocked the WPF dispatcher for 15 seconds.");
            Environment.Exit(1);
        }, null, 15000, Timeout.Infinite);
        if (args.Contains("--desktop")) return CheckTrayQuit();
        var dir = Path.Combine(Path.GetTempPath(), "repo-shelf-exit-" + Guid.NewGuid());
        var dispatcher = Dispatcher.CurrentDispatcher;
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(dispatcher));
        var result = 1;
        dispatcher.BeginInvoke(new Action(async () =>
        {
            try
            {
                using var listener = new TcpListener(IPAddress.Loopback, 0);
                listener.Start();
                var port = ((IPEndPoint)listener.LocalEndpoint).Port;
                listener.Stop();
                var host = ServiceHost.Create(new Dictionary<string, string?>
                {
                    ["REPO_SHELF_DATA_DIR"] = dir,
                    ["REPO_SHELF_PORT"] = port.ToString()
                });
                await host.StartAsync();
                Console.WriteLine("Started on WPF dispatcher; disposing service and background jobs.");
                if (args.Contains("--async")) await host.DisposeAsync();
                else host.Dispose();
                using var client = new TcpClient();
                try
                {
                    await client.ConnectAsync(IPAddress.Loopback, port);
                    throw new Exception("Service port remains open after shutdown.");
                }
                catch (SocketException) { }
                Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
                Directory.Delete(dir, recursive: true);
                Console.WriteLine("PASS: shutdown completed, port released, database files released.");
                result = 0;
            }
            catch (Exception ex) { Console.Error.WriteLine(ex); }
            finally { dispatcher.BeginInvokeShutdown(DispatcherPriority.Normal); }
        }));
        Dispatcher.Run();
        return result;
    }

    private static int CheckTrayQuit()
    {
        var dir = Path.Combine(Path.GetTempPath(), "repo-shelf-tray-exit-" + Guid.NewGuid());
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        Environment.SetEnvironmentVariable("REPO_SHELF_DATA_DIR", dir);
        Environment.SetEnvironmentVariable("REPO_SHELF_PORT", port.ToString());
        using (var seed = ServiceHost.Create())
            seed.Store.SetSetting("desktop.autostart_initialized", "1");
        var app = new RepoShelf.App();
        var clicked = false;
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(500) };
        timer.Tick += (_, _) =>
        {
            const System.Reflection.BindingFlags fields = System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic;
            var tray = typeof(RepoShelf.App).GetField("_tray", fields)!.GetValue(app);
            if (tray is null) return;
            timer.Stop();
            var icon = tray.GetType().GetField("_icon", fields)!.GetValue(tray)!;
            var menu = icon.GetType().GetProperty("ContextMenuStrip")!.GetValue(icon)!;
            var items = (System.Collections.IEnumerable)menu.GetType().GetProperty("Items")!.GetValue(menu)!;
            foreach (var item in items)
            {
                if ((string?)item.GetType().GetProperty("Text")!.GetValue(item) != "Quit") continue;
                clicked = true;
                Console.WriteLine("Invoking the actual tray Quit menu item.");
                item.GetType().GetMethod("PerformClick", Type.EmptyTypes)!.Invoke(item, null);
                break;
            }
        };
        timer.Start();
        app.Run();
        if (!clicked) throw new Exception("Desktop app exited without exercising tray Quit (another instance may be running).");
        using var probe = new TcpClient();
        try
        {
            probe.Connect(IPAddress.Loopback, port);
            throw new Exception("Tray Quit left the service port open.");
        }
        catch (SocketException) { }
        Microsoft.Data.Sqlite.SqliteConnection.ClearAllPools();
        Directory.Delete(dir, recursive: true);
        Console.WriteLine("PASS: actual tray Quit completed and released the service and database.");
        return 0;
    }
}
