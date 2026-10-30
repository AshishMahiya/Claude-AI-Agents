namespace LlmChat.Api.Models;

public sealed record ChatMessage(string Role, string Content);

public sealed record ChatRequest(List<ChatMessage>? Messages);
