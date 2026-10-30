using System.Text.RegularExpressions;
using StudyHub.Api.Content;
using StudyHub.Api.Tutor;

namespace StudyHub.Api.Tests;

/// <summary>Guards the actual roadmap files, so a content typo fails here and not at app startup.</summary>
public class RealContentTests
{
    private static readonly string PhasesDirectory = FindPhasesDirectory();

    private static readonly Lazy<IReadOnlyList<ParsedPhase>> Phases = new(() =>
        Directory.GetFiles(PhasesDirectory, "phase-*.md")
            .Order(StringComparer.Ordinal)
            .Select(path => ContentParser.Parse(File.ReadAllText(path), Path.GetFileName(path)))
            .OrderBy(p => p.Number)
            .ToList());

    private static string FindPhasesDirectory()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var candidate = Path.Combine(dir.FullName, "content", "phases");
            if (Directory.Exists(candidate)) return candidate;

            candidate = Path.Combine(dir.FullName, "learning", "study-hub", "content", "phases");
            if (Directory.Exists(candidate)) return candidate;
        }

        throw new DirectoryNotFoundException("Could not find learning/study-hub/content/phases above the test output folder.");
    }

    [Fact]
    public void Every_phase_file_parses()
    {
        Assert.NotEmpty(Phases.Value);
    }

    [Fact]
    public void Phases_are_numbered_from_zero_without_gaps()
    {
        Assert.Equal(Enumerable.Range(0, Phases.Value.Count), Phases.Value.Select(p => p.Number));
    }

    [Fact]
    public void Phase_weeks_run_in_order_without_gaps_or_overlap()
    {
        var expectedStart = 1;
        foreach (var phase in Phases.Value)
        {
            Assert.True(phase.WeekStart == expectedStart, $"Phase {phase.Number} starts at week {phase.WeekStart}, expected {expectedStart}.");
            Assert.True(phase.WeekEnd >= phase.WeekStart, $"Phase {phase.Number} ends before it starts.");
            expectedStart = phase.WeekEnd + 1;
        }
    }

    [Fact]
    public void Lesson_slugs_are_unique_across_the_roadmap()
    {
        var slugs = Phases.Value.SelectMany(p => p.Lessons).Select(l => l.Slug).ToList();

        Assert.Equal(slugs.Count, slugs.Distinct().Count());
    }

    [Fact]
    public void Every_lesson_has_something_to_read_or_answer()
    {
        foreach (var lesson in Phases.Value.SelectMany(p => p.Lessons))
        {
            Assert.True(
                lesson.Body.Length > 0 || lesson.Questions.Count > 0,
                $"Lesson '{lesson.Slug}' has no body and no questions.");
        }
    }

    [Fact]
    public void Resource_links_are_https_and_not_repeated_within_a_lesson()
    {
        foreach (var lesson in Phases.Value.SelectMany(p => p.Lessons))
        {
            Assert.All(lesson.Resources, r => Assert.StartsWith("https://", r.Url));
            Assert.Equal(lesson.Resources.Count, lesson.Resources.Select(r => r.Url).Distinct().Count());
        }
    }

    [Fact]
    public void The_content_does_not_name_a_specific_model_id()
    {
        // Model IDs go stale and belong in configuration, not in the course text.
        var modelId = new Regex(@"claude-[a-z0-9-]+-\d", RegexOptions.IgnoreCase);

        foreach (var path in Directory.GetFiles(PhasesDirectory, "phase-*.md"))
            Assert.False(modelId.IsMatch(File.ReadAllText(path)), $"{Path.GetFileName(path)} contains a model ID.");
    }

    [Fact]
    public void Every_lesson_produces_retrieval_chunks()
    {
        foreach (var lesson in Phases.Value.SelectMany(p => p.Lessons).Where(l => l.Body.Length > 0))
            Assert.NotEmpty(LessonChunker.Chunk(lesson.Body));
    }
}
