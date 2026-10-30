namespace StudyHub.Api.Llm;

public sealed class LlmOptions
{
    public const string SectionName = "Llm";

    /// <summary>"Fake" for offline development, "Anthropic" for the real API.</summary>
    public string Provider { get; set; } = "Fake";

    public AnthropicOptions Anthropic { get; set; } = new();
}

public sealed class AnthropicOptions
{
    /// <summary>Set with the environment variable Llm__Anthropic__ApiKey. Never commit it.</summary>
    public string ApiKey { get; set; } = "";

    /// <summary>Set with Llm__Anthropic__Model to a model ID from Anthropic's model list.</summary>
    public string Model { get; set; } = "";

    public int MaxTokens { get; set; } = 1024;

    /// <summary>Used only when a request does not supply its own system prompt.</summary>
    public string SystemPrompt { get; set; } = "You are a concise, helpful assistant.";
}
