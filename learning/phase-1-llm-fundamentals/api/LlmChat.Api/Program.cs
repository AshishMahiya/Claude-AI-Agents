using System.Text.Json;
using LlmChat.Api.Llm;
using LlmChat.Api.Models;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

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

app.UseCors();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

app.MapPost("/chat", async (ChatRequest request, ILlmClient llm, HttpContext http, CancellationToken ct) =>
{
    if (request.Messages is null || request.Messages.Count == 0)
        return Results.BadRequest("At least one message is required.");

    if (request.Messages.Any(m => m.Role is not ("user" or "assistant")))
        return Results.BadRequest("Message roles must be 'user' or 'assistant'.");

    http.Response.ContentType = "text/event-stream";

    await foreach (var chunk in llm.StreamAsync(request.Messages, ct))
    {
        var payload = JsonSerializer.Serialize(new { text = chunk });
        await http.Response.WriteAsync($"data: {payload}\n\n", ct);
        await http.Response.Body.FlushAsync(ct);
    }

    await http.Response.WriteAsync("event: done\ndata: {}\n\n", ct);
    return Results.Empty;
});

app.Run();
