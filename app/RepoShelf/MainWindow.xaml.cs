using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Application = System.Windows.Application;
using Color = System.Windows.Media.Color;
using ColorConverter = System.Windows.Media.ColorConverter;

namespace RepoShelf;

public partial class MainWindow : Window
{
    private const string ThemeSettingKey = "ui.theme";
    private const string WindowSettingKey = "ui.window";

    private const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
    private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
    private const int DWMWA_CLOAK = 13;
    private const int DWMWCP_ROUND = 2;

    private const double NormalMinWidth = 640d;
    private const double NormalMinHeight = 480d;
    private const double BarHeight = 88d;
    private const double BarMaxWidth = 720d;

    private const string MaximizeIconData = "M 0.5,0.5 H 9.5 V 9.5 H 0.5 Z";
    private const string RestoreIconData = "M 2.5,2.5 V 0.5 H 9.5 V 7.5 H 7.5 M 0.5,2.5 H 7.5 V 9.5 H 0.5 Z";

    private static readonly Geometry MaximizeIconGeometry = Geometry.Parse(MaximizeIconData);
    private static readonly Geometry RestoreIconGeometry = Geometry.Parse(RestoreIconData);

    private readonly Func<string, string?> _getSetting;
    private readonly Action<string, string?> _setSetting;
    private readonly DispatcherTimer _saveBoundsTimer;
    private readonly DispatcherTimer _uncloakTimer;

    private bool _isLight;
    private bool _windowStateReady;
    private bool _hasShownOnce;
    private bool _uncloaked;
    private bool _wasMaximized;
    private bool _inBarMode;
    private bool _barRestoreMaximized;
    private bool _suppressBoundsSave;
    private Rect _lastNormalBounds = Rect.Empty;
    private Rect _barRestoreBounds = Rect.Empty;

    /// <summary>When false, closing the window hides it to the tray instead.</summary>
    public bool AllowClose { get; set; }

    private sealed record WindowStateDto(double left, double top, double width, double height, bool maximized);

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

    public MainWindow(Func<string, string?>? getSetting = null, Action<string, string?>? setSetting = null)
    {
        _getSetting = getSetting ?? (_ => null);
        _setSetting = setSetting ?? ((_, _) => { });

        _saveBoundsTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(300) };
        _saveBoundsTimer.Tick += (_, _) =>
        {
            _saveBoundsTimer.Stop();
            SaveWindowState();
        };

        _uncloakTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(1200) };
        _uncloakTimer.Tick += (_, _) => UncloakAndActivate();

        InitializeComponent();

        // Apply matching shell theme before any render to prevent startup flash.
        _isLight = string.Equals(_getSetting(ThemeSettingKey), "light", StringComparison.OrdinalIgnoreCase);
        ApplyShellTheme(_isLight);

        RestoreWindowState();
        UpdateMaximizeChrome();
        _wasMaximized = WindowState == WindowState.Maximized;
        _windowStateReady = true;

        LocationChanged += (_, _) => OnBoundsChanged();
        SizeChanged += (_, _) => OnBoundsChanged();
        StateChanged += (_, _) => OnWindowStateChanged();
        PreviewKeyDown += MainWindow_PreviewKeyDown;

        try
        {
            var ico = Application.GetResourceStream(new Uri("pack://application:,,,/app.ico"))!.Stream;
            Icon = System.Windows.Media.Imaging.BitmapFrame.Create(ico);
            TitleIcon.Source = Icon;
        }
        catch { /* icon is cosmetic */ }
    }

    /// <summary>
    /// Shows the window cloaked on first launch so WebView2 initializes behind DWM
    /// without a startup black flash, or uncloaks and activates on subsequent calls.
    /// </summary>
    public void PresentWindow()
    {
        if (!_hasShownOnce)
        {
            _hasShownOnce = true;
            var hwnd = new WindowInteropHelper(this).EnsureHandle();
            TrySetDwmAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND);
            TrySetDwmAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, _isLight ? 0 : 1);
            TrySetDwmAttribute(hwnd, DWMWA_CLOAK, 1);

            _uncloakTimer.Start();
            Show();
            return;
        }

        var wasVisible = IsVisible;
        if (!IsVisible)
        {
            Show();
        }
        if (WindowState == WindowState.Minimized)
        {
            WindowState = _wasMaximized ? WindowState.Maximized : WindowState.Normal;
        }
        UncloakAndActivate();
        if (_inBarMode)
        {
            ExitBarMode(notifyWeb: true, focusOmni: true);
        }
        else if (!wasVisible)
        {
            PostToWeb(new { type = "focus-omni" });
        }
    }

    public async Task LoadAsync(string url)
    {
        try
        {
            // WebView2 user data must be writable: keep it in the local app-data dir.
            var userData = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "repo-shelf", "webview2");
            Directory.CreateDirectory(userData);
            var env = await CoreWebView2Environment.CreateAsync(null, userData);
            await WebView.EnsureCoreWebView2Async(env);
            WebView.DefaultBackgroundColor = GetWebViewBackgroundColor(_isLight);
            WebView.CoreWebView2.WebMessageReceived += OnWebMessage;
            WebView.NavigationCompleted += (_, _) => LoadingText.Visibility = Visibility.Collapsed;
            WebView.CoreWebView2.Navigate(url);
        }
        catch
        {
            UncloakAndActivate();
            throw;
        }
    }

    private void OnWebMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeEl) || typeEl.ValueKind != JsonValueKind.String)
            {
                return;
            }
            var type = typeEl.GetString();

            if (type == "ready")
            {
                string? readyTheme = null;
                if (root.TryGetProperty("theme", out var themeEl) && themeEl.ValueKind == JsonValueKind.String)
                {
                    readyTheme = themeEl.GetString();
                }
                else if (root.TryGetProperty("mode", out var modeEl) && modeEl.ValueKind == JsonValueKind.String)
                {
                    readyTheme = modeEl.GetString();
                }
                if (readyTheme is "light" or "dark")
                {
                    var light = readyTheme == "light";
                    if (light != _isLight)
                    {
                        ApplyShellTheme(light);
                        _setSetting(ThemeSettingKey, light ? "light" : "dark");
                    }
                }
                LoadingText.Visibility = Visibility.Collapsed;
                if (!_uncloaked)
                {
                    UncloakAndActivate();
                }
            }
            else if (type == "theme")
            {
                if (root.TryGetProperty("mode", out var modeEl) && modeEl.ValueKind == JsonValueKind.String)
                {
                    var light = modeEl.GetString() == "light";
                    ApplyShellTheme(light);
                    _setSetting(ThemeSettingKey, light ? "light" : "dark");
                }
            }
            else if (type == "hide")
            {
                Hide();
            }
            else if (type == "bar")
            {
                if (root.TryGetProperty("active", out var activeEl) &&
                    (activeEl.ValueKind == JsonValueKind.True || activeEl.ValueKind == JsonValueKind.False))
                {
                    if (activeEl.GetBoolean())
                    {
                        EnterBarMode(notifyWeb: false);
                    }
                    else
                    {
                        ExitBarMode(notifyWeb: false);
                    }
                }
            }
            // "resize" is intentionally ignored: window geometry is user-managed and persisted.
        }
        catch { /* malformed host message: ignore */ }
    }

    private void UncloakAndActivate()
    {
        if (!_uncloaked)
        {
            _uncloaked = true;
            _uncloakTimer.Stop();
            var hwnd = new WindowInteropHelper(this).Handle;
            TrySetDwmAttribute(hwnd, DWMWA_CLOAK, 0);
        }
        Activate();
    }

    private void ApplyShellTheme(bool light)
    {
        _isLight = light;
        var bg = (Color)ColorConverter.ConvertFromString(light ? "#f7f8fa" : "#0e1015")!;
        var fg = (Color)ColorConverter.ConvertFromString(light ? "#4b5563" : "#9ca3af")!;
        var border = (Color)ColorConverter.ConvertFromString(light ? "#e5e7eb" : "#252a36")!;
        var hover = (Color)ColorConverter.ConvertFromString(light ? "#12000000" : "#14ffffff")!;

        var bgBrush = new SolidColorBrush(bg);
        var fgBrush = new SolidColorBrush(fg);
        var borderBrush = new SolidColorBrush(border);
        var hoverBrush = new SolidColorBrush(hover);

        Background = bgBrush;
        OuterBorder.Background = bgBrush;
        OuterBorder.BorderBrush = borderBrush;
        TitleBar.Background = bgBrush;
        TitleText.Foreground = fgBrush;
        LoadingText.Foreground = fgBrush;

        Resources["TitleFgBrush"] = fgBrush;
        Resources["TitleHoverBrush"] = hoverBrush;

        if (WebView.CoreWebView2 is not null)
        {
            WebView.DefaultBackgroundColor = GetWebViewBackgroundColor(light);
        }

        var hwnd = new WindowInteropHelper(this).Handle;
        TrySetDwmAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, light ? 0 : 1);
    }

    private static System.Drawing.Color GetWebViewBackgroundColor(bool light)
        => light
            ? System.Drawing.Color.FromArgb(0xf7, 0xf8, 0xfa)
            : System.Drawing.Color.FromArgb(0x0e, 0x10, 0x15);

    private void RestoreWindowState()
    {
        var raw = _getSetting(WindowSettingKey);
        if (string.IsNullOrWhiteSpace(raw))
        {
            return;
        }
        try
        {
            var dto = JsonSerializer.Deserialize<WindowStateDto>(raw);
            if (dto is null
                || !double.IsFinite(dto.left)
                || !double.IsFinite(dto.top)
                || !double.IsFinite(dto.width)
                || !double.IsFinite(dto.height))
            {
                return;
            }

            var vLeft = SystemParameters.VirtualScreenLeft;
            var vTop = SystemParameters.VirtualScreenTop;
            var vWidth = SystemParameters.VirtualScreenWidth;
            var vHeight = SystemParameters.VirtualScreenHeight;
            if (vWidth <= 0 || vHeight <= 0)
            {
                return;
            }

            var width = Math.Max(640d, dto.width);
            var height = Math.Max(480d, dto.height);
            if (vWidth >= 640d) width = Math.Min(width, vWidth);
            if (vHeight >= 480d) height = Math.Min(height, vHeight);

            var vRight = vLeft + vWidth;
            var vBottom = vTop + vHeight;
            var left = Math.Clamp(dto.left, vLeft, Math.Max(vLeft, vRight - width));
            var top = Math.Clamp(dto.top, vTop, Math.Max(vTop, vBottom - height));

            WindowStartupLocation = WindowStartupLocation.Manual;
            Left = left;
            Top = top;
            Width = width;
            Height = height;
            _lastNormalBounds = new Rect(left, top, width, height);

            if (dto.maximized)
            {
                WindowState = WindowState.Maximized;
            }
        }
        catch { /* malformed stored bounds: keep first-run defaults */ }
    }

    private static bool IsValidBounds(Rect r)
        => r != Rect.Empty
           && double.IsFinite(r.Left)
           && double.IsFinite(r.Top)
           && double.IsFinite(r.Width)
           && double.IsFinite(r.Height)
           && r.Width >= NormalMinWidth
           && r.Height >= NormalMinHeight;

    private void PostToWeb(object payload)
    {
        try
        {
            WebView.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(payload));
        }
        catch { /* WebView2 not ready or disposed */ }
    }

    private void EnterBarMode(bool notifyWeb = false)
    {
        if (_inBarMode)
        {
            return;
        }

        _barRestoreMaximized = WindowState == WindowState.Maximized;
        Rect currentBounds;
        if (WindowState == WindowState.Normal)
        {
            currentBounds = new Rect(Left, Top, Width, Height);
        }
        else
        {
            currentBounds = IsValidBounds(RestoreBounds) ? RestoreBounds : _lastNormalBounds;
        }
        if (!IsValidBounds(currentBounds))
        {
            currentBounds = new Rect(Left, Top, 1080d, 700d);
        }
        _barRestoreBounds = currentBounds;

        _inBarMode = true;
        _suppressBoundsSave = true;
        try
        {
            if (WindowState == WindowState.Maximized)
            {
                WindowState = WindowState.Normal;
            }
            MinHeight = BarHeight;
            MaxHeight = BarHeight;

            var barW = Math.Clamp(Math.Min(_barRestoreBounds.Width, BarMaxWidth), NormalMinWidth, BarMaxWidth);
            var vLeft = SystemParameters.VirtualScreenLeft;
            var vTop = SystemParameters.VirtualScreenTop;
            var vWidth = SystemParameters.VirtualScreenWidth;
            var vHeight = SystemParameters.VirtualScreenHeight;

            double targetLeft;
            double targetTop;
            if (_barRestoreMaximized)
            {
                var wa = SystemParameters.WorkArea;
                targetLeft = wa.Left + Math.Max(0, (wa.Width - barW) / 2d);
                targetTop = wa.Top + 24d;
            }
            else
            {
                targetLeft = _barRestoreBounds.Left + (_barRestoreBounds.Width - barW) / 2d;
                targetTop = _barRestoreBounds.Top;
            }

            if (vWidth > 0 && vHeight > 0)
            {
                targetLeft = Math.Clamp(targetLeft, vLeft, Math.Max(vLeft, vLeft + vWidth - barW));
                targetTop = Math.Clamp(targetTop, vTop, Math.Max(vTop, vTop + vHeight - BarHeight));
            }

            Left = targetLeft;
            Top = targetTop;
            Width = barW;
            Height = BarHeight;
        }
        finally
        {
            _suppressBoundsSave = false;
        }

        UpdateMaximizeChrome();
        if (notifyWeb)
        {
            PostToWeb(new { type = "bar", active = true });
        }
    }

    private void ExitBarMode(bool notifyWeb = false, bool focusOmni = false, bool maximize = false)
    {
        if (!_inBarMode)
        {
            if (focusOmni)
            {
                PostToWeb(new { type = "focus-omni" });
            }
            return;
        }

        _suppressBoundsSave = true;
        _inBarMode = false;
        try
        {
            MaxHeight = double.PositiveInfinity;
            MinHeight = NormalMinHeight;

            var restore = IsValidBounds(_barRestoreBounds)
                ? _barRestoreBounds
                : IsValidBounds(_lastNormalBounds)
                    ? _lastNormalBounds
                    : new Rect(Left, Top, 1080d, 700d);

            var vLeft = SystemParameters.VirtualScreenLeft;
            var vTop = SystemParameters.VirtualScreenTop;
            var vWidth = SystemParameters.VirtualScreenWidth;
            var vHeight = SystemParameters.VirtualScreenHeight;
            var w = Math.Max(NormalMinWidth, restore.Width);
            var h = Math.Max(NormalMinHeight, restore.Height);
            var l = restore.Left;
            var t = restore.Top;
            if (vWidth > 0 && vHeight > 0)
            {
                if (vWidth >= NormalMinWidth) w = Math.Min(w, vWidth);
                if (vHeight >= NormalMinHeight) h = Math.Min(h, vHeight);
                l = Math.Clamp(l, vLeft, Math.Max(vLeft, vLeft + vWidth - w));
                t = Math.Clamp(t, vTop, Math.Max(vTop, vTop + vHeight - h));
            }

            Left = l;
            Top = t;
            Width = w;
            Height = h;
            _lastNormalBounds = new Rect(l, t, w, h);

            if (maximize || _barRestoreMaximized)
            {
                WindowState = WindowState.Maximized;
            }
        }
        finally
        {
            _suppressBoundsSave = false;
        }

        UpdateMaximizeChrome();
        ScheduleSaveWindowState();
        if (notifyWeb)
        {
            PostToWeb(new { type = "bar", active = false, focusOmni });
        }
    }

    private void MainWindow_PreviewKeyDown(object sender, System.Windows.Input.KeyEventArgs e)
    {
        if (e.Key == System.Windows.Input.Key.Escape && !WebView.IsKeyboardFocusWithin)
        {
            e.Handled = true;
            if (_inBarMode)
            {
                Hide();
            }
            else
            {
                EnterBarMode(notifyWeb: true);
            }
        }
    }

    private void OnBoundsChanged()
    {
        if (_suppressBoundsSave || _inBarMode)
        {
            return;
        }
        if (WindowState == WindowState.Normal
            && double.IsFinite(Left)
            && double.IsFinite(Top)
            && double.IsFinite(Width)
            && double.IsFinite(Height)
            && Width >= NormalMinWidth
            && Height >= NormalMinHeight)
        {
            _lastNormalBounds = new Rect(Left, Top, Width, Height);
        }
        if (_windowStateReady && WindowState == WindowState.Normal)
        {
            ScheduleSaveWindowState();
        }
    }

    private void OnWindowStateChanged()
    {
        UpdateMaximizeChrome();
        if (_suppressBoundsSave || _inBarMode)
        {
            return;
        }
        if (WindowState != WindowState.Minimized)
        {
            _wasMaximized = WindowState == WindowState.Maximized;
        }
        if (_windowStateReady && WindowState != WindowState.Minimized)
        {
            ScheduleSaveWindowState();
        }
    }

    private void UpdateMaximizeChrome()
    {
        var isMax = WindowState == WindowState.Maximized;
        OuterBorder.Margin = isMax ? new Thickness(7) : new Thickness(0);
        OuterBorder.BorderThickness = isMax ? new Thickness(0) : new Thickness(1);
        MaxIcon.Data = isMax ? RestoreIconGeometry : MaximizeIconGeometry;
        BtnMax.ToolTip = isMax ? "Restore" : "Maximize";
    }

    private void ScheduleSaveWindowState()
    {
        _saveBoundsTimer.Stop();
        _saveBoundsTimer.Start();
    }

    private void SaveWindowState()
    {
        if (!_windowStateReady || _suppressBoundsSave)
        {
            return;
        }

        Rect bounds;
        bool maximized;
        if (_inBarMode)
        {
            bounds = IsValidBounds(_barRestoreBounds) ? _barRestoreBounds : _lastNormalBounds;
            maximized = _barRestoreMaximized;
        }
        else
        {
            if (WindowState == WindowState.Normal)
            {
                bounds = new Rect(Left, Top, Width, Height);
            }
            else
            {
                var rb = RestoreBounds;
                bounds = IsValidBounds(rb) ? rb : _lastNormalBounds;
            }
            maximized = WindowState == WindowState.Maximized || (WindowState == WindowState.Minimized && _wasMaximized);
        }

        if (!IsValidBounds(bounds))
        {
            return;
        }

        var dto = new WindowStateDto(bounds.Left, bounds.Top, bounds.Width, bounds.Height, maximized);
        _setSetting(WindowSettingKey, JsonSerializer.Serialize(dto));
    }

    private static void TrySetDwmAttribute(IntPtr hwnd, int attribute, int value)
    {
        if (hwnd == IntPtr.Zero)
        {
            return;
        }
        try
        {
            _ = DwmSetWindowAttribute(hwnd, attribute, ref value, sizeof(int));
        }
        catch { /* ignore on unsupported OS / non-DWM environments */ }
    }

    private static bool IsOnButton(object source)
    {
        for (var d = source as DependencyObject; d is not null; d = VisualTreeHelper.GetParent(d))
        {
            if (d is System.Windows.Controls.Primitives.ButtonBase)
            {
                return true;
            }
        }
        return false;
    }

    private void TitleBar_MouseLeftButtonDown(object sender, System.Windows.Input.MouseButtonEventArgs e)
    {
        if (IsOnButton(e.OriginalSource))
        {
            return;
        }
        if (e.ClickCount == 2)
        {
            ToggleMaximize();
            return;
        }
        if (e.ButtonState == System.Windows.Input.MouseButtonState.Pressed)
        {
            DragMove();
        }
    }

    private void ToggleMaximize()
    {
        if (_inBarMode)
        {
            ExitBarMode(notifyWeb: true, maximize: true);
            return;
        }
        WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
    }

    private void BtnMin_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void BtnMax_Click(object sender, RoutedEventArgs e) => ToggleMaximize();

    private void BtnClose_Click(object sender, RoutedEventArgs e) => Close();

    protected override void OnClosing(System.ComponentModel.CancelEventArgs e)
    {
        _saveBoundsTimer.Stop();
        SaveWindowState();
        if (!AllowClose)
        {
            e.Cancel = true;
            Hide();
            return;
        }
        _uncloakTimer.Stop();
        base.OnClosing(e);
    }
}
