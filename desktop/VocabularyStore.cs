using System.IO;
using System.Text;
using System.Text.Json;

namespace Lexis;

// Both clients share the serializer in transfer.js. The desktop shell owns file I/O.
public record Command(string Type, JsonElement Entries = default, string? Content = null, string? Id = null);

public static class VocabularyStore
{
    public static void Backup(string folder, JsonElement entries)
    {
        if (entries.ValueKind != JsonValueKind.Array) return;
        // Leave the old file:// snapshot untouched during the first migration.
        string path = Path.Combine(folder, "vocabulary-host.json");
        File.WriteAllText(path + ".tmp", entries.GetRawText(), new UTF8Encoding(false));
        File.Move(path + ".tmp", path, true);
    }

    public static void Save(string path, string text) =>
        File.WriteAllText(path, text, new UTF8Encoding(false));
}
