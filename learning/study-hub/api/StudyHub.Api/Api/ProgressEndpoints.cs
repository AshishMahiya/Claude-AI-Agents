using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Api;

public sealed record UpdateProgressRequest(string? Status, string? Notes);

public sealed record SaveAnswerRequest(string? AnswerText, int Confidence);

public static class ProgressEndpoints
{
    public const int MaxTextLength = 10_000;

    public static void MapProgressEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPut("/api/lessons/{slug}/progress", async (
            string slug, UpdateProgressRequest request, StudyHubDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (request.Status is null && request.Notes is null)
                return Results.BadRequest("Provide a status, notes, or both.");

            if (request.Status is not null && !ProgressStatus.All.Contains(request.Status))
                return Results.BadRequest($"status must be one of: {string.Join(", ", ProgressStatus.All.Order())}.");

            if (request.Notes is { Length: > MaxTextLength })
                return Results.BadRequest($"notes must be at most {MaxTextLength} characters.");

            var lesson = await db.Lessons.AsNoTracking().SingleOrDefaultAsync(l => l.Slug == slug, ct);
            if (lesson is null) return Results.NotFound();

            var progress = await db.Progress.FindAsync([lesson.Id], ct);
            if (progress is null)
            {
                progress = new LessonProgress { LessonId = lesson.Id };
                db.Progress.Add(progress);
            }

            if (request.Status is not null) progress.Status = request.Status;
            if (request.Notes is not null) progress.Notes = request.Notes;
            progress.UpdatedAt = time.GetUtcNow().UtcDateTime;

            await db.SaveChangesAsync(ct);
            return Results.Ok(new LessonProgressDto(progress.Status, progress.Notes, progress.UpdatedAt));
        });

        app.MapPut("/api/questions/{id:int}/answer", async (
            int id, SaveAnswerRequest request, StudyHubDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (request.Confidence is < 1 or > 5)
                return Results.BadRequest("confidence must be between 1 and 5.");

            if (request.AnswerText is null || request.AnswerText.Length > MaxTextLength)
                return Results.BadRequest($"answerText is required and must be at most {MaxTextLength} characters.");

            if (!await db.Questions.AnyAsync(q => q.Id == id, ct))
                return Results.NotFound();

            var answer = await db.Answers.FindAsync([id], ct);
            if (answer is null)
            {
                answer = new CheckpointAnswer { QuestionId = id };
                db.Answers.Add(answer);
            }

            answer.AnswerText = request.AnswerText;
            answer.Confidence = request.Confidence;
            answer.UpdatedAt = time.GetUtcNow().UtcDateTime;

            await db.SaveChangesAsync(ct);
            return Results.Ok(new AnswerDto(answer.AnswerText, answer.Confidence, answer.UpdatedAt));
        });
    }
}
