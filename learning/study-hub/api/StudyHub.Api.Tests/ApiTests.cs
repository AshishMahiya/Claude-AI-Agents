using System.Net;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using StudyHub.Api.Api;
using StudyHub.Api.Llm;

namespace StudyHub.Api.Tests;

/// <summary>Stands in for the model provider and records what the tutor sent it.</summary>
public sealed class SpyLlmClient : ILlmClient
{
    public int Calls { get; private set; }
    public string? SystemPrompt { get; private set; }
    public IReadOnlyList<ChatMessage>? Messages { get; private set; }

    /// <summary>When set, the next call throws this before yielding any text.</summary>
    public Exception? Failure { get; set; }

    public async IAsyncEnumerable<string> StreamAsync(
        string? systemPrompt,
        IReadOnlyList<ChatMessage> messages,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        Calls++;
        SystemPrompt = systemPrompt;
        Messages = messages;

        if (Failure is not null) throw Failure;

        yield return "Hello ";
        await Task.Yield();
        yield return "world";
    }
}

/// <summary>Boots the real app against a throwaway SQLite file, fixture content and a movable clock.</summary>
public sealed class StudyHubFactory : WebApplicationFactory<Program>
{
    private readonly string _tempDir = Directory.CreateTempSubdirectory("studyhub-api-tests-").FullName;

    // 2026-01-05 is a Monday, so the plan's week 1 starts on the day the app first runs.
    public FixedTimeProvider Clock { get; } = new(new DateTimeOffset(2026, 1, 5, 9, 0, 0, TimeSpan.Zero));

    public SpyLlmClient Llm { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        var contentDir = Path.Combine(_tempDir, "content");
        TestContent.WriteFixture(contentDir);

        builder.UseSetting("ConnectionStrings:StudyHub", $"Data Source={Path.Combine(_tempDir, "test.db")}");
        builder.UseSetting("Content:PhasesPath", contentDir);
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);
            services.RemoveAll<ILlmClient>();
            services.AddSingleton<ILlmClient>(Llm);
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (!disposing) return;

        try { Directory.Delete(_tempDir, recursive: true); }
        catch (IOException) { /* a leftover temp folder is harmless */ }
    }
}

public class ApiTests
{
    private static async Task<T> GetAsync<T>(HttpClient client, string url)
    {
        var response = await client.GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<T>())!;
    }

    private static Task<HttpResponseMessage> MarkAsync(HttpClient client, string slug, string status) =>
        client.PutAsJsonAsync($"/api/lessons/{slug}/progress", new UpdateProgressRequest(status, null));

    [Fact]
    public async Task Health_is_ok()
    {
        using var factory = new StudyHubFactory();
        var response = await factory.CreateClient().GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Phases_are_listed_in_order_with_no_progress()
    {
        using var factory = new StudyHubFactory();
        var phases = await GetAsync<List<PhaseSummary>>(factory.CreateClient(), "/api/phases");

        Assert.Equal([0, 1], phases.Select(p => p.Number));
        Assert.All(phases, p => Assert.Equal(0, p.DoneCount));
        Assert.Equal(2, phases[0].LessonCount);
        Assert.All(phases.SelectMany(p => p.Lessons), l => Assert.Equal("not_started", l.Status));
    }

    [Fact]
    public async Task Unknown_phase_and_lesson_return_404()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/phases/99")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/lessons/nope")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await MarkAsync(client, "nope", "done")).StatusCode);
    }

    [Fact]
    public async Task Marking_a_lesson_done_updates_phase_and_dashboard_percentages()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.OK, (await MarkAsync(client, "p0-first-lesson", "done")).StatusCode);

        var phase = await GetAsync<PhaseSummary>(client, "/api/phases/0");
        Assert.Equal(1, phase.DoneCount);
        Assert.Equal(50, phase.PercentComplete);

        var dashboard = await GetAsync<DashboardDto>(client, "/api/dashboard");
        Assert.Equal(4, dashboard.TotalLessons);
        Assert.Equal(1, dashboard.DoneLessons);
        Assert.Equal(25, dashboard.PercentComplete);
    }

    [Fact]
    public async Task Progress_rejects_bad_input()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        var badStatus = await client.PutAsJsonAsync("/api/lessons/p0-first-lesson/progress", new UpdateProgressRequest("finished", null));
        var empty = await client.PutAsJsonAsync("/api/lessons/p0-first-lesson/progress", new UpdateProgressRequest(null, null));
        var tooLong = await client.PutAsJsonAsync("/api/lessons/p0-first-lesson/progress", new UpdateProgressRequest(null, new string('x', ProgressEndpoints.MaxTextLength + 1)));

        Assert.Equal(HttpStatusCode.BadRequest, badStatus.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
    }

    [Fact]
    public async Task Notes_and_status_are_saved_independently()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        await client.PutAsJsonAsync("/api/lessons/p0-first-lesson/progress", new UpdateProgressRequest("in_progress", null));
        await client.PutAsJsonAsync("/api/lessons/p0-first-lesson/progress", new UpdateProgressRequest(null, "remember this"));

        var lesson = await GetAsync<LessonDetail>(client, "/api/lessons/p0-first-lesson");
        Assert.Equal("in_progress", lesson.Progress.Status);
        Assert.Equal("remember this", lesson.Progress.Notes);
    }

    [Fact]
    public async Task Answers_are_saved_and_returned_with_the_lesson()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        var before = await GetAsync<LessonDetail>(client, "/api/lessons/p0-first-lesson");
        var question = before.Questions[0];
        Assert.Null(question.Answer);

        var saved = await client.PutAsJsonAsync($"/api/questions/{question.Id}/answer", new SaveAnswerRequest("a token is a piece of text", 4));
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);

        var after = await GetAsync<LessonDetail>(client, "/api/lessons/p0-first-lesson");
        Assert.Equal("a token is a piece of text", after.Questions[0].Answer!.AnswerText);
        Assert.Equal(4, after.Questions[0].Answer!.Confidence);
        Assert.Null(after.Questions[1].Answer);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task Answer_confidence_must_be_between_one_and_five(int confidence)
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();
        var question = (await GetAsync<LessonDetail>(client, "/api/lessons/p0-first-lesson")).Questions[0];

        var response = await client.PutAsJsonAsync($"/api/questions/{question.Id}/answer", new SaveAnswerRequest("x", confidence));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Answering_an_unknown_question_returns_404()
    {
        using var factory = new StudyHubFactory();

        var response = await factory.CreateClient().PutAsJsonAsync("/api/questions/9999/answer", new SaveAnswerRequest("x", 3));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Settings_default_to_today_and_can_be_updated()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        var defaults = await GetAsync<SettingsDto>(client, "/api/settings");
        Assert.Equal(new DateOnly(2026, 1, 5), defaults.StartDate);
        Assert.Equal(9, defaults.HoursPerWeek);

        var updated = await client.PutAsJsonAsync("/api/settings", new SettingsDto(new DateOnly(2026, 2, 2), 12));
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);

        var read = await GetAsync<SettingsDto>(client, "/api/settings");
        Assert.Equal(new DateOnly(2026, 2, 2), read.StartDate);
        Assert.Equal(12, read.HoursPerWeek);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(81)]
    public async Task Settings_reject_unreasonable_hours(double hours)
    {
        using var factory = new StudyHubFactory();

        var response = await factory.CreateClient().PutAsJsonAsync("/api/settings", new SettingsDto(new DateOnly(2026, 1, 5), hours));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Dashboard_tracks_week_current_phase_and_next_lesson()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        var first = await GetAsync<DashboardDto>(client, "/api/dashboard");
        Assert.Equal(1, first.CurrentWeek);
        Assert.Equal(4, first.TotalWeeks);
        Assert.Equal(0, first.CurrentPhaseNumber);
        Assert.Equal("p0-first-lesson", first.NextUp!.Slug);

        await MarkAsync(client, "p0-first-lesson", "done");
        var afterOne = await GetAsync<DashboardDto>(client, "/api/dashboard");
        Assert.Equal("p0-build-it", afterOne.NextUp!.Slug);

        factory.Clock.Now = factory.Clock.Now.AddDays(15); // week 3 belongs to phase 1
        var later = await GetAsync<DashboardDto>(client, "/api/dashboard");
        Assert.Equal(3, later.CurrentWeek);
        Assert.Equal(1, later.CurrentPhaseNumber);
    }

    [Fact]
    public async Task Dashboard_has_no_next_lesson_when_everything_is_done()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        foreach (var slug in new[] { "p0-first-lesson", "p0-build-it", "p1-streaming", "p1-evals" })
            await MarkAsync(client, slug, "done");

        var dashboard = await GetAsync<DashboardDto>(client, "/api/dashboard");

        Assert.Null(dashboard.NextUp);
        Assert.Equal(100, dashboard.PercentComplete);
    }

    [Fact]
    public async Task Streak_counts_study_days_and_lapses()
    {
        using var factory = new StudyHubFactory();
        var client = factory.CreateClient();

        await MarkAsync(client, "p0-first-lesson", "done");
        Assert.Equal(1, (await GetAsync<DashboardDto>(client, "/api/dashboard")).StreakDays);

        factory.Clock.Now = factory.Clock.Now.AddDays(1);
        await MarkAsync(client, "p0-build-it", "done");
        Assert.Equal(2, (await GetAsync<DashboardDto>(client, "/api/dashboard")).StreakDays);

        factory.Clock.Now = factory.Clock.Now.AddDays(2);
        Assert.Equal(0, (await GetAsync<DashboardDto>(client, "/api/dashboard")).StreakDays);
    }
}
