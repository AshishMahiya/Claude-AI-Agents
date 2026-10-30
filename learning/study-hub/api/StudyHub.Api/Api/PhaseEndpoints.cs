using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Api;

public sealed record LessonSummary(string Slug, string Title, string Kind, int Order, string Status);

public sealed record PhaseSummary(
    int Number,
    string Title,
    int WeekStart,
    int WeekEnd,
    string Goal,
    int LessonCount,
    int DoneCount,
    double PercentComplete,
    IReadOnlyList<LessonSummary> Lessons);

public sealed record ResourceDto(string Type, string Title, string Url);

public sealed record AnswerDto(string AnswerText, int Confidence, DateTime UpdatedAt);

public sealed record QuestionDto(int Id, int Order, string Text, AnswerDto? Answer);

public sealed record LessonProgressDto(string Status, string Notes, DateTime? UpdatedAt);

public sealed record LessonDetail(
    string Slug,
    string Title,
    string Kind,
    int Order,
    string BodyMarkdown,
    int PhaseNumber,
    string PhaseTitle,
    LessonProgressDto Progress,
    IReadOnlyList<ResourceDto> Resources,
    IReadOnlyList<QuestionDto> Questions);

public static class PhaseEndpoints
{
    public static void MapPhaseEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/phases", async (StudyHubDbContext db, CancellationToken ct) =>
        {
            var phases = await db.Phases.AsNoTracking().Include(p => p.Lessons).OrderBy(p => p.Number).ToListAsync(ct);
            var statuses = await LoadStatusesAsync(db, ct);

            return Results.Ok(phases.Select(p => ToSummary(p, statuses)));
        });

        app.MapGet("/api/phases/{number:int}", async (int number, StudyHubDbContext db, CancellationToken ct) =>
        {
            var phase = await db.Phases.AsNoTracking().Include(p => p.Lessons).SingleOrDefaultAsync(p => p.Number == number, ct);
            if (phase is null) return Results.NotFound();

            return Results.Ok(ToSummary(phase, await LoadStatusesAsync(db, ct)));
        });

        app.MapGet("/api/lessons/{slug}", async (string slug, StudyHubDbContext db, CancellationToken ct) =>
        {
            var lesson = await db.Lessons
                .AsNoTracking()
                .Include(l => l.Phase)
                .Include(l => l.Resources)
                .Include(l => l.Questions)
                .AsSplitQuery()
                .SingleOrDefaultAsync(l => l.Slug == slug, ct);

            if (lesson is null) return Results.NotFound();

            var progress = await db.Progress.AsNoTracking().SingleOrDefaultAsync(p => p.LessonId == lesson.Id, ct);
            var questionIds = lesson.Questions.Select(q => q.Id).ToList();
            var answers = await db.Answers.AsNoTracking()
                .Where(a => questionIds.Contains(a.QuestionId))
                .ToDictionaryAsync(a => a.QuestionId, ct);

            return Results.Ok(new LessonDetail(
                lesson.Slug,
                lesson.Title,
                lesson.Kind,
                lesson.Order,
                lesson.BodyMarkdown,
                lesson.Phase.Number,
                lesson.Phase.Title,
                progress is null
                    ? new LessonProgressDto(ProgressStatus.NotStarted, "", null)
                    : new LessonProgressDto(progress.Status, progress.Notes, progress.UpdatedAt),
                lesson.Resources.Select(r => new ResourceDto(r.Type, r.Title, r.Url)).ToList(),
                lesson.Questions.OrderBy(q => q.Order).Select(q => new QuestionDto(
                    q.Id,
                    q.Order,
                    q.Text,
                    answers.TryGetValue(q.Id, out var a) ? new AnswerDto(a.AnswerText, a.Confidence, a.UpdatedAt) : null)).ToList()));
        });
    }

    private static async Task<Dictionary<int, string>> LoadStatusesAsync(StudyHubDbContext db, CancellationToken ct) =>
        await db.Progress.AsNoTracking().ToDictionaryAsync(p => p.LessonId, p => p.Status, ct);

    private static PhaseSummary ToSummary(Phase phase, IReadOnlyDictionary<int, string> statuses)
    {
        var lessons = phase.Lessons
            .OrderBy(l => l.Order)
            .Select(l => new LessonSummary(l.Slug, l.Title, l.Kind, l.Order, statuses.GetValueOrDefault(l.Id, ProgressStatus.NotStarted)))
            .ToList();

        var done = lessons.Count(l => l.Status == ProgressStatus.Done);

        return new PhaseSummary(
            phase.Number, phase.Title, phase.WeekStart, phase.WeekEnd, phase.Goal,
            lessons.Count, done, StudyMath.Percent(done, lessons.Count), lessons);
    }
}
