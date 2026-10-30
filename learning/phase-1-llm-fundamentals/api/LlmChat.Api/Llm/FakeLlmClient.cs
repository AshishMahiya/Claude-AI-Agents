using LlmChat.Api.Models;

namespace LlmChat.Api.Llm;

/// <summary>
/// Streams a canned reply word by word. Lets you develop the API and the React UI
/// without an API key or network access.
/// </summary>
public sealed class FakeLlmClient : ILlmClient
{
    public async IAsyncEnumerable<string> StreamAsync(
        IReadOnlyList<ChatMessage> messages,
        [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken ct = default)
    {
        var lastUserMessage = messages.LastOrDefault(m => m.Role == "user")?.Content ?? "";
        var reply = $"This is a fake reply. You said: \"{lastUserMessage}\". " +
                    "Switch Llm:Provider to Anthropic to get a real model response.";

        foreach (var word in reply.Split(' '))
        {
            ct.ThrowIfCancellationRequested();
            await Task.Delay(40, ct);
            yield return word + " ";
        }
    }
}
