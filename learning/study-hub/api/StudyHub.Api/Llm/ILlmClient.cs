namespace StudyHub.Api.Llm;

/// <summary>
/// Provider-agnostic contract. Copied from the Phase 1 chat API and extended with a
/// per-request system prompt, which the tutor uses to carry retrieved excerpts.
/// </summary>
public interface ILlmClient
{
    /// <summary>Yields the assistant's reply as text chunks as they arrive.</summary>
    /// <param name="systemPrompt">Overrides the configured default system prompt when not null.</param>
    IAsyncEnumerable<string> StreamAsync(
        string? systemPrompt,
        IReadOnlyList<ChatMessage> messages,
        CancellationToken ct = default);
}
