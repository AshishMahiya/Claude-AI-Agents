namespace StudyHub.Api.Api;

/// <summary>Pure calculations behind the dashboard, kept free of I/O so they are easy to test.</summary>
public static class StudyMath
{
    public static double Percent(int done, int total) =>
        total == 0 ? 0 : Math.Round(100.0 * done / total, 1);

    /// <summary>1-based week of the plan. 0 before the start date; capped at the last week.</summary>
    public static int CurrentWeek(DateOnly startDate, DateOnly today, int totalWeeks)
    {
        if (today < startDate) return 0;
        var week = (today.DayNumber - startDate.DayNumber) / 7 + 1;
        return Math.Min(week, totalWeeks);
    }

    /// <summary>
    /// Consecutive active days ending today. If nothing happened yet today, a streak that
    /// ended yesterday still counts, so it does not read as broken before the day is over.
    /// </summary>
    public static int Streak(IEnumerable<DateOnly> activeDays, DateOnly today)
    {
        var days = activeDays.ToHashSet();
        var cursor = days.Contains(today) ? today : today.AddDays(-1);

        var streak = 0;
        while (days.Contains(cursor))
        {
            streak++;
            cursor = cursor.AddDays(-1);
        }

        return streak;
    }
}
