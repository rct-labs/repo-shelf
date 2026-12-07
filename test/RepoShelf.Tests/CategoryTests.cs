using System.Text.Json.Nodes;
using RepoShelf.Core;
using Xunit;

namespace RepoShelf.Tests;

/// <summary>Categories (tags): counts, uncategorized filter, link export, bulk edit, rename, AI suggestions.</summary>
public class CategoryTests
{
    private static RepoMeta Meta(long id, string name) =>
        new(id, "o", name, $"o/{name}", $"https://github.com/o/{name}", $"desc {name}", new List<string> { "topic" }, "TypeScript", "MIT", false, "2026-09-01T00:00:00Z", 1, "main");

    private static (Store store, RepoService repos, SearchService search) Seed()
    {
        var store = Store.Open(":memory:");
        var repos = new RepoService(store, new GitHubClient(baseUrl: "http://unused"));
        for (var i = 1; i <= 4; i++)
        {
            repos.UpsertSource(Meta(i, $"repo{i}"), readme: $"# repo{i}", readmeProvided: true);
        }
        repos.UpdateAnnotation(1, new JsonObject { ["tags"] = new JsonArray("前端视觉"), ["notes"] = "keep me" });
        repos.UpdateAnnotation(2, new JsonObject { ["tags"] = new JsonArray("前端视觉", "金融") });
        return (store, repos, new SearchService(store));
    }

    private static List<string> Tags(RepoService repos, long id) =>
        repos.GetRepo(id)!["annotation"]!["tags"]!.AsArray().Select(x => x!.GetValue<string>()).ToList();

    [Fact]
    public void FilterOptionsExposeCountsAndUncategorized()
    {
        var (_, repos, _) = Seed();
        var f = repos.ListFilterOptions();
        var counts = f["tagCounts"]!.AsArray().Select(x => (x!["name"]!.GetValue<string>(), x["count"]!.GetValue<long>())).ToList();
        Assert.Equal(new[] { ("前端视觉", 2L), ("金融", 1L) }, counts);
        Assert.Equal(2, f["untagged"]!.GetValue<long>());
    }

    [Fact]
    public void UntaggedFilterAndRaisedLimit()
    {
        var (store, repos, search) = Seed();
        var r = search.Search(new SearchService.SearchParams(Untagged: true));
        Assert.Equal(new[] { "repo3", "repo4" }, r.Items.Select(i => i.Repo["name"]!.GetValue<string>()).OrderBy(x => x));

        for (var i = 5; i <= 230; i++) repos.UpsertSource(Meta(i, $"r{i}"), readme: null, readmeProvided: false);
        Assert.Equal(200, search.Search(new SearchService.SearchParams(Limit: 5000)).Items.Count);
        Assert.Equal(230, search.Search(new SearchService.SearchParams(Limit: 5000, MaxLimit: 5000, Highlight: false)).Items.Count);
        var kw = search.Search(new SearchService.SearchParams(Query: "repo1", Highlight: false));
        Assert.All(kw.Items, i => Assert.Equal("", i.Snippet));
        store.Dispose();
    }

    [Fact]
    public void BulkUpdateTouchesOnlyTags()
    {
        var (_, repos, _) = Seed();
        var res = repos.BulkUpdateTags(new JsonObject
        {
            ["ids"] = new JsonArray(1, 3, 4, 999),
            ["add"] = new JsonArray("金融"),
            ["remove"] = new JsonArray("前端视觉"),
        });
        Assert.Equal(3, res["updated"]!.GetValue<int>());
        Assert.Equal(new[] { "金融" }, Tags(repos, 1));
        Assert.Equal("keep me", repos.GetRepo(1)!["annotation"]!["notes"]!.GetValue<string>());
        Assert.Equal(new[] { "金融" }, Tags(repos, 3));
        Assert.Equal(new[] { "前端视觉", "金融" }, Tags(repos, 2));
        var noop = repos.BulkUpdateTags(new JsonObject { ["ids"] = new JsonArray(1), ["add"] = new JsonArray("金融") });
        Assert.Equal(0, noop["updated"]!.GetValue<int>());
    }

    [Fact]
    public void BulkUpdateValidates()
    {
        var (_, repos, _) = Seed();
        Assert.Throws<ServiceException>(() => repos.BulkUpdateTags(new JsonObject { ["ids"] = new JsonArray(), ["add"] = new JsonArray("x") }));
        Assert.Throws<ServiceException>(() => repos.BulkUpdateTags(new JsonObject { ["ids"] = new JsonArray(1) }));
        Assert.Throws<ServiceException>(() => repos.BulkUpdateTags(new JsonObject { ["ids"] = new JsonArray(1), ["add"] = new JsonArray(new string('x', 101)) }));
    }

    [Fact]
    public void RenameMergesAndEmptyTargetDeletes()
    {
        var (_, repos, _) = Seed();
        Assert.Equal(1, repos.RenameTag("金融", "前端视觉")["updated"]!.GetValue<int>());
        Assert.Equal(new[] { "前端视觉" }, Tags(repos, 2));
        Assert.Equal(2, repos.RenameTag("前端视觉", "")["updated"]!.GetValue<int>());
        Assert.Equal(4, repos.ListFilterOptions()["untagged"]!.GetValue<long>());
        Assert.Throws<ServiceException>(() => repos.RenameTag("", "x"));
    }

    [Fact]
    public async Task AiSuggestionsAreReturnedNotWritten()
    {
        var (store, repos, _) = Seed();
        using var ai = new FakeAiServer
        {
            // id 999 is unknown and must be ignored; id 3 appears twice (first wins).
            SummaryText = """{"assignments":[{"id":3,"categories":["金融"]},{"id":4,"categories":["AI 智能体","金融"]},{"id":999,"categories":["x"]},{"id":3,"categories":["y"]}]}""",
        };
        var ds = new DeepSeekClient(getKey: () => "sk-test", baseUrl: ai.BaseUrl, model: "deepseek-chat");
        var suggester = new CategorySuggester(store, repos, ds);
        var data = await suggester.SuggestAsync(null, "zh");
        Assert.Equal(2, data["requested"]!.GetValue<int>());
        var s = data["suggestions"]!.AsArray();
        Assert.Equal(2, s.Count);
        Assert.Equal(new[] { "金融" }, s.First(x => x!["id"]!.GetValue<long>() == 3)!["categories"]!.AsArray().Select(x => x!.GetValue<string>()));
        Assert.Equal(2, s.First(x => x!["id"]!.GetValue<long>() == 4)!["categories"]!.AsArray().Count);
        Assert.Empty(Tags(repos, 3)); // nothing written until the owner applies
    }

    [Fact]
    public void ParseRepairsEchoedIdFormat()
    {
        // Real DeepSeek reply glitch: `{"id=64,` instead of `{"id":64,`.
        var text = """{"assignments":[{"id":65,"categories":["前端视觉"]},{"id=64,"categories":["AI 智能体","金融"]},{"id":"63","categories":["开发\"运维"]}]}""";
        var parsed = CategorySuggester.ParseAssignments(text);
        Assert.Equal(new long[] { 65, 64, 63 }, parsed.Select(p => p.Id));
        Assert.Equal(new[] { "AI 智能体", "金融" }, parsed[1].Categories);
        Assert.Equal("开发\"运维", parsed[2].Categories[0]);
        Assert.Empty(CategorySuggester.ParseAssignments("not json"));
    }

    [Fact]
    public async Task AiSuggestionsRequireKey()
    {
        var (store, repos, _) = Seed();
        var suggester = new CategorySuggester(store, repos, new DeepSeekClient(getKey: () => null));
        var ex = await Assert.ThrowsAsync<ServiceException>(() => suggester.SuggestAsync(null, "zh"));
        Assert.Equal("ai_not_configured", ex.Code);
    }

    [Fact]
    public void SortOrdersResultsAndValidates()
    {
        using var store = Store.Open(":memory:");
        var repos = new RepoService(store, new GitHubClient(baseUrl: "http://unused"));
        var search = new SearchService(store);

        repos.UpsertSource(new RepoMeta(1, "o", "zebra", "o/zebra", "https://github.com/o/zebra", "common utility", new List<string>(), "TypeScript", "MIT", false, "2026-01-01T00:00:00Z", 5, "main"));
        repos.UpsertSource(new RepoMeta(2, "o", "Alpha", "o/Alpha", "https://github.com/o/Alpha", "other", new List<string>(), "TypeScript", "MIT", false, "2026-03-01T00:00:00Z", 50, "main"), readme: "common in readme", readmeProvided: true);
        repos.UpsertSource(new RepoMeta(3, "o", "beta", "o/beta", "https://github.com/o/beta", "common library", new List<string>(), "TypeScript", "MIT", false, "2026-04-01T00:00:00Z", null, "main"));
        repos.UpsertSource(new RepoMeta(4, "o", "gamma", "o/gamma", "https://github.com/o/gamma", "common helper", new List<string>(), "TypeScript", "MIT", false, null, 50, "main"));

        // Distinct created_at timestamps so default "saved" order is independent of sub-millisecond timing.
        using (var cmd = store.Conn.CreateCommand())
        {
            cmd.CommandText = """
                UPDATE repos SET created_at = CASE id
                    WHEN 1 THEN '2026-01-01T00:00:00Z'
                    WHEN 2 THEN '2026-01-02T00:00:00Z'
                    WHEN 3 THEN '2026-01-03T00:00:00Z'
                    WHEN 4 THEN '2026-01-04T00:00:00Z'
                END
                """;
            cmd.ExecuteNonQuery();
        }

        static string[] Names(SearchService.SearchResult res) =>
            res.Items.Select(i => i.Repo["name"]!.GetValue<string>()).ToArray();

        Assert.Equal(new[] { "gamma", "Alpha", "zebra", "beta" }, Names(search.Search(new SearchService.SearchParams(Sort: "stars"))));
        Assert.Equal(new[] { "beta", "Alpha", "zebra", "gamma" }, Names(search.Search(new SearchService.SearchParams(Sort: "pushed"))));
        Assert.Equal(new[] { "Alpha", "beta", "gamma", "zebra" }, Names(search.Search(new SearchService.SearchParams(Sort: "name"))));
        Assert.Equal(new[] { "gamma", "beta", "Alpha", "zebra" }, Names(search.Search(new SearchService.SearchParams(Sort: "saved"))));
        Assert.Equal(new[] { "gamma", "beta", "Alpha", "zebra" }, Names(search.Search(new SearchService.SearchParams(Sort: null))));

        var savedQuery = search.Search(new SearchService.SearchParams(Query: "common", Sort: "saved"));
        var nullQuery = search.Search(new SearchService.SearchParams(Query: "common", Sort: null));
        Assert.Equal(Names(nullQuery), Names(savedQuery));
        var ranks = savedQuery.Items.Select(i => i.Rank!.Value).ToList();
        Assert.Equal(ranks.OrderBy(r => r), ranks);
        Assert.Equal("Alpha", Names(savedQuery)[^1]);

        var ex = Assert.Throws<ServiceException>(() => search.Search(new SearchService.SearchParams(Sort: "bogus")));
        Assert.Equal("invalid_filter", ex.Code);
        Assert.Equal(400, ex.HttpStatus);
    }
}
