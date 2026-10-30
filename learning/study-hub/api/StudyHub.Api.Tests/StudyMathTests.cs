using StudyHub.Api.Api;

namespace StudyHub.Api.Tests;

public class StudyMathTests
{
    private static readonly DateOnly Monday = new(2026, 1, 5);

    [Theory]
    [InlineData(0, 0, 0)]
    [InlineData(0, 46, 0)]
    [InlineData(1, 3, 33.3)]
    [InlineData(23, 46, 50)]
    [InlineData(46, 46, 100)]
    public void Percent_rounds_to_one_decimal(int done, int total, double expected)
    {
        Assert.Equal(expected, StudyMath.Percent(done, total));
    }

    [Theory]
    [InlineData(-1, 0)] // the day before the start
    [InlineData(0, 1)]
    [InlineData(6, 1)]
    [InlineData(7, 2)]
    [InlineData(14, 3)]
    [InlineData(1000, 38)] // capped at the last week
    public void CurrentWeek_counts_from_the_start_date(int daysAfterStart, int expectedWeek)
    {
        Assert.Equal(expectedWeek, StudyMath.CurrentWeek(Monday, Monday.AddDays(daysAfterStart), totalWeeks: 38));
    }

    [Fact]
    public void Streak_is_zero_with_no_activity()
    {
        Assert.Equal(0, StudyMath.Streak([], Monday));
    }

    [Fact]
    public void Streak_counts_consecutive_days_ending_today()
    {
        DateOnly[] days = [Monday, Monday.AddDays(-1), Monday.AddDays(-2)];

        Assert.Equal(3, StudyMath.Streak(days, Monday));
    }

    [Fact]
    public void Streak_survives_until_the_day_is_over()
    {
        DateOnly[] days = [Monday.AddDays(-1), Monday.AddDays(-2)];

        Assert.Equal(2, StudyMath.Streak(days, Monday));
    }

    [Fact]
    public void Streak_is_broken_by_a_missed_day()
    {
        DateOnly[] days = [Monday, Monday.AddDays(-2), Monday.AddDays(-3)];

        Assert.Equal(1, StudyMath.Streak(days, Monday));
    }

    [Fact]
    public void Streak_ignores_duplicate_days_and_old_activity()
    {
        DateOnly[] days = [Monday, Monday, Monday.AddDays(-10)];

        Assert.Equal(1, StudyMath.Streak(days, Monday));
    }

    [Fact]
    public void Streak_is_zero_when_the_last_activity_was_two_days_ago()
    {
        DateOnly[] days = [Monday.AddDays(-2)];

        Assert.Equal(0, StudyMath.Streak(days, Monday));
    }
}
