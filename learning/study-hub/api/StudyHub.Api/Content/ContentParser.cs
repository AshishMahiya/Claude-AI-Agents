using System.Text;
using System.Text.RegularExpressions;

namespace StudyHub.Api.Content;

public sealed record ParsedResource(string Type, string Title, string Url);

public sealed record ParsedLesson(
    string Slug,
    string Title,
    string Kind,
    int Order,
    string Body,
    IReadOnlyList<ParsedResource> Resources,
    IReadOnlyList<string> Questions);

public sealed record ParsedPhase(
    int Number,
    string Title,
    int WeekStart,
    int WeekEnd,
    string Goal,
    IReadOnlyList<ParsedLesson> Lessons);

/// <summary>
/// Parses one phase markdown file. Format:
/// front matter (number, title, weeks, goal), then "## Title {kind}" lessons.
/// Inside a lesson, "### Resources" lines look like "- type: [Title](url)" and
/// "### Checkpoint questions" lines are a numbered list. Everything else is lesson body.
/// The parser is strict about those two sections so content typos fail loudly.
/// </summary>
public static class ContentParser
{
    private static readonly HashSet<string> Kinds = ["topic", "project", "checkpoint", "exercise"];
    private static readonly HashSet<string> ResourceTypes = ["course", "doc", "video", "book", "repo", "dataset", "tool"];

    private static readonly Regex LessonHeading = new(@"^##\s+(.+?)(?:\s*\{(\w+)\})?\s*$", RegexOptions.Compiled);
    private static readonly Regex SubHeading = new(@"^###\s+(.+?)\s*$", RegexOptions.Compiled);
    private static readonly Regex ResourceLine = new(@"^-\s+(\w+):\s+\[(.+?)\]\((\S+?)\)\s*$", RegexOptions.Compiled);
    private static readonly Regex QuestionLine = new(@"^\d+\.\s+(.+?)\s*$", RegexOptions.Compiled);
    private static readonly Regex WeeksRange = new(@"^(\d+)\s*-\s*(\d+)$", RegexOptions.Compiled);

    private enum Section { Body, Resources, Questions }

    public static ParsedPhase Parse(string markdown, string sourceName)
    {
        var lines = markdown.Replace("\r\n", "\n").Split('\n');
        var (meta, firstBodyLine) = ReadFrontMatter(lines, sourceName);

        var number = int.Parse(Require(meta, "number", sourceName));
        var title = Require(meta, "title", sourceName);
        var goal = Require(meta, "goal", sourceName);
        var weeks = WeeksRange.Match(Require(meta, "weeks", sourceName));
        if (!weeks.Success)
            throw new FormatException($"{sourceName}: 'weeks' must look like 4-6.");

        var lessons = new List<ParsedLesson>();
        var usedSlugs = new HashSet<string>();
        LessonBuilder? current = null;
        var section = Section.Body;

        void Flush()
        {
            if (current is null) return;
            lessons.Add(current.Build(number, lessons.Count + 1, usedSlugs));
            current = null;
        }

        for (var i = firstBodyLine; i < lines.Length; i++)
        {
            var line = lines[i].TrimEnd();

            var lesson = LessonHeading.Match(line);
            if (lesson.Success)
            {
                Flush();
                var kind = lesson.Groups[2].Success ? lesson.Groups[2].Value.ToLowerInvariant() : "topic";
                if (!Kinds.Contains(kind))
                    throw new FormatException($"{sourceName}:{i + 1}: unknown lesson kind '{kind}'.");
                current = new LessonBuilder(lesson.Groups[1].Value.Trim(), kind);
                section = Section.Body;
                continue;
            }

            if (current is null) continue; // text before the first lesson is ignored

            var sub = SubHeading.Match(line);
            if (sub.Success)
            {
                var name = sub.Groups[1].Value;
                if (name.Equals("Resources", StringComparison.OrdinalIgnoreCase)) { section = Section.Resources; continue; }
                if (name.Equals("Checkpoint questions", StringComparison.OrdinalIgnoreCase)) { section = Section.Questions; continue; }
                section = Section.Body;
                current.Body.AppendLine(line);
                continue;
            }

            switch (section)
            {
                case Section.Body:
                    current.Body.AppendLine(line);
                    break;

                case Section.Resources when line.Length > 0:
                    var resource = ResourceLine.Match(line);
                    if (!resource.Success || !ResourceTypes.Contains(resource.Groups[1].Value))
                        throw new FormatException($"{sourceName}:{i + 1}: bad resource line '{line}'.");
                    current.Resources.Add(new ParsedResource(resource.Groups[1].Value, resource.Groups[2].Value, resource.Groups[3].Value));
                    break;

                case Section.Questions when line.Length > 0:
                    var question = QuestionLine.Match(line);
                    if (!question.Success)
                        throw new FormatException($"{sourceName}:{i + 1}: bad question line '{line}'.");
                    current.Questions.Add(question.Groups[1].Value);
                    break;
            }
        }

        Flush();

        if (lessons.Count == 0)
            throw new FormatException($"{sourceName}: no lessons found.");

        return new ParsedPhase(number, title, int.Parse(weeks.Groups[1].Value), int.Parse(weeks.Groups[2].Value), goal, lessons);
    }

    public static string Slugify(string text)
    {
        var slug = Regex.Replace(text.ToLowerInvariant(), "[^a-z0-9]+", "-").Trim('-');
        return slug.Length == 0 ? "lesson" : slug;
    }

    private static (Dictionary<string, string> Meta, int FirstBodyLine) ReadFrontMatter(string[] lines, string sourceName)
    {
        if (lines.Length == 0 || lines[0].Trim() != "---")
            throw new FormatException($"{sourceName}: missing front matter.");

        var meta = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var i = 1;
        for (; i < lines.Length && lines[i].Trim() != "---"; i++)
        {
            var colon = lines[i].IndexOf(':');
            if (colon <= 0) continue;
            meta[lines[i][..colon].Trim()] = lines[i][(colon + 1)..].Trim();
        }

        if (i >= lines.Length)
            throw new FormatException($"{sourceName}: front matter is not closed with ---.");

        return (meta, i + 1);
    }

    private static string Require(Dictionary<string, string> meta, string key, string sourceName) =>
        meta.TryGetValue(key, out var value) && value.Length > 0
            ? value
            : throw new FormatException($"{sourceName}: front matter is missing '{key}'.");

    private sealed class LessonBuilder(string title, string kind)
    {
        public StringBuilder Body { get; } = new();
        public List<ParsedResource> Resources { get; } = [];
        public List<string> Questions { get; } = [];

        public ParsedLesson Build(int phaseNumber, int order, HashSet<string> usedSlugs)
        {
            var baseSlug = $"p{phaseNumber}-{Slugify(title)}";
            var slug = baseSlug;
            for (var n = 2; !usedSlugs.Add(slug); n++)
                slug = $"{baseSlug}-{n}";

            return new ParsedLesson(slug, title, kind, order, Body.ToString().Trim(), Resources, Questions);
        }
    }
}
