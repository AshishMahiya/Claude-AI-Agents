using System.Text;

namespace StudyHub.Api.Tutor;

/// <summary>
/// Splits a lesson body into retrieval chunks. Blocks are separated by blank lines, so a bullet
/// list stays together. Tiny blocks are merged forward so a chunk is rarely a single short line,
/// and oversized blocks are split on line boundaries.
/// </summary>
public static class LessonChunker
{
    public const int MinChunkLength = 200;
    public const int MaxChunkLength = 900;

    public static IReadOnlyList<string> Chunk(string markdown)
    {
        var blocks = markdown.Replace("\r\n", "\n")
            .Split("\n\n", StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .SelectMany(SplitOversized)
            .ToList();

        var chunks = new List<string>();
        var pending = new StringBuilder();

        foreach (var block in blocks)
        {
            if (pending.Length > 0 && pending.Length + block.Length + 2 > MaxChunkLength)
                Flush();

            if (pending.Length > 0) pending.Append("\n\n");
            pending.Append(block);

            if (pending.Length >= MinChunkLength)
                Flush();
        }

        Flush();
        return chunks;

        void Flush()
        {
            if (pending.Length == 0) return;
            chunks.Add(pending.ToString());
            pending.Clear();
        }
    }

    private static IEnumerable<string> SplitOversized(string block)
    {
        if (block.Length <= MaxChunkLength)
        {
            yield return block;
            yield break;
        }

        var current = new StringBuilder();
        foreach (var line in block.Split('\n'))
        {
            if (current.Length > 0 && current.Length + line.Length + 1 > MaxChunkLength)
            {
                yield return current.ToString();
                current.Clear();
            }

            if (current.Length > 0) current.Append('\n');
            current.Append(line);
        }

        if (current.Length > 0) yield return current.ToString();
    }
}
