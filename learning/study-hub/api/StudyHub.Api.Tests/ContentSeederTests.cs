using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using StudyHub.Api.Content;
using StudyHub.Api.Data;

namespace StudyHub.Api.Tests;

public sealed class ContentSeederTests : IDisposable
{
    private readonly SqliteConnection _connection = new("Data Source=:memory:");
    private readonly string _contentDir = Directory.CreateTempSubdirectory("seeder-tests-").FullName;

    public ContentSeederTests()
    {
        _connection.Open();
        TestContent.WriteFixture(_contentDir);

        using var db = NewContext();
        db.Database.EnsureCreated();
    }

    public void Dispose()
    {
        _connection.Dispose();
        Directory.Delete(_contentDir, recursive: true);
    }

    private StudyHubDbContext NewContext() =>
        new(new DbContextOptionsBuilder<StudyHubDbContext>().UseSqlite(_connection).Options);

    private async Task<SeedResult> SeedAsync()
    {
        await using var db = NewContext();
        return await new ContentSeeder(db).SeedAsync(_contentDir);
    }

    [Fact]
    public async Task Seeds_the_fixture_content()
    {
        var result = await SeedAsync();

        Assert.Equal(new SeedResult(Phases: 2, Lessons: 4), result);

        await using var db = NewContext();
        Assert.Equal(2, await db.Questions.CountAsync());
        Assert.Equal(1, await db.Resources.CountAsync());
    }

    [Fact]
    public async Task Seeding_twice_creates_no_duplicates()
    {
        await SeedAsync();
        await SeedAsync();

        await using var db = NewContext();
        Assert.Equal(2, await db.Phases.CountAsync());
        Assert.Equal(4, await db.Lessons.CountAsync());
        Assert.Equal(2, await db.Questions.CountAsync());
        Assert.Equal(1, await db.Resources.CountAsync());
    }

    [Fact]
    public async Task Reseeding_keeps_progress_notes_and_answers()
    {
        await SeedAsync();

        await using (var db = NewContext())
        {
            var lesson = await db.Lessons.SingleAsync(l => l.Slug == "p0-first-lesson");
            var question = await db.Questions.FirstAsync(q => q.LessonId == lesson.Id && q.Order == 1);
            db.Progress.Add(new LessonProgress { LessonId = lesson.Id, Status = ProgressStatus.Done, Notes = "my notes" });
            db.Answers.Add(new CheckpointAnswer { QuestionId = question.Id, AnswerText = "my answer", Confidence = 4 });
            await db.SaveChangesAsync();
        }

        await SeedAsync();

        await using var check = NewContext();
        Assert.Equal("my notes", (await check.Progress.SingleAsync()).Notes);
        Assert.Equal("my answer", (await check.Answers.SingleAsync()).AnswerText);
    }

    [Fact]
    public async Task Rewording_a_question_keeps_its_answer()
    {
        await SeedAsync();

        await using (var db = NewContext())
        {
            var question = await db.Questions.SingleAsync(q => q.Text == "What is first?");
            db.Answers.Add(new CheckpointAnswer { QuestionId = question.Id, AnswerText = "kept", Confidence = 3 });
            await db.SaveChangesAsync();
        }

        var edited = TestContent.Phase0.Replace("What is first?", "What comes first?");
        await File.WriteAllTextAsync(Path.Combine(_contentDir, "phase-0.md"), edited);
        await SeedAsync();

        await using var check = NewContext();
        var answered = await check.Answers.Include(a => a.Question).SingleAsync();
        Assert.Equal("What comes first?", answered.Question.Text);
        Assert.Equal("kept", answered.AnswerText);
    }

    [Fact]
    public async Task Removing_a_lesson_from_content_deletes_it_and_its_progress()
    {
        await SeedAsync();

        await using (var db = NewContext())
        {
            var lesson = await db.Lessons.SingleAsync(l => l.Slug == "p0-build-it");
            db.Progress.Add(new LessonProgress { LessonId = lesson.Id, Status = ProgressStatus.Done });
            await db.SaveChangesAsync();
        }

        var withoutProject = TestContent.Phase0[..TestContent.Phase0.IndexOf("## Build it", StringComparison.Ordinal)];
        await File.WriteAllTextAsync(Path.Combine(_contentDir, "phase-0.md"), withoutProject);
        await SeedAsync();

        await using var check = NewContext();
        Assert.False(await check.Lessons.AnyAsync(l => l.Slug == "p0-build-it"));
        Assert.Equal(0, await check.Progress.CountAsync());
    }

    [Fact]
    public async Task Rejects_two_files_with_the_same_phase_number()
    {
        await File.WriteAllTextAsync(Path.Combine(_contentDir, "phase-9.md"), TestContent.Phase0);

        await Assert.ThrowsAsync<InvalidOperationException>(SeedAsync);
    }

    [Fact]
    public async Task Fails_clearly_when_the_content_directory_is_missing()
    {
        await using var db = NewContext();

        await Assert.ThrowsAsync<DirectoryNotFoundException>(
            () => new ContentSeeder(db).SeedAsync(Path.Combine(_contentDir, "missing")));
    }
}
