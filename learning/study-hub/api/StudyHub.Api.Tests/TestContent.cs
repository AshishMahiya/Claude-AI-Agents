namespace StudyHub.Api.Tests;

/// <summary>Small phase files used by every test so results do not depend on the real roadmap text.</summary>
public static class TestContent
{
    public const string Phase0 = """
        ---
        number: 0
        title: Basics
        weeks: 1-2
        goal: Learn the basics.
        ---

        Text before the first lesson is ignored.

        ## First lesson

        Intro body.

        ### Resources
        - doc: [Docs](https://example.com/docs)

        ### Checkpoint questions
        1. What is first?
        2. What is second?

        ## Build it {project}

        Body of the project.
        """;

    public const string Phase1 = """
        ---
        number: 1
        title: Going further
        weeks: 3-4
        goal: Go further.
        ---

        ## Streaming

        Streams text.

        ## Evals

        Measure things.
        """;

    public static void WriteFixture(string directory)
    {
        Directory.CreateDirectory(directory);
        File.WriteAllText(Path.Combine(directory, "phase-0.md"), Phase0);
        File.WriteAllText(Path.Combine(directory, "phase-1.md"), Phase1);
    }
}

/// <summary>A clock tests can move forward, used to check weeks and streaks.</summary>
public sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
{
    public DateTimeOffset Now { get; set; } = now;

    public override DateTimeOffset GetUtcNow() => Now;
}
