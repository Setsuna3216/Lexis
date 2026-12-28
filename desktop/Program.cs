using System;
using System.IO;
using System.Text.Json;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Win32;

namespace Lexis;

internal static class Program
{
    [STAThread]
    static void Main() => new Application().Run(new ReaderWindow());
}

internal sealed class ReaderWindow : Window
{
    private readonly WebView2 reader = new();
    private readonly string home = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lexis");
    private readonly Uri page = new("https://lexis.local/Lexis.html");

    public ReaderWindow()
    {
        Title = "Lexis v1.10";
        Width = 1240;
        Height = 880;
        Content = reader;
        Loaded += Initialize;
        Closed += (_, _) => reader.Dispose();
    }

    private async void Initialize(object sender, RoutedEventArgs args)
    {
        try
        {
            Directory.CreateDirectory(home);
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(home, "Profile"));
            await reader.EnsureCoreWebView2Async(environment);
            var core = reader.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping("lexis.local",
                Path.Combine(AppContext.BaseDirectory, "Reader"), CoreWebView2HostResourceAccessKind.DenyCors);
            core.NavigationStarting += (_, e) => e.Cancel = new Uri(e.Uri) != page;
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.WebMessageReceived += Receive;
            reader.Source = page;
        }
        catch (Exception ex) { MessageBox.Show(ex.Message, "Lexis"); }
    }

    private void Receive(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!Uri.TryCreate(e.Source, UriKind.Absolute, out var origin) || origin != page) return;
        Command? command = null;
        bool saved = false;
        string? error = null;
        try
        {
            command = JsonSerializer.Deserialize<Command>(e.WebMessageAsJson, JsonSerializerOptions.Web);
            if (command?.Type == "backup")
            {
                VocabularyStore.Backup(home, command.Entries);
                return;
            }
            if (command?.Type is not ("csv" or "json") || command.Content == null) return;
            bool csv = command.Type == "csv";
            var dialog = new SaveFileDialog {
                FileName = csv ? "Oblivionis.csv" : "Lexis-backup.json",
                Filter = csv ? "CSV (*.csv)|*.csv" : "JSON (*.json)|*.json"
            };
            if (dialog.ShowDialog(this) != true) return;
            VocabularyStore.Save(dialog.FileName, command.Content);
            saved = true;
        }
        catch (Exception ex)
        {
            error = ex.Message;
            if (command?.Id == null) MessageBox.Show(error, "Lexis · 备份失败");
        }
        finally
        {
            if (command?.Id is string id)
                reader.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, saved, error }));
        }
    }
}
