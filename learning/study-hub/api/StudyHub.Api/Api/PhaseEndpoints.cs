using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Api;

public sealed record LessonSummary(string Slug, string Title, string Kind, int Order);

public sealed record PhaseSummary(
    int Number,
    string Title,
    int WeekStart,
    int WeekEnd,
    string Goal,
    IReadOnlyList<LessonSummary> Lessons);

public sealed record ResourceDto(string Type, string Title, string Url);

public sealed record QuestionDto(int Id, int Order, string Text);

public sealed record LessonDetail(
    string Slug,
    string Title,
    string Kind,
    int Order,
    string BodyMarkdown,
    int PhaseNumber,
    string PhaseTitle,
    IReadOnlyList<ResourceDto> Resources,
    IReadOnlyList<QuestionDto> Questions);

public static class PhaseEndpoints
{
    public static void MapPhaseEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/phases", async (StudyHubDbContext db, CancellationToken ct) =>
        {
            var phases = await db.Phases
                .AsNoTracking()
                .Include(p => p.Lessons)
                .OrderBy(p => p.Number)
                .ToListAsync(ct);

            return Results.Ok(phases.Select(ToSummary));
        });

        app.MapGet("/api/phases/{number:int}", async (int number, StudyHubDbContext db, CancellationToken ct) =>
        {
            var phase = await db.Phases
                .AsNoTracking()
                .Include(p => p.Lessons)
                .SingleOrDefaultAsync(p => p.Number == number, ct);

            return phase is null ? Results.NotFound() : Results.Ok(ToSummary(phase));
        });

        app.MapGet("/api/lessons/{slug}", async (string slug, StudyHubDbContext db, CancellationToken ct) =>
        {
            var lesson = await db.Lessons
                .AsNoTracking()
                .Include(l => l.Phase)
                .Include(l => l.Resources)
                .Include(l => l.Questions)
                .SingleOrDefaultAsync(l => l.Slug == slug, ct);

            if (lesson is null) return Results.NotFound();

            return Results.Ok(new LessonDetail(
                lesson.Slug,
                lesson.Title,
                lesson.Kind,
                lesson.Order,
                lesson.BodyMarkdown,
                lesson.Phase.Number,
                lesson.Phase.Title,
                lesson.Resources.Select(r => new ResourceDto(r.Type, r.Title, r.Url)).ToList(),
                lesson.Questions.OrderBy(q => q.Order).Select(q => new QuestionDto(q.Id, q.Order, q.Text)).ToList()));
        });
    }

    private static PhaseSummary ToSummary(Phase phase) => new(
        phase.Number,
        phase.Title,
        phase.WeekStart,
        phase.WeekEnd,
        phase.Goal,
        phase.Lessons.OrderBy(l => l.Order).Select(l => new LessonSummary(l.Slug, l.Title, l.Kind, l.Order)).ToList());
}
