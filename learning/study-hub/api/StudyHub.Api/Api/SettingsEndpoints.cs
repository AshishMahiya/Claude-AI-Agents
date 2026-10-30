using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Data;

namespace StudyHub.Api.Api;

public sealed record SettingsDto(DateOnly StartDate, double HoursPerWeek);

public static class SettingsEndpoints
{
    public const double MinHoursPerWeek = 1;
    public const double MaxHoursPerWeek = 80;

    /// <summary>Returns the single settings row, creating it (start date = today) on first use.</summary>
    public static async Task<AppSettings> EnsureAsync(StudyHubDbContext db, TimeProvider time, CancellationToken ct = default)
    {
        var settings = await db.Settings.SingleOrDefaultAsync(ct);
        if (settings is not null) return settings;

        settings = new AppSettings { StartDate = DateOnly.FromDateTime(time.GetUtcNow().UtcDateTime) };
        db.Settings.Add(settings);
        await db.SaveChangesAsync(ct);
        return settings;
    }

    public static void MapSettingsEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/settings", async (StudyHubDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            var settings = await EnsureAsync(db, time, ct);
            return Results.Ok(new SettingsDto(settings.StartDate, settings.HoursPerWeek));
        });

        app.MapPut("/api/settings", async (SettingsDto request, StudyHubDbContext db, TimeProvider time, CancellationToken ct) =>
        {
            if (request.HoursPerWeek is < MinHoursPerWeek or > MaxHoursPerWeek)
                return Results.BadRequest($"hoursPerWeek must be between {MinHoursPerWeek} and {MaxHoursPerWeek}.");

            var settings = await EnsureAsync(db, time, ct);
            settings.StartDate = request.StartDate;
            settings.HoursPerWeek = request.HoursPerWeek;
            await db.SaveChangesAsync(ct);

            return Results.Ok(new SettingsDto(settings.StartDate, settings.HoursPerWeek));
        });
    }
}
