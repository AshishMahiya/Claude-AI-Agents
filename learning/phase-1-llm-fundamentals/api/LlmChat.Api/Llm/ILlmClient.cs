using LlmChat.Api.Models;

namespace LlmChat.Api.Llm;

/// <summary>
/// Provider-agnostic contract. The rest of the API depends only on this interface,
/// so swapping providers is a configuration change, not a code change.
/// </summary>
public interface ILlmClient
{
    /// <summary>Yields the assistant's reply as text chunks as they arrive.</summary>
    IAsyncEnumerable<string> StreamAsync(IReadOnlyList<ChatMessage> messages, CancellationToken ct = default);
}
