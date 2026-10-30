using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Content;
using StudyHub.Api.Data;
using StudyHub.Api.Tutor;

namespace StudyHub.Api.Tests;

public class TutorQueryBuildingTests
{
    [Fact]
    public void Stop_words_and_punctuation_are_removed()
    {
        Assert.Equal(["capital", "france"], TutorIndex.ExtractTerms("What is the capital of France?"));
    }

    [Fact]
    public void Terms_are_lowercased_and_deduplicated()
    {
        Assert.Equal(["token", "cost"], TutorIndex.ExtractTerms("Token TOKEN token cost"));
    }

    [Fact]
    public void Terms_are_capped()
    {
        var question = string.Join(' ', Enumerable.Range(1, 40).Select(i => $"word{i}"));

        Assert.Equal(TutorIndex.MaxQueryTerms, TutorIndex.ExtractTerms(question).Count);
    }

    [Theory]
    [InlineData("what is the")]
    [InlineData("?!")]
    [InlineData("")]
    public void Questions_with_nothing_searchable_give_no_query(string question)
    {
        Assert.Null(TutorIndex.BuildMatchQuery(question));
    }

    [Fact]
    public void Terms_are_quoted_so_fts_syntax_in_the_question_is_inert()
    {
        // OR is a stop word here and the quote, parenthesis and star never reach the query.
        var query = TutorIndex.BuildMatchQuery("foo\" OR (bar* NEAR baz");

        Assert.Equal("\"foo\" OR \"bar\" OR \"near\" OR \"baz\"", query);
    }

    [Theory]
    [InlineData(1, 1)]
    [InlineData(3, 1)]
    [InlineData(4, 2)]
    [InlineData(6, 2)]
    [InlineData(7, 3)]
    [InlineData(12, 4)]
    public void Minimum_coverage_is_a_third_of_the_terms_rounded_up(int terms, int expected)
    {
        Assert.Equal(expected, TutorIndex.MinimumCoverage(terms));
    }
}

/// <summary>
/// The index fetches a fixed pool of BM25-ordered candidates. With more matches than the pool holds,
/// the SQL ORDER BY decides which chunks make it in, so it must really rank. A fixture smaller than
/// the pool would hide a broken ORDER BY because the results get re-sorted in memory afterwards.
/// </summary>
public sealed class TutorIndexPoolTests : IDisposable
{
    private const int FillerLessons = 30;

    private readonly SqliteConnection _connection = new("Data Source=:memory:");
    private readonly string _contentDir = Directory.CreateTempSubdirectory("tutor-pool-tests-").FullName;

    public TutorIndexPoolTests()
    {
        var lessons = Enumerable.Range(1, FillerLessons)
            .Select(i => $"## Topic {i}\n\nThe word alpha is mentioned once in a longer sentence about topic number {i} and nothing else.\n");

        var content =
            "---\nnumber: 0\ntitle: Pool\nweeks: 1-1\ngoal: Many matches.\n---\n\n" +
            string.Join("\n", lessons) +
            "\n## Alpha deep dive\n\nalpha alpha alpha alpha alpha.\n"; // the best match, indexed last

        File.WriteAllText(Path.Combine(_contentDir, "phase-0.md"), content);

        _connection.Open();
        using var db = NewContext();
        db.Database.EnsureCreated();
        new ContentSeeder(db).SeedAsync(_contentDir).GetAwaiter().GetResult();
        new TutorIndex(db).RebuildAsync().GetAwaiter().GetResult();
    }

    public void Dispose()
    {
        _connection.Dispose();
        Directory.Delete(_contentDir, recursive: true);
    }

    private StudyHubDbContext NewContext() =>
        new(new DbContextOptionsBuilder<StudyHubDbContext>().UseSqlite(_connection).Options);

    [Fact]
    public async Task The_best_chunk_survives_when_matches_outnumber_the_candidate_pool()
    {
        await using var db = NewContext();

        var matches = await db.Database
            .SqlQueryRaw<long>("SELECT count(*) AS Value FROM lesson_chunks_fts WHERE lesson_chunks_fts MATCH '\"alpha\"'")
            .SingleAsync();
        Assert.True(matches > 20, $"the fixture must exceed the candidate pool, but only {matches} chunks match");

        var results = await new TutorIndex(db).SearchAsync("alpha", limit: 3);

        Assert.Equal("p0-alpha-deep-dive", results[0].Slug);
    }
}

public sealed class TutorIndexTests : IDisposable
{
    // The lesson that should win for "pgvector" comes LAST on purpose. If ranking is not applied,
    // results come back in row order and the generic lessons would beat it. "Used" appears in four
    // chunks, as a common word does in real text, so BM25 weights the rare "pgvector" above it.
    private const string Content = """
        ---
        number: 0
        title: Search
        weeks: 1-2
        goal: Find things.
        ---

        ## Common words

        You can use many tools. Use them wisely. Things get used widely in teams.

        ## Cooking basics

        Heat the pan, then add oil. Season to taste and serve warm. Salt is used in most dishes.

        ## Daily tools

        Hammers are used every day on building sites.

        ## Good habits

        Habits are used to save effort and keep you steady.

        ## Vector databases

        pgvector stores embeddings inside PostgreSQL for similarity search.

        ### Resources
        - video: [Karpathy lecture on tokenizers](https://example.com/tok)

        ### Checkpoint questions
        1. Why would you rerank search results?
        """;

    private readonly SqliteConnection _connection = new("Data Source=:memory:");
    private readonly string _contentDir = Directory.CreateTempSubdirectory("tutor-index-tests-").FullName;

    public TutorIndexTests()
    {
        _connection.Open();
        File.WriteAllText(Path.Combine(_contentDir, "phase-0.md"), Content);

        using var db = NewContext();
        db.Database.EnsureCreated();
        new ContentSeeder(db).SeedAsync(_contentDir).GetAwaiter().GetResult();
        new TutorIndex(db).RebuildAsync().GetAwaiter().GetResult();
    }

    public void Dispose()
    {
        _connection.Dispose();
        Directory.Delete(_contentDir, recursive: true);
    }

    private StudyHubDbContext NewContext() =>
        new(new DbContextOptionsBuilder<StudyHubDbContext>().UseSqlite(_connection).Options);

    private async Task<IReadOnlyList<RetrievedChunk>> SearchAsync(string question, int limit = 4)
    {
        await using var db = NewContext();
        return await new TutorIndex(db).SearchAsync(question, limit);
    }

    [Fact]
    public async Task The_best_match_ranks_first_even_when_it_is_indexed_last()
    {
        var results = await SearchAsync("What is pgvector used for?");

        Assert.Equal("p0-vector-databases", results[0].Slug);
    }

    [Fact]
    public async Task Results_carry_a_bm25_score_where_lower_is_better()
    {
        var results = await SearchAsync("pgvector embeddings");

        Assert.NotEmpty(results);
        Assert.All(results, r => Assert.True(r.Score < 0, $"expected a BM25 score below zero, got {r.Score}"));
    }

    [Fact]
    public async Task Stemming_matches_other_word_forms()
    {
        var results = await SearchAsync("embedding");

        Assert.Equal("p0-vector-databases", Assert.Single(results.Select(r => r.Slug).Distinct()));
    }

    [Fact]
    public async Task Resources_are_searchable()
    {
        var results = await SearchAsync("Which lecture covers tokenizers?");

        var hit = results.First();
        Assert.Equal("p0-vector-databases", hit.Slug);
        Assert.Contains("https://example.com/tok", hit.Body);
    }

    [Fact]
    public async Task Checkpoint_questions_are_searchable()
    {
        var results = await SearchAsync("rerank search results");

        Assert.Contains(results, r => r.Body.Contains("Why would you rerank search results?"));
    }

    [Fact]
    public async Task A_single_incidental_word_does_not_count_as_coverage()
    {
        // "used" appears in a lesson, but one of four terms is below the required two.
        var results = await SearchAsync("quantum chromodynamics lattice used");

        Assert.Empty(results);
    }

    [Fact]
    public async Task Enough_matching_terms_pass_the_coverage_filter()
    {
        var results = await SearchAsync("pgvector similarity quantum lattice");

        Assert.Contains(results, r => r.Slug == "p0-vector-databases");
    }

    [Fact]
    public async Task Questions_with_no_match_return_nothing()
    {
        Assert.Empty(await SearchAsync("What is the capital of France?"));
    }

    [Theory]
    [InlineData("\"")]
    [InlineData("\" OR \"")]
    [InlineData("(((")]
    [InlineData("* NEAR/2 ^")]
    [InlineData("col:value AND NOT")]
    [InlineData("'; DROP TABLE lesson_chunks_fts; --")]
    public async Task Hostile_input_never_throws_or_damages_the_index(string question)
    {
        await SearchAsync(question);

        Assert.Equal("p0-vector-databases", (await SearchAsync("pgvector"))[0].Slug);
    }

    [Fact]
    public async Task The_limit_is_respected()
    {
        var results = await SearchAsync("pgvector embeddings similarity postgresql search", limit: 1);

        Assert.Single(results);
    }

    [Fact]
    public async Task Rebuilding_twice_does_not_duplicate_chunks()
    {
        await using var db = NewContext();
        var index = new TutorIndex(db);

        var before = await db.Database.SqlQueryRaw<long>("SELECT count(*) AS Value FROM lesson_chunks_fts").SingleAsync();
        await index.RebuildAsync();
        var after = await db.Database.SqlQueryRaw<long>("SELECT count(*) AS Value FROM lesson_chunks_fts").SingleAsync();

        Assert.True(before > 0);
        Assert.Equal(before, after);
    }

    [Fact]
    public async Task Rebuilding_after_a_content_change_drops_the_old_text()
    {
        var edited = Content.Replace("pgvector stores embeddings", "Qdrant stores embeddings");
        await File.WriteAllTextAsync(Path.Combine(_contentDir, "phase-0.md"), edited);

        await using (var db = NewContext())
        {
            await new ContentSeeder(db).SeedAsync(_contentDir);
            await new TutorIndex(db).RebuildAsync();
        }

        Assert.DoesNotContain(await SearchAsync("pgvector"), r => r.Body.Contains("pgvector stores"));
        Assert.Contains(await SearchAsync("qdrant"), r => r.Slug == "p0-vector-databases");
    }
}
