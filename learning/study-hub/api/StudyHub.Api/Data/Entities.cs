namespace StudyHub.Api.Data;

public static class ProgressStatus
{
    public const string NotStarted = "not_started";
    public const string InProgress = "in_progress";
    public const string Done = "done";

    public static readonly IReadOnlySet<string> All = new HashSet<string> { NotStarted, InProgress, Done };
}

public sealed class Phase
{
    public int Id { get; set; }
    public int Number { get; set; }
    public string Title { get; set; } = "";
    public int WeekStart { get; set; }
    public int WeekEnd { get; set; }
    public string Goal { get; set; } = "";
    public List<Lesson> Lessons { get; set; } = [];
}

public sealed class Lesson
{
    public int Id { get; set; }
    public int PhaseId { get; set; }
    public Phase Phase { get; set; } = null!;
    public string Slug { get; set; } = "";
    public string Title { get; set; } = "";
    public int Order { get; set; }
    public string Kind { get; set; } = "topic";
    public string BodyMarkdown { get; set; } = "";
    public List<Resource> Resources { get; set; } = [];
    public List<CheckpointQuestion> Questions { get; set; } = [];
}

public sealed class Resource
{
    public int Id { get; set; }
    public int LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;
    public string Type { get; set; } = "";
    public string Title { get; set; } = "";
    public string Url { get; set; } = "";
}

public sealed class CheckpointQuestion
{
    public int Id { get; set; }
    public int LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;
    public int Order { get; set; }
    public string Text { get; set; } = "";
}

public sealed class LessonProgress
{
    public int LessonId { get; set; }
    public Lesson Lesson { get; set; } = null!;
    public string Status { get; set; } = ProgressStatus.NotStarted;
    public string Notes { get; set; } = "";
    public DateTime UpdatedAt { get; set; }
}

public sealed class CheckpointAnswer
{
    public int QuestionId { get; set; }
    public CheckpointQuestion Question { get; set; } = null!;
    public string AnswerText { get; set; } = "";
    public int Confidence { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public sealed class AppSettings
{
    public int Id { get; set; } = 1;
    public DateOnly StartDate { get; set; }
    public double HoursPerWeek { get; set; } = 9;
}
