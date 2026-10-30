using StudyHub.Api.Tutor;

namespace StudyHub.Api.Tests;

public class LessonChunkerTests
{
    [Fact]
    public void Empty_input_gives_no_chunks()
    {
        Assert.Empty(LessonChunker.Chunk(""));
        Assert.Empty(LessonChunker.Chunk("\n\n  \n\n"));
    }

    [Fact]
    public void Short_paragraphs_are_merged_into_one_chunk()
    {
        var chunks = LessonChunker.Chunk("One.\n\nTwo.\n\nThree.");

        var chunk = Assert.Single(chunks);
        Assert.Equal("One.\n\nTwo.\n\nThree.", chunk);
    }

    [Fact]
    public void A_bullet_list_stays_together()
    {
        const string list = "- first point\n- second point\n- third point";

        var chunks = LessonChunker.Chunk($"Intro line.\n\n{list}");

        Assert.Contains(list, Assert.Single(chunks));
    }

    [Fact]
    public void Long_content_is_split_into_bounded_chunks_without_losing_text()
    {
        var paragraphs = Enumerable.Range(1, 12).Select(i => $"Paragraph {i}: " + new string('x', 150)).ToList();

        var chunks = LessonChunker.Chunk(string.Join("\n\n", paragraphs));

        Assert.True(chunks.Count > 1);
        Assert.All(chunks, c => Assert.InRange(c.Length, 1, LessonChunker.MaxChunkLength));
        Assert.All(paragraphs, p => Assert.Contains(chunks, c => c.Contains(p)));
    }

    [Fact]
    public void An_oversized_block_is_split_on_line_boundaries()
    {
        var lines = Enumerable.Range(1, 30).Select(i => $"- item {i} " + new string('y', 80)).ToList();

        var chunks = LessonChunker.Chunk(string.Join("\n", lines));

        Assert.True(chunks.Count > 1);
        Assert.All(chunks, c => Assert.InRange(c.Length, 1, LessonChunker.MaxChunkLength));
        Assert.Equal(lines, chunks.SelectMany(c => c.Split('\n')));
    }

    [Fact]
    public void Windows_line_endings_are_handled()
    {
        var chunks = LessonChunker.Chunk("One.\r\n\r\nTwo.");

        Assert.Equal("One.\n\nTwo.", Assert.Single(chunks));
    }
}
