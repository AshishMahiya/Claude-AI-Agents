using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text.Json;
using LlmChat.Api.Models;
using Microsoft.Extensions.Options;

namespace LlmChat.Api.Llm;

/// <summary>
/// Calls the Anthropic Messages API with stream=true and forwards text deltas.
/// The API sends server-sent events; each "data:" line is a JSON object with a "type".
/// </summary>
public sealed class AnthropicLlmClient(HttpClient http, IOptions<LlmOptions> options) : ILlmClient
{
    private const string ApiVersion = "2023-06-01";

    public async IAsyncEnumerable<string> StreamAsync(
        IReadOnlyList<ChatMessage> messages,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        var settings = options.Value.Anthropic;

        if (string.IsNullOrWhiteSpace(settings.ApiKey))
            throw new InvalidOperationException("Set Llm__Anthropic__ApiKey before using the Anthropic provider.");
        if (string.IsNullOrWhiteSpace(settings.Model))
            throw new InvalidOperationException("Set Llm__Anthropic__Model to a model ID from Anthropic's model list.");

        var body = new
        {
            model = settings.Model,
            max_tokens = settings.MaxTokens,
            system = settings.SystemPrompt,
            stream = true,
            messages = messages.Select(m => new { role = m.Role, content = m.Content }).ToArray()
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "v1/messages")
        {
            Content = JsonContent.Create(body)
        };
        request.Headers.Add("x-api-key", settings.ApiKey);
        request.Headers.Add("anthropic-version", ApiVersion);

        using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        response.EnsureSuccessStatusCode();

        using var stream = await response.Content.ReadAsStreamAsync(ct);
        using var reader = new StreamReader(stream);

        while (await reader.ReadLineAsync(ct) is { } line)
        {
            if (!line.StartsWith("data: ", StringComparison.Ordinal))
                continue;

            using var doc = JsonDocument.Parse(line["data: ".Length..]);
            var root = doc.RootElement;

            if (root.GetProperty("type").GetString() != "content_block_delta")
                continue;

            if (root.TryGetProperty("delta", out var delta) &&
                delta.TryGetProperty("text", out var text))
            {
                yield return text.GetString() ?? "";
            }
        }
    }
}
