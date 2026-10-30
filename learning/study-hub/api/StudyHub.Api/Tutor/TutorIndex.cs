using System.Text;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Tutor;

public sealed record RetrievedChunk(string Slug, string Title, string Body, double Score);

/// <summary>Column names match the SELECT aliases in <see cref="TutorIndex.SearchAsync"/>.</summary>
public sealed record ChunkCandidate(long RowId, string Slug, string Title, string Body, double Score);

/// <summary>
/// Keyword retrieval over lesson content using SQLite FTS5 with BM25 ranking and Porter stemming.
/// The index holds only course content, so it is rebuilt from the lessons table on every startup.
/// </summary>
public sealed partial class TutorIndex(StudyHubDbContext db)
{
    public const int MaxQueryTerms = 12;

    // BM25 picks a pool of candidates first; the coverage filter then narrows it.
    private const int CandidatePool = 20;

    // BM25 column weights: slug (unindexed), title, body. A title hit counts more than a body hit.
    private const string Ranking = "bm25(lesson_chunks_fts, 0.0, 4.0, 1.0)";

    private static readonly HashSet<string> StopWords = new(StringComparer.Ordinal)
    {
        "a", "about", "an", "and", "are", "as", "at", "be", "between", "by", "can", "could", "do", "does",
        "explain", "for", "from", "how", "i", "in", "is", "it", "me", "mean", "means", "my", "of", "on", "or",
        "please", "should", "tell", "that", "the", "this", "to", "vs", "was", "we", "what", "when", "where",
        "which", "who", "why", "will", "with", "would", "you", "your",
    };

    public async Task RebuildAsync(CancellationToken ct = default)
    {
        await db.Database.ExecuteSqlRawAsync(
            "CREATE VIRTUAL TABLE IF NOT EXISTS lesson_chunks_fts USING fts5(slug UNINDEXED, title, body, tokenize = 'porter unicode61')", ct);

        var lessons = await db.Lessons
            .AsNoTracking()
            .Include(l => l.Resources)
            .Include(l => l.Questions)
            .AsSplitQuery()
            .OrderBy(l => l.Id)
            .ToListAsync(ct);

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlRawAsync("DELETE FROM lesson_chunks_fts", ct);

        foreach (var lesson in lessons)
        {
            foreach (var chunk in ChunksFor(lesson))
            {
                await db.Database.ExecuteSqlAsync(
                    $"INSERT INTO lesson_chunks_fts (slug, title, body) VALUES ({lesson.Slug}, {lesson.Title}, {chunk})", ct);
            }
        }

        await transaction.CommitAsync(ct);
    }

    /// <summary>
    /// Finds the chunks that best answer a question. A chunk must contain a minimum share of the
    /// question's distinct terms, so one incidental word ("train") cannot pull in an unrelated lesson.
    /// Results are ordered by how many terms they cover, then by BM25.
    /// </summary>
    public async Task<IReadOnlyList<RetrievedChunk>> SearchAsync(string question, int limit, CancellationToken ct = default)
    {
        var terms = ExtractTerms(question);
        if (terms.Count == 0 || limit <= 0) return [];

        var match = string.Join(" OR ", terms.Select(Quote));

        // Ranking is a compile-time constant, so it is written into the SQL text. Interpolating it into a
        // FormattableString would turn it into a parameter, and ORDER BY on a parameter does not rank anything.
        // The question-derived values ({0}, {1}) stay parameters.
        var candidates = await db.Database
            .SqlQueryRaw<ChunkCandidate>($$"""
                SELECT rowid AS RowId, slug AS Slug, title AS Title, body AS Body, {{Ranking}} AS Score
                FROM lesson_chunks_fts
                WHERE lesson_chunks_fts MATCH {0}
                ORDER BY {{Ranking}}
                LIMIT {1}
                """, match, CandidatePool)
            .ToListAsync(ct);

        if (candidates.Count == 0) return [];

        // Which of the question's terms does each candidate contain? One cheap query per term.
        var coverage = candidates.ToDictionary(c => c.RowId, _ => 0);
        foreach (var term in terms)
        {
            var termMatch = Quote(term);
            var rowIds = await db.Database
                .SqlQuery<long>($"SELECT rowid AS Value FROM lesson_chunks_fts WHERE lesson_chunks_fts MATCH {termMatch}")
                .ToListAsync(ct);

            foreach (var rowId in rowIds)
            {
                if (coverage.ContainsKey(rowId)) coverage[rowId]++;
            }
        }

        var required = MinimumCoverage(terms.Count);

        return candidates
            .Where(c => coverage[c.RowId] >= required)
            .OrderByDescending(c => coverage[c.RowId])
            .ThenBy(c => c.Score)
            .Take(limit)
            .Select(c => new RetrievedChunk(c.Slug, c.Title, c.Body, c.Score))
            .ToList();
    }

    /// <summary>One third of the terms, rounded up: 1-3 terms need 1, 4-6 need 2, 7-9 need 3.</summary>
    public static int MinimumCoverage(int termCount) => (termCount + 2) / 3;

    /// <summary>
    /// Turns free text into an FTS5 query: lowercase alphanumeric terms, stop words removed,
    /// each quoted so punctuation in the question cannot be read as FTS5 syntax, joined with OR.
    /// Returns null when nothing searchable is left.
    /// </summary>
    public static string? BuildMatchQuery(string question)
    {
        var terms = ExtractTerms(question);
        return terms.Count == 0 ? null : string.Join(" OR ", terms.Select(Quote));
    }

    public static IReadOnlyList<string> ExtractTerms(string question) =>
        Words().Matches(question.ToLowerInvariant())
            .Select(m => m.Value)
            .Where(w => w.Length >= 2 && !StopWords.Contains(w))
            .Distinct()
            .Take(MaxQueryTerms)
            .ToList();

    // Terms are [a-z0-9]+ only, so quoting is enough to keep them out of FTS5 syntax.
    private static string Quote(string term) => $"\"{term}\"";

    private static IEnumerable<string> ChunksFor(Lesson lesson)
    {
        foreach (var chunk in LessonChunker.Chunk(lesson.BodyMarkdown))
            yield return chunk;

        if (lesson.Resources.Count > 0)
        {
            var text = new StringBuilder("Resources:");
            foreach (var resource in lesson.Resources)
                text.Append($"\n- {resource.Title} ({resource.Type}): {resource.Url}");
            yield return text.ToString();
        }

        if (lesson.Questions.Count > 0)
        {
            var text = new StringBuilder("Checkpoint questions:");
            foreach (var question in lesson.Questions.OrderBy(q => q.Order))
                text.Append($"\n{question.Order}. {question.Text}");
            yield return text.ToString();
        }
    }

    [GeneratedRegex("[a-z0-9]+")]
    private static partial Regex Words();
}
