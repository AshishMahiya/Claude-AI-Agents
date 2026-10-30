using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using StudyHub.Api.Api;
using StudyHub.Api.Llm;
using StudyHub.Api.Tutor;

namespace StudyHub.Api.Tests;

public class TutorApiTests
{
    private sealed record SseEvent(string Name, string Data);

    private static async Task<(HttpResponseMessage Response, List<SseEvent> Events)> AskAsync(
        StudyHubFactory factory, params ChatMessage[] messages)
    {
        var response = await factory.CreateClient().PostAsJsonAsync("/api/tutor/chat", new TutorChatRequest([.. messages]));
        var body = await response.Content.ReadAsStringAsync();
        return (response, ParseEvents(body));
    }

    private static List<SseEvent> ParseEvents(string body) =>
        body.Split("\n\n", StringSplitOptions.RemoveEmptyEntries)
            .Select(frame =>
            {
                var lines = frame.Split('\n');
                var name = lines.FirstOrDefault(l => l.StartsWith("event: "))?[7..] ?? "message";
                var data = lines.First(l => l.StartsWith("data: "))[6..];
                return new SseEvent(name, data);
            })
            .ToList();

    private static string TextOf(IEnumerable<SseEvent> events) =>
        string.Concat(events.Where(e => e.Name == "message").Select(e => JsonDocument.Parse(e.Data).RootElement.GetProperty("text").GetString()));

    private static ChatMessage User(string text) => new("user", text);

    private static ChatMessage Assistant(string text) => new("assistant", text);

    [Fact]
    public async Task A_covered_question_streams_citations_then_text_then_done()
    {
        using var factory = new StudyHubFactory();

        var (response, events) = await AskAsync(factory, User("How does streaming work?"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/event-stream", response.Content.Headers.ContentType?.MediaType);

        Assert.Equal("citations", events[0].Name);
        Assert.Equal("done", events[^1].Name);
        Assert.Equal("Hello world", TextOf(events));
        Assert.Equal(1, factory.Llm.Calls);

        // The citations event uses camelCase keys, which is what the frontend reads.
        var first = JsonDocument.Parse(events[0].Data).RootElement[0];
        Assert.Equal("p1-streaming", first.GetProperty("slug").GetString());
        Assert.Equal("Streaming", first.GetProperty("title").GetString());
    }

    [Fact]
    public async Task The_model_gets_the_excerpts_and_the_learners_question()
    {
        using var factory = new StudyHubFactory();

        await AskAsync(factory, User("How does streaming work?"));

        Assert.Contains("<excerpt lesson=\"p1-streaming\"", factory.Llm.SystemPrompt);
        Assert.Contains("Streams text.", factory.Llm.SystemPrompt);
        Assert.Equal("How does streaming work?", factory.Llm.Messages![^1].Content);
    }

    [Fact]
    public async Task An_uncovered_question_gets_a_fixed_answer_without_calling_the_model()
    {
        using var factory = new StudyHubFactory();

        var (_, events) = await AskAsync(factory, User("What is the capital of France?"));

        Assert.Equal(TutorPrompt.NotCovered, TextOf(events));
        Assert.Equal("[]", events[0].Data);
        Assert.Equal("done", events[^1].Name);
        Assert.Equal(0, factory.Llm.Calls);
    }

    [Fact]
    public async Task Long_conversations_are_trimmed_to_recent_turns_starting_with_the_learner()
    {
        using var factory = new StudyHubFactory();
        var conversation = new List<ChatMessage>();
        for (var i = 1; i <= 7; i++)
        {
            conversation.Add(User($"question {i}"));
            conversation.Add(Assistant($"answer {i}"));
        }
        conversation.Add(User("How does streaming work?"));

        await AskAsync(factory, [.. conversation]);

        var sent = factory.Llm.Messages!;
        Assert.True(sent.Count <= TutorEndpoints.MaxHistoryMessages);
        Assert.Equal("user", sent[0].Role);
        Assert.Equal("How does streaming work?", sent[^1].Content);
    }

    [Fact]
    public async Task Retrieval_uses_only_the_latest_question()
    {
        using var factory = new StudyHubFactory();

        // The earlier turn is about evals; the new question is off topic, so nothing is retrieved.
        var (_, events) = await AskAsync(factory, User("Tell me about evals"), Assistant("Evals measure things."), User("What is the capital of France?"));

        Assert.Equal(TutorPrompt.NotCovered, TextOf(events));
        Assert.Equal(0, factory.Llm.Calls);
    }

    [Fact]
    public async Task Bad_requests_are_rejected_before_anything_streams()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        async Task<HttpStatusCode> Post(List<ChatMessage>? messages) =>
            (await client.PostAsJsonAsync("/api/tutor/chat", new TutorChatRequest(messages))).StatusCode;

        Assert.Equal(HttpStatusCode.BadRequest, await Post(null));
        Assert.Equal(HttpStatusCode.BadRequest, await Post([]));
        Assert.Equal(HttpStatusCode.BadRequest, await Post([new("system", "x")]));
        Assert.Equal(HttpStatusCode.BadRequest, await Post([new("user", "   ")]));
        Assert.Equal(HttpStatusCode.BadRequest, await Post([User("hi"), Assistant("hello")]));
        Assert.Equal(HttpStatusCode.BadRequest, await Post([User(new string('x', TutorEndpoints.MaxMessageLength + 1))]));
        Assert.Equal(0, factory.Llm.Calls);
    }

    [Fact]
    public async Task A_provider_failure_becomes_a_generic_error_event_and_leaks_nothing()
    {
        using var factory = new StudyHubFactory();
        factory.Llm.Failure = new HttpRequestException("401 from https://internal.example with key sk-secret");

        var (_, events) = await AskAsync(factory, User("How does streaming work?"));

        var error = Assert.Single(events, e => e.Name == "error");
        Assert.Equal("The tutor could not reach the model.", JsonDocument.Parse(error.Data).RootElement.GetProperty("message").GetString());
        Assert.DoesNotContain(events, e => e.Data.Contains("sk-secret") || e.Data.Contains("internal.example"));
        Assert.DoesNotContain(events, e => e.Name == "done");
    }

    [Fact]
    public async Task A_configuration_problem_explains_itself()
    {
        using var factory = new StudyHubFactory();
        factory.Llm.Failure = new InvalidOperationException("Set Llm__Anthropic__ApiKey before using the Anthropic provider.");

        var (_, events) = await AskAsync(factory, User("How does streaming work?"));

        var error = Assert.Single(events, e => e.Name == "error");
        Assert.Contains("Llm__Anthropic__ApiKey", error.Data);
    }
}
