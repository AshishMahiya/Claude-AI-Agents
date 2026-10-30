using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Content;

public sealed record SeedResult(int Phases, int Lessons);

/// <summary>
/// Loads phase markdown files into the database. Safe to run on every startup:
/// phases are matched by number and lessons by slug, so existing progress, notes and
/// answers survive content edits. Lessons removed from the content are deleted along
/// with their progress.
/// </summary>
public sealed class ContentSeeder(StudyHubDbContext db)
{
    public async Task<SeedResult> SeedAsync(string phasesDirectory, CancellationToken ct = default)
    {
        if (!Directory.Exists(phasesDirectory))
            throw new DirectoryNotFoundException($"Content directory not found: {phasesDirectory}");

        var parsed = Directory.GetFiles(phasesDirectory, "phase-*.md")
            .Order(StringComparer.Ordinal)
            .Select(path => ContentParser.Parse(File.ReadAllText(path), Path.GetFileName(path)))
            .ToList();

        var duplicate = parsed.GroupBy(p => p.Number).FirstOrDefault(g => g.Count() > 1);
        if (duplicate is not null)
            throw new InvalidOperationException($"Phase number {duplicate.Key} appears in more than one file.");

        var lessonCount = 0;

        foreach (var source in parsed)
        {
            var phase = await db.Phases
                .Include(p => p.Lessons).ThenInclude(l => l.Resources)
                .Include(p => p.Lessons).ThenInclude(l => l.Questions)
                .AsSplitQuery()
                .SingleOrDefaultAsync(p => p.Number == source.Number, ct);

            if (phase is null)
            {
                phase = new Phase { Number = source.Number };
                db.Phases.Add(phase);
            }

            phase.Title = source.Title;
            phase.WeekStart = source.WeekStart;
            phase.WeekEnd = source.WeekEnd;
            phase.Goal = source.Goal;

            var keepSlugs = source.Lessons.Select(l => l.Slug).ToHashSet();
            db.Lessons.RemoveRange(phase.Lessons.Where(l => !keepSlugs.Contains(l.Slug)));

            foreach (var lessonSource in source.Lessons)
            {
                var lesson = phase.Lessons.SingleOrDefault(l => l.Slug == lessonSource.Slug);
                if (lesson is null)
                {
                    lesson = new Lesson { Slug = lessonSource.Slug };
                    phase.Lessons.Add(lesson);
                }

                lesson.Title = lessonSource.Title;
                lesson.Order = lessonSource.Order;
                lesson.Kind = lessonSource.Kind;
                lesson.BodyMarkdown = lessonSource.Body;

                // Resources hold no user data, so replace them wholesale.
                db.Resources.RemoveRange(lesson.Resources);
                lesson.Resources = lessonSource.Resources
                    .Select(r => new Resource { Type = r.Type, Title = r.Title, Url = r.Url })
                    .ToList();

                SyncQuestions(lesson, lessonSource.Questions);
                lessonCount++;
            }
        }

        await db.SaveChangesAsync(ct);
        return new SeedResult(parsed.Count, lessonCount);
    }

    /// <summary>Questions keep their row (and any saved answer) when only the wording changes.</summary>
    private void SyncQuestions(Lesson lesson, IReadOnlyList<string> texts)
    {
        var existing = lesson.Questions.OrderBy(q => q.Order).ToList();

        for (var i = 0; i < texts.Count; i++)
        {
            if (i < existing.Count)
            {
                existing[i].Order = i + 1;
                existing[i].Text = texts[i];
            }
            else
            {
                lesson.Questions.Add(new CheckpointQuestion { Order = i + 1, Text = texts[i] });
            }
        }

        if (existing.Count > texts.Count)
            db.Questions.RemoveRange(existing.Skip(texts.Count));
    }
}
