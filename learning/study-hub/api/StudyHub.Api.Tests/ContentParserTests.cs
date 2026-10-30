using StudyHub.Api.Content;

namespace StudyHub.Api.Tests;

public class ContentParserTests
{
    [Fact]
    public void Parses_front_matter_and_lessons()
    {
        var phase = ContentParser.Parse(TestContent.Phase0, "phase-0.md");

        Assert.Equal(0, phase.Number);
        Assert.Equal("Basics", phase.Title);
        Assert.Equal(1, phase.WeekStart);
        Assert.Equal(2, phase.WeekEnd);
        Assert.Equal("Learn the basics.", phase.Goal);

        Assert.Collection(phase.Lessons,
            first =>
            {
                Assert.Equal("p0-first-lesson", first.Slug);
                Assert.Equal("topic", first.Kind);
                Assert.Equal(1, first.Order);
            },
            second =>
            {
                Assert.Equal("p0-build-it", second.Slug);
                Assert.Equal("project", second.Kind);
                Assert.Equal(2, second.Order);
            });
    }

    [Fact]
    public void Moves_resources_and_questions_out_of_the_body()
    {
        var lesson = ContentParser.Parse(TestContent.Phase0, "phase-0.md").Lessons[0];

        Assert.Equal("Intro body.", lesson.Body);
        Assert.Equal(new ParsedResource("doc", "Docs", "https://example.com/docs"), Assert.Single(lesson.Resources));
        Assert.Equal(["What is first?", "What is second?"], lesson.Questions);
    }

    [Fact]
    public void Keeps_other_subheadings_in_the_body()
    {
        const string markdown = """
            ---
            number: 2
            title: T
            weeks: 1-1
            goal: G
            ---
            ## Lesson

            ### Details
            More text.
            """;

        var lesson = ContentParser.Parse(markdown, "x.md").Lessons.Single();

        Assert.Contains("### Details", lesson.Body);
        Assert.Contains("More text.", lesson.Body);
    }

    [Fact]
    public void Gives_duplicate_titles_distinct_slugs()
    {
        const string markdown = """
            ---
            number: 3
            title: T
            weeks: 1-1
            goal: G
            ---
            ## Same title
            ## Same title
            """;

        var slugs = ContentParser.Parse(markdown, "x.md").Lessons.Select(l => l.Slug).ToList();

        Assert.Equal(["p3-same-title", "p3-same-title-2"], slugs);
    }

    [Theory]
    [InlineData("No front matter\n## Lesson")]
    [InlineData("---\nnumber: 1\ntitle: T\nweeks: 1-1\ngoal: G\n## Lesson")]
    [InlineData("---\ntitle: T\nweeks: 1-1\ngoal: G\n---\n## Lesson")]
    [InlineData("---\nnumber: 1\ntitle: T\nweeks: soon\ngoal: G\n---\n## Lesson")]
    [InlineData("---\nnumber: 1\ntitle: T\nweeks: 1-1\ngoal: G\n---\nOnly prose, no lessons.")]
    public void Rejects_malformed_files(string markdown)
    {
        Assert.Throws<FormatException>(() => ContentParser.Parse(markdown, "bad.md"));
    }

    [Theory]
    [InlineData("## Lesson {nonsense}")]
    [InlineData("## Lesson\n### Resources\n- link: [A](https://a.example)")]
    [InlineData("## Lesson\n### Resources\n- doc: not a link")]
    [InlineData("## Lesson\n### Checkpoint questions\nnot numbered")]
    public void Rejects_bad_lessons(string lessonMarkdown)
    {
        var markdown = $"---\nnumber: 1\ntitle: T\nweeks: 1-1\ngoal: G\n---\n{lessonMarkdown}";

        Assert.Throws<FormatException>(() => ContentParser.Parse(markdown, "bad.md"));
    }

    [Theory]
    [InlineData("Hello, World!", "hello-world")]
    [InlineData("  Spaces   everywhere ", "spaces-everywhere")]
    [InlineData("???", "lesson")]
    public void Slugifies_titles(string title, string expected)
    {
        Assert.Equal(expected, ContentParser.Slugify(title));
    }
}
