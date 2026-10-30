using System.Runtime.CompilerServices;

namespace StudyHub.Api.Llm;

/// <summary>
/// Streams a canned reply word by word, so the API and UI work with no API key or network.
/// It does not read the excerpts, so its answers are not grounded in anything.
/// </summary>
public sealed class FakeLlmClient : ILlmClient
{
    public async IAsyncEnumerable<string> StreamAsync(
        string? systemPrompt,
        IReadOnlyList<ChatMessage> messages,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        var lastUserMessage = messages.LastOrDefault(m => m.Role == "user")?.Content ?? "";
        var reply = $"This is a fake tutor reply, so no model is connected. You asked: \"{lastUserMessage}\". " +
                    "Set Llm__Provider to Anthropic to get answers grounded in the roadmap.";

        foreach (var word in reply.Split(' '))
        {
            ct.ThrowIfCancellationRequested();
            await Task.Delay(30, ct);
            yield return word + " ";
        }
    }
}
