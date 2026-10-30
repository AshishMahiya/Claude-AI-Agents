using System.Text;
using System.Text.Json;
using StudyHub.Api.Llm;
using StudyHub.Api.Tutor;

namespace StudyHub.Api.Api;

public sealed record TutorChatRequest(List<ChatMessage>? Messages);

/// <summary>A lesson the answer was drawn from. These are retrieved lessons, not a claim about what the model used.</summary>
public sealed record Citation(string Slug, string Title);

public static class TutorEndpoints
{
    public const int MaxHistoryMessages = 10;
    public const int MaxMessageLength = 4_000;
    public const int ExcerptsPerQuestion = 4;

    // Hand-written SSE frames do not pass through the framework's JSON settings, so use the same camelCase.
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static void MapTutorEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/tutor/chat", async (
            TutorChatRequest request,
            TutorIndex index,
            ILlmClient llm,
            HttpContext http,
            ILogger<Program> logger,
            CancellationToken ct) =>
        {
            if (!TryPrepareHistory(request, out var history, out var problem))
                return Results.BadRequest(problem);

            var question = history[^1].Content;
            var chunks = await index.SearchAsync(question, ExcerptsPerQuestion, ct);

            http.Response.ContentType = "text/event-stream";
            http.Response.Headers.CacheControl = "no-cache";
            http.Response.Headers["X-Accel-Buffering"] = "no";

            try
            {
                var citations = chunks
                    .DistinctBy(c => c.Slug)
                    .Select(c => new Citation(c.Slug, c.Title))
                    .ToList();

                await WriteEventAsync(http, "citations", JsonSerializer.Serialize(citations, Json), ct);

                if (chunks.Count == 0)
                {
                    // Nothing relevant to ground an answer on: say so without spending a model call.
                    await WriteTextAsync(http, TutorPrompt.NotCovered, ct);
                }
                else
                {
                    await foreach (var text in llm.StreamAsync(TutorPrompt.Build(chunks), history, ct))
                        await WriteTextAsync(http, text, ct);
                }

                await WriteEventAsync(http, "done", "{}", ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                // The learner pressed Stop or closed the tab.
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Tutor request failed");

                // Configuration problems carry our own message; anything else stays generic.
                var message = ex is InvalidOperationException ? ex.Message : "The tutor could not reach the model.";
                await WriteEventAsync(http, "error", JsonSerializer.Serialize(new { message }, Json), CancellationToken.None);
            }

            return Results.Empty;
        });
    }

    /// <summary>Keeps the last few turns, starting at a user message and ending at one.</summary>
    private static bool TryPrepareHistory(TutorChatRequest request, out List<ChatMessage> history, out string problem)
    {
        history = [];
        problem = "";

        if (request.Messages is null || request.Messages.Count == 0)
        {
            problem = "At least one message is required.";
            return false;
        }

        if (request.Messages.Any(m => m.Role is not ("user" or "assistant") || string.IsNullOrWhiteSpace(m.Content)))
        {
            problem = "Every message needs a role of 'user' or 'assistant' and some content.";
            return false;
        }

        if (request.Messages.Any(m => m.Content.Length > MaxMessageLength))
        {
            problem = $"Messages must be at most {MaxMessageLength} characters.";
            return false;
        }

        if (request.Messages[^1].Role != "user")
        {
            problem = "The last message must be from the user.";
            return false;
        }

        history = request.Messages.TakeLast(MaxHistoryMessages).SkipWhile(m => m.Role != "user").ToList();
        return true;
    }

    private static Task WriteTextAsync(HttpContext http, string text, CancellationToken ct) =>
        WriteEventAsync(http, null, JsonSerializer.Serialize(new { text }, Json), ct);

    private static async Task WriteEventAsync(HttpContext http, string? eventName, string data, CancellationToken ct)
    {
        var frame = new StringBuilder();
        if (eventName is not null) frame.Append("event: ").Append(eventName).Append('\n');
        frame.Append("data: ").Append(data).Append("\n\n");

        await http.Response.WriteAsync(frame.ToString(), ct);
        await http.Response.Body.FlushAsync(ct);
    }
}
