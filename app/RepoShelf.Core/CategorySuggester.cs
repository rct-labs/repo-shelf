using System.Text.Json;
using System.Text.Json.Nodes;

namespace RepoShelf.Core;

/// <summary>
/// AI category suggestions for library repositories. Only metadata (name,
/// description, topics, language) is sent — never README, reason or notes.
/// Suggestions are returned for review and never written here: the owner
/// applies them explicitly through the bulk category endpoint.
/// </summary>
public sealed class CategorySuggester
{
    public const int MaxRepos = 200;
    private const int BatchSize = 40;
    private const int MaxCategoryLength = 30;

    private readonly Store _store;
    private readonly RepoService _repos;
    private readonly DeepSeekClient _deepseek;

    public CategorySuggester(Store store, RepoService repos, DeepSeekClient deepseek)
    {
        _store = store;
        _repos = repos;
        _deepseek = deepseek;
    }

    private sealed record Item(long Id, string FullName, string Description, List<string> Topics, string? Language);

    /// <param name="ids">Repositories to classify; null = all uncategorized (up to MaxRepos).</param>
    public async Task<JsonObject> SuggestAsync(List<long>? ids, string lang, CancellationToken cancel = default)
    {
        if (!_deepseek.IsConfigured)
        {
            throw new ServiceException("ai_not_configured", 400, "DeepSeek API key is not configured. Set it in Settings.");
        }
        var items = LoadItems(ids);
        var existing = (_repos.ListFilterOptions()["tagCounts"] as JsonArray ?? new JsonArray())
            .Select(x => x?["name"]?.GetValue<string>() ?? "")
            .Where(s => s.Length > 0)
            .ToList();
        var known = new List<string>(existing);
        var suggestions = new JsonArray();
        var english = lang.StartsWith("en", StringComparison.OrdinalIgnoreCase);

        foreach (var batch in items.Chunk(BatchSize))
        {
            var system = english
                ? "You organize a developer's personal library of GitHub repositories into broad categories (e.g. Frontend & Visual, Finance & Quant, AI Agents, DevOps). Reuse an existing category whenever it fits; only invent a new one when none fits, and keep the total small (about 8-15 categories overall). Category names are short (1-3 words). Give each repository 1 category, at most 2 when it clearly spans two. Reply with a json object: {\"assignments\":[{\"id\":<number>,\"categories\":[\"...\"]}]} covering every repository in the input."
                : "你在为开发者的个人 GitHub 仓库收藏整理大类（例如：前端视觉、金融量化、AI 智能体、开发运维）。已有分类合适就必须复用；只有都不合适时才新建，整体保持精简（总共约 8-15 个分类）。分类名简短（2-6 个汉字）。每个仓库给 1 个分类，明显横跨两类时最多 2 个。以 json 对象回复：{\"assignments\":[{\"id\":数字,\"categories\":[\"...\"]}]}，必须覆盖输入中的每一个仓库。";
            // Input is one JSON object per line: a "key=value" style made the
            // model echo it back as invalid JSON ({"id=64,...}).
            var lines = batch.Select(i =>
            {
                var desc = i.Description.Length > 200 ? i.Description[..200] : i.Description;
                return new JsonObject
                {
                    ["id"] = i.Id,
                    ["repo"] = i.FullName,
                    ["language"] = i.Language,
                    ["description"] = desc,
                    ["topics"] = new JsonArray(i.Topics.Take(8).Select(t => JsonValue.Create(t)).ToArray()),
                }.ToJsonString(new JsonSerializerOptions { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
            });
            var user = $"""
                Existing categories: {(known.Count > 0 ? string.Join(" / ", known) : "(none yet)")}

                Repositories (one json object per line):
                {string.Join("\n", lines)}
                """;
            var byId = batch.ToDictionary(i => i.Id);
            List<(long Id, List<string> Categories)> assignments = new();
            for (var attempt = 0; attempt < 2 && assignments.Count == 0; attempt++)
            {
                var text = await _deepseek.ChatJsonModeTextAsync(system, user, cancel);
                assignments = ParseAssignments(text);
            }
            if (assignments.Count == 0)
            {
                throw new ServiceException("ai_invalid_response", 502, "DeepSeek did not return usable category suggestions; try again.", retryable: true);
            }
            foreach (var (id, rawCats) in assignments)
            {
                if (!byId.Remove(id, out var item)) continue; // unknown or duplicate id
                var cats = rawCats
                    .Select(s => s.Trim())
                    .Where(s => s.Length is > 0 and <= MaxCategoryLength)
                    .Distinct()
                    .Take(2)
                    .ToList();
                if (cats.Count == 0) continue;
                foreach (var c in cats)
                {
                    if (!known.Contains(c)) known.Add(c);
                }
                suggestions.Add(new JsonObject
                {
                    ["id"] = item.Id,
                    ["fullName"] = item.FullName,
                    ["description"] = item.Description,
                    ["categories"] = new JsonArray(cats.Select(c => JsonValue.Create(c)).ToArray()),
                });
            }
        }
        return new JsonObject
        {
            ["requested"] = items.Count,
            ["model"] = _deepseek.Model,
            ["suggestions"] = suggestions,
        };
    }

    // Lenient fallback: one assignment object, tolerating `"id":64`, `"id=64`
    // or `"id": "64"` before the categories array.
    private static readonly System.Text.RegularExpressions.Regex AssignmentRe = new(
        @"""id""?\s*[:=]\s*""?(\d+)""?\s*,\s*""categories""\s*:\s*\[([^\]]*)\]",
        System.Text.RegularExpressions.RegexOptions.Compiled);
    private static readonly System.Text.RegularExpressions.Regex StringRe = new(
        @"""((?:[^""\\]|\\.)*)""", System.Text.RegularExpressions.RegexOptions.Compiled);

    /// <summary>Parse the model's reply; repairs common small JSON mistakes.</summary>
    public static List<(long Id, List<string> Categories)> ParseAssignments(string text)
    {
        var list = new List<(long, List<string>)>();
        try
        {
            if (JsonNode.Parse(text) is JsonObject root && root["assignments"] is JsonArray arr)
            {
                foreach (var node in arr)
                {
                    if (node is not JsonObject a) continue;
                    long id;
                    if (!RepoService.TryReadId(a["id"], out id) && !long.TryParse(a["id"]?.ToString(), out id)) continue;
                    var cats = (a["categories"] as JsonArray ?? new JsonArray())
                        .Select(c => c is JsonValue v && v.TryGetValue<string>(out var s) ? s : "")
                        .ToList();
                    list.Add((id, cats));
                }
                return list;
            }
        }
        catch (JsonException)
        {
        }
        foreach (System.Text.RegularExpressions.Match m in AssignmentRe.Matches(text))
        {
            var cats = StringRe.Matches(m.Groups[2].Value)
                .Select(s => { try { return JsonSerializer.Deserialize<string>($"\"{s.Groups[1].Value}\"") ?? ""; } catch { return s.Groups[1].Value; } })
                .ToList();
            list.Add((long.Parse(m.Groups[1].Value), cats));
        }
        return list;
    }

    private List<Item> LoadItems(List<long>? ids)
    {
        if (ids is { Count: > MaxRepos })
        {
            throw new ServiceException("invalid_field", 400, $"At most {MaxRepos} repositories per request");
        }
        lock (_store.Sync)
        {
            using var cmd = _store.Conn.CreateCommand();
            if (ids is null)
            {
                cmd.CommandText = $"""
                    SELECT r.id, r.full_name, r.description, r.topics, r.language
                    FROM repos r LEFT JOIN annotations a ON a.repo_id = r.id
                    WHERE json_array_length(COALESCE(a.tags, '[]')) = 0
                    ORDER BY r.created_at DESC, r.id DESC
                    LIMIT {MaxRepos}
                    """;
            }
            else
            {
                if (ids.Count == 0) return new();
                cmd.CommandText = $"SELECT id, full_name, description, topics, language FROM repos WHERE id IN ({string.Join(',', ids.Distinct())})";
            }
            using var reader = cmd.ExecuteReader();
            var list = new List<Item>();
            while (reader.Read())
            {
                List<string> topics;
                try { topics = JsonSerializer.Deserialize<List<string>>(reader.IsDBNull(3) ? "[]" : reader.GetString(3)) ?? new(); }
                catch { topics = new(); }
                list.Add(new Item(reader.GetInt64(0), reader.GetString(1), reader.IsDBNull(2) ? "" : reader.GetString(2),
                    topics, reader.IsDBNull(4) ? null : reader.GetString(4)));
            }
            return list;
        }
    }
}
