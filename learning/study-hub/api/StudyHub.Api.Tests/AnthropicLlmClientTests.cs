using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using StudyHub.Api.Llm;

namespace StudyHub.Api.Tests;

public class AnthropicLlmClientTests
{
    private sealed class StubHandler(HttpStatusCode status, string body) : HttpMessageHandler
    {
        public HttpRequestMessage? Request { get; private set; }
        public JsonElement SentBody { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Request = request;
            SentBody = JsonDocument.Parse(await request.Content!.ReadAsStringAsync(ct)).RootElement.Clone();

            return new HttpResponseMessage(status)
            {
                Content = new StringContent(body, Encoding.UTF8, "text/event-stream")
            };
        }
    }

    private static string Sse(params (string Name, string Json)[] events) =>
        string.Concat(events.Select(e => $"event: {e.Name}\ndata: {e.Json}\n\n"));

    private static string Delta(string text) =>
        $$$"""{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"{{{text}}}"}}""";

    private static AnthropicLlmClient NewClient(StubHandler handler, string apiKey = "test-key", string model = "test-model", string defaultPrompt = "default prompt") =>
        new(new HttpClient(handler) { BaseAddress = new Uri("https://api.anthropic.com/") },
            Options.Create(new LlmOptions
            {
                Provider = "Anthropic",
                Anthropic = new AnthropicOptions { ApiKey = apiKey, Model = model, MaxTokens = 321, SystemPrompt = defaultPrompt }
            }));

    private static async Task<List<string>> CollectAsync(IAsyncEnumerable<string> stream)
    {
        var chunks = new List<string>();
        await foreach (var chunk in stream) chunks.Add(chunk);
        return chunks;
    }

    private static readonly ChatMessage[] Question = [new("user", "What is a token?")];

    [Fact]
    public async Task Yields_text_deltas_in_order_and_ignores_other_events()
    {
        var handler = new StubHandler(HttpStatusCode.OK, Sse(
            ("message_start", """{"type":"message_start","message":{"id":"m1"}}"""),
            ("content_block_start", """{"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}"""),
            ("ping", """{"type":"ping"}"""),
            ("content_block_delta", Delta("Hel")),
            ("content_block_delta", Delta("lo")),
            ("message_stop", """{"type":"message_stop"}""")));

        var chunks = await CollectAsync(NewClient(handler).StreamAsync(null, Question));

        Assert.Equal(["Hel", "lo"], chunks);
    }

    [Fact]
    public async Task Sends_the_key_version_model_and_per_request_system_prompt()
    {
        var handler = new StubHandler(HttpStatusCode.OK, Sse(("content_block_delta", Delta("ok"))));

        await CollectAsync(NewClient(handler).StreamAsync("tutor prompt with excerpts", Question));

        Assert.Equal("https://api.anthropic.com/v1/messages", handler.Request!.RequestUri!.ToString());
        Assert.Equal("test-key", handler.Request.Headers.GetValues("x-api-key").Single());
        Assert.Equal("2023-06-01", handler.Request.Headers.GetValues("anthropic-version").Single());

        var body = handler.SentBody;
        Assert.Equal("test-model", body.GetProperty("model").GetString());
        Assert.True(body.GetProperty("stream").GetBoolean());
        Assert.Equal(321, body.GetProperty("max_tokens").GetInt32());
        Assert.Equal("tutor prompt with excerpts", body.GetProperty("system").GetString());

        var message = body.GetProperty("messages")[0];
        Assert.Equal("user", message.GetProperty("role").GetString());
        Assert.Equal("What is a token?", message.GetProperty("content").GetString());
    }

    [Fact]
    public async Task Falls_back_to_the_configured_system_prompt()
    {
        var handler = new StubHandler(HttpStatusCode.OK, Sse(("content_block_delta", Delta("ok"))));

        await CollectAsync(NewClient(handler, defaultPrompt: "configured default").StreamAsync(null, Question));

        Assert.Equal("configured default", handler.SentBody.GetProperty("system").GetString());
    }

    [Theory]
    [InlineData("", "model", "Llm__Anthropic__ApiKey")]
    [InlineData("key", "  ", "Llm__Anthropic__Model")]
    public async Task Missing_configuration_fails_with_a_message_naming_the_setting(string apiKey, string model, string expected)
    {
        var handler = new StubHandler(HttpStatusCode.OK, "");

        var error = await Assert.ThrowsAsync<InvalidOperationException>(
            () => CollectAsync(NewClient(handler, apiKey, model).StreamAsync(null, Question)));

        Assert.Contains(expected, error.Message);
        Assert.Null(handler.Request); // nothing was sent
    }

    [Fact]
    public async Task A_provider_error_event_stops_the_stream_without_exposing_its_text()
    {
        var handler = new StubHandler(HttpStatusCode.OK, Sse(
            ("content_block_delta", Delta("partial")),
            ("error", """{"type":"error","error":{"type":"overloaded_error","message":"Overloaded, account acct_123"}}""")));

        var received = new List<string>();
        var error = await Assert.ThrowsAsync<InvalidOperationException>(async () =>
        {
            await foreach (var chunk in NewClient(handler).StreamAsync(null, Question))
                received.Add(chunk);
        });

        Assert.Equal(["partial"], received);
        Assert.DoesNotContain("acct_123", error.Message);
    }

    [Fact]
    public async Task A_failed_http_status_is_surfaced()
    {
        var handler = new StubHandler(HttpStatusCode.Unauthorized, """{"error":"bad key"}""");

        await Assert.ThrowsAsync<HttpRequestException>(() => CollectAsync(NewClient(handler).StreamAsync(null, Question)));
    }
}
