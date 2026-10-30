using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using StudyHub.Api.Api;
using StudyHub.Api.Content;
using StudyHub.Api.Data;
using StudyHub.Api.Llm;
using StudyHub.Api.Tutor;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("StudyHub") ?? "Data Source=studyhub.db";
builder.Services.AddDbContext<StudyHubDbContext>(options => options.UseSqlite(connectionString));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<ContentSeeder>();
builder.Services.AddScoped<TutorIndex>();

builder.Services.Configure<LlmOptions>(builder.Configuration.GetSection(LlmOptions.SectionName));

builder.Services.AddHttpClient<AnthropicLlmClient>(client =>
{
    client.BaseAddress = new Uri("https://api.anthropic.com/");
    client.Timeout = Timeout.InfiniteTimeSpan; // Streams can run longer than the default timeout.
});

builder.Services.AddSingleton<ILlmClient>(sp =>
{
    var provider = sp.GetRequiredService<IOptions<LlmOptions>>().Value.Provider;

    return provider switch
    {
        "Fake" => new FakeLlmClient(),
        "Anthropic" => sp.GetRequiredService<AnthropicLlmClient>(),
        _ => throw new InvalidOperationException($"Unknown Llm:Provider '{provider}'. Use Fake or Anthropic.")
    };
});

builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins("http://localhost:5173")
          .AllowAnyHeader()
          .AllowAnyMethod()));

var app = builder.Build();

// The schema is small and content-driven, so the database is created on startup and the
// content files are re-seeded every time. Switch to EF migrations if the schema starts to change.
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<StudyHubDbContext>();
    await db.Database.EnsureCreatedAsync();

    var relativePath = builder.Configuration["Content:PhasesPath"] ?? "../../content/phases";
    var phasesPath = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, relativePath));
    var result = await scope.ServiceProvider.GetRequiredService<ContentSeeder>().SeedAsync(phasesPath);
    app.Logger.LogInformation("Seeded {Phases} phases and {Lessons} lessons from {Path}", result.Phases, result.Lessons, phasesPath);

    await SettingsEndpoints.EnsureAsync(db, scope.ServiceProvider.GetRequiredService<TimeProvider>());
    await scope.ServiceProvider.GetRequiredService<TutorIndex>().RebuildAsync();
}

app.UseCors();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapPhaseEndpoints();
app.MapProgressEndpoints();
app.MapDashboardEndpoints();
app.MapSettingsEndpoints();
app.MapTutorEndpoints();

app.Run();

// Lets integration tests use WebApplicationFactory<Program>.
public partial class Program;
