using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Api;

public sealed record NextLesson(string Slug, string Title, int PhaseNumber, string PhaseTitle);

public sealed record DashboardDto(
    int TotalLessons,
    int DoneLessons,
    int InProgressLessons,
    double PercentComplete,
    int CurrentWeek,
    int TotalWeeks,
    int? CurrentPhaseNumber,
    string? CurrentPhaseTitle,
    NextLesson? NextUp,
    int StreakDays,
    double HoursPerWeek,
    DateOnly StartDate);

public static class DashboardEndpoints
{
    public static void MapDashboardEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/dashboard", async (StudyHubDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            var settings = await SettingsEndpoints.EnsureAsync(db, time, ct);
            var today = DateOnly.FromDateTime(time.GetUtcNow().UtcDateTime);

            var phases = await db.Phases.AsNoTracking().Include(p => p.Lessons).OrderBy(p => p.Number).ToListAsync(ct);
            var progress = await db.Progress.AsNoTracking().ToListAsync(ct);
            var statusByLesson = progress.ToDictionary(p => p.LessonId, p => p.Status);

            var lessons = phases.SelectMany(p => p.Lessons.OrderBy(l => l.Order).Select(l => (Phase: p, Lesson: l))).ToList();
            var done = lessons.Count(x => statusByLesson.GetValueOrDefault(x.Lesson.Id) == ProgressStatus.Done);
            var inProgress = lessons.Count(x => statusByLesson.GetValueOrDefault(x.Lesson.Id) == ProgressStatus.InProgress);

            var totalWeeks = phases.Count == 0 ? 0 : phases.Max(p => p.WeekEnd);
            var currentWeek = StudyMath.CurrentWeek(settings.StartDate, today, totalWeeks);

            // Before the start date the plan begins at phase 0; after the end it stays on the last phase.
            var weekForPhase = Math.Max(currentWeek, 1);
            var currentPhase = phases.FirstOrDefault(p => weekForPhase >= p.WeekStart && weekForPhase <= p.WeekEnd)
                               ?? phases.LastOrDefault();

            var next = lessons.FirstOrDefault(x => statusByLesson.GetValueOrDefault(x.Lesson.Id) != ProgressStatus.Done);

            var answerDays = await db.Answers.AsNoTracking().Select(a => a.UpdatedAt).ToListAsync(ct);
            var activeDays = progress.Select(p => p.UpdatedAt).Concat(answerDays).Select(DateOnly.FromDateTime);

            return Results.Ok(new DashboardDto(
                lessons.Count,
                done,
                inProgress,
                StudyMath.Percent(done, lessons.Count),
                currentWeek,
                totalWeeks,
                currentPhase?.Number,
                currentPhase?.Title,
                next.Lesson is null ? null : new NextLesson(next.Lesson.Slug, next.Lesson.Title, next.Phase.Number, next.Phase.Title),
                StudyMath.Streak(activeDays, today),
                settings.HoursPerWeek,
                settings.StartDate));
        });
    }
}
