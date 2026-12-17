using System.Diagnostics;
using System.IO.Compression;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace EmberSetup;

static class Program
{
    [STAThread]
    static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new SetupForm());
    }
}

sealed class InstallConfig
{
    public string ProductName { get; set; } = "烬域";
    public string Version { get; set; } = "1.0.0";
    public string DownloadUrl { get; set; } = "";
    public string PackageFileName { get; set; } = "ember-release.zip";
    public string ExeName { get; set; } = "烬域.exe";
    public string InstallFolderName { get; set; } = "EmberDuel";
}

sealed class SetupForm : Form
{
    private readonly Label _title;
    private readonly Label _status;
    private readonly ProgressBar _bar;
    private readonly Button _btnInstall;
    private readonly Button _btnOpen;
    private readonly CheckBox _desktopShortcut;
    private readonly CheckBox _launchAfter;
    private readonly TextBox _urlBox;
    private InstallConfig _config = new();
    private string _installDir = "";
    private bool _busy;

    public SetupForm()
    {
        Text = "烬域 · 下载安装";
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        ClientSize = new Size(520, 420);
        BackColor = Color.FromArgb(12, 10, 14);
        ForeColor = Color.FromArgb(244, 234, 216);
        Font = new Font("Microsoft YaHei UI", 10f);

        _title = new Label
        {
            Text = "烬域",
            Font = new Font("Microsoft YaHei UI", 22f, FontStyle.Bold),
            ForeColor = Color.FromArgb(226, 180, 90),
            AutoSize = true,
            Location = new Point(28, 24),
        };

        var sub = new Label
        {
            Text = "出刀对决 · 安装程序",
            ForeColor = Color.FromArgb(184, 168, 148),
            AutoSize = true,
            Location = new Point(30, 68),
        };

        var urlLabel = new Label
        {
            Text = "下载地址（可留空，将使用同目录离线包）",
            ForeColor = Color.FromArgb(184, 168, 148),
            AutoSize = true,
            Location = new Point(30, 110),
        };

        _urlBox = new TextBox
        {
            Location = new Point(30, 138),
            Width = 460,
            BackColor = Color.FromArgb(24, 20, 28),
            ForeColor = Color.FromArgb(244, 234, 216),
            BorderStyle = BorderStyle.FixedSingle,
        };

        _desktopShortcut = new CheckBox
        {
            Text = "创建桌面快捷方式",
            Checked = true,
            AutoSize = true,
            Location = new Point(30, 180),
            ForeColor = Color.FromArgb(244, 234, 216),
        };

        _launchAfter = new CheckBox
        {
            Text = "安装完成后立即启动",
            Checked = true,
            AutoSize = true,
            Location = new Point(30, 210),
            ForeColor = Color.FromArgb(244, 234, 216),
        };

        _bar = new ProgressBar
        {
            Location = new Point(30, 250),
            Width = 460,
            Height = 18,
            Style = ProgressBarStyle.Continuous,
        };

        _status = new Label
        {
            Text = "准备就绪",
            ForeColor = Color.FromArgb(90, 212, 232),
            Location = new Point(30, 280),
            Size = new Size(460, 48),
        };

        _btnInstall = new Button
        {
            Text = "下载并安装",
            Location = new Point(30, 345),
            Size = new Size(220, 42),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(196, 90, 28),
            ForeColor = Color.White,
            Cursor = Cursors.Hand,
        };
        _btnInstall.FlatAppearance.BorderColor = Color.FromArgb(224, 138, 64);
        _btnInstall.Click += async (_, _) => await InstallAsync();

        _btnOpen = new Button
        {
            Text = "打开游戏目录",
            Location = new Point(270, 345),
            Size = new Size(220, 42),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 28, 38),
            ForeColor = Color.FromArgb(244, 234, 216),
            Cursor = Cursors.Hand,
            Enabled = false,
        };
        _btnOpen.FlatAppearance.BorderColor = Color.FromArgb(138, 106, 50);
        _btnOpen.Click += (_, _) =>
        {
            if (Directory.Exists(_installDir))
                Process.Start("explorer.exe", _installDir);
        };

        Controls.Add(_title);
        Controls.Add(sub);
        Controls.Add(urlLabel);
        Controls.Add(_urlBox);
        Controls.Add(_desktopShortcut);
        Controls.Add(_launchAfter);
        Controls.Add(_bar);
        Controls.Add(_status);
        Controls.Add(_btnInstall);
        Controls.Add(_btnOpen);

        Load += (_, _) => InitConfig();
    }

    private void InitConfig()
    {
        _config = LoadConfig();
        Text = $"{_config.ProductName} · 下载安装";
        _title.Text = _config.ProductName;
        _urlBox.Text = _config.DownloadUrl ?? "";
        _installDir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            _config.InstallFolderName);
        var localZip = Path.Combine(AppContext.BaseDirectory, _config.PackageFileName);
        if (string.IsNullOrWhiteSpace(_urlBox.Text) && File.Exists(localZip))
            SetStatus($"检测到离线安装包：{_config.PackageFileName}");
        else if (!string.IsNullOrWhiteSpace(_urlBox.Text))
            SetStatus("将从网络下载安装包");
        else
            SetStatus("请填写下载地址，或把 ember-release.zip 放在安装器同目录");
    }

    private static InstallConfig LoadConfig()
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "install-config.json");
            if (!File.Exists(path)) return new InstallConfig();
            var json = File.ReadAllText(path);
            return JsonSerializer.Deserialize<InstallConfig>(json) ?? new InstallConfig();
        }
        catch
        {
            return new InstallConfig();
        }
    }

    private void SetStatus(string text) => _status.Text = text;

    private async Task InstallAsync()
    {
        if (_busy) return;
        _busy = true;
        _btnInstall.Enabled = false;
        _bar.Value = 0;

        try
        {
            Directory.CreateDirectory(_installDir);
            var zipPath = Path.Combine(Path.GetTempPath(), $"ember-setup-{Guid.NewGuid():N}.zip");
            var localZip = Path.Combine(AppContext.BaseDirectory, _config.PackageFileName);
            var url = _urlBox.Text.Trim();

            if (!string.IsNullOrWhiteSpace(url))
            {
                SetStatus("正在下载安装包…");
                await DownloadAsync(url, zipPath);
            }
            else if (File.Exists(localZip))
            {
                SetStatus("正在使用离线安装包…");
                File.Copy(localZip, zipPath, true);
                _bar.Value = 45;
            }
            else
            {
                throw new InvalidOperationException(
                    "没有可用的安装包。\n请填写下载地址，或把 ember-release.zip 放到安装器旁边。");
            }

            SetStatus("正在解压文件…");
            _bar.Value = Math.Max(_bar.Value, 55);
            await Task.Run(() => ExtractClean(_installDir, zipPath));
            TryDelete(zipPath);
            _bar.Value = 85;

            var exePath = FindGameExe(_installDir, _config.ExeName);
            if (exePath is null)
                throw new InvalidOperationException($"安装包中未找到 {_config.ExeName}");

            if (_desktopShortcut.Checked)
            {
                SetStatus("正在创建桌面快捷方式…");
                CreateShortcut(
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), $"{_config.ProductName}.lnk"),
                    exePath,
                    Path.GetDirectoryName(exePath)!);
            }

            // Start Menu
            var startDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.StartMenu),
                "Programs",
                _config.ProductName);
            Directory.CreateDirectory(startDir);
            CreateShortcut(Path.Combine(startDir, $"{_config.ProductName}.lnk"), exePath, Path.GetDirectoryName(exePath)!);

            _bar.Value = 100;
            SetStatus($"安装完成：{_installDir}");
            _btnOpen.Enabled = true;

            if (_launchAfter.Checked)
                Process.Start(new ProcessStartInfo(exePath) { WorkingDirectory = Path.GetDirectoryName(exePath) });

            MessageBox.Show(
                $"{_config.ProductName} 已安装完成。\n\n位置：{_installDir}",
                "安装成功",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
        }
        catch (Exception ex)
        {
            SetStatus("安装失败");
            MessageBox.Show(ex.Message, "安装失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        finally
        {
            _busy = false;
            _btnInstall.Enabled = true;
        }
    }

    private async Task DownloadAsync(string url, string dest)
    {
        using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        using var resp = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead);
        resp.EnsureSuccessStatusCode();
        var total = resp.Content.Headers.ContentLength ?? -1L;
        await using var input = await resp.Content.ReadAsStreamAsync();
        await using var output = File.Create(dest);
        var buffer = new byte[81920];
        long readTotal = 0;
        int read;
        while ((read = await input.ReadAsync(buffer)) > 0)
        {
            await output.WriteAsync(buffer.AsMemory(0, read));
            readTotal += read;
            if (total > 0)
            {
                var pct = (int)(readTotal * 50 / total);
                _bar.Value = Math.Clamp(pct, 0, 50);
                SetStatus($"正在下载… {readTotal / 1024 / 1024} MB");
            }
            else
            {
                SetStatus($"正在下载… {readTotal / 1024 / 1024} MB");
                _bar.Style = ProgressBarStyle.Marquee;
            }
        }
        _bar.Style = ProgressBarStyle.Continuous;
        _bar.Value = 50;
    }

    private static void ExtractClean(string installDir, string zipPath)
    {
        foreach (var entry in Directory.EnumerateFileSystemEntries(installDir))
        {
            try
            {
                if (Directory.Exists(entry)) Directory.Delete(entry, true);
                else File.Delete(entry);
            }
            catch
            {
                // ignore locked files
            }
        }

        ZipFile.ExtractToDirectory(zipPath, installDir, true);

        // If zip contains a single root folder, flatten it
        var children = Directory.GetFileSystemEntries(installDir);
        if (children.Length == 1 && Directory.Exists(children[0]))
        {
            var root = children[0];
            foreach (var item in Directory.GetFileSystemEntries(root))
            {
                var name = Path.GetFileName(item);
                var dest = Path.Combine(installDir, name);
                if (Directory.Exists(item))
                {
                    if (Directory.Exists(dest)) Directory.Delete(dest, true);
                    Directory.Move(item, dest);
                }
                else
                {
                    if (File.Exists(dest)) File.Delete(dest);
                    File.Move(item, dest);
                }
            }
            Directory.Delete(root, true);
        }
    }

    private static string? FindGameExe(string dir, string exeName)
    {
        var direct = Path.Combine(dir, exeName);
        if (File.Exists(direct)) return direct;
        return Directory.EnumerateFiles(dir, exeName, SearchOption.AllDirectories).FirstOrDefault();
    }

    private static void TryDelete(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch { /* ignore */ }
    }

    private static void CreateShortcut(string shortcutPath, string targetPath, string workDir)
    {
        try
        {
            var shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType is null) return;
            dynamic shell = Activator.CreateInstance(shellType)!;
            var shortcut = shell.CreateShortcut(shortcutPath);
            shortcut.TargetPath = targetPath;
            shortcut.WorkingDirectory = workDir;
            shortcut.Description = "烬域 · 出刀对决";
            shortcut.Save();
            Marshal.FinalReleaseComObject(shortcut);
            Marshal.FinalReleaseComObject(shell);
        }
        catch
        {
            // fallback: url-style launcher
            var urlPath = Path.ChangeExtension(shortcutPath, ".url");
            File.WriteAllText(urlPath, $"[InternetShortcut]\r\nURL=file:///{targetPath.Replace('\\', '/')}\r\n");
        }
    }
}
