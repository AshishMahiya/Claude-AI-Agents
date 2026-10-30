using Microsoft.EntityFrameworkCore;

namespace StudyHub.Api.Data;

public sealed class StudyHubDbContext(DbContextOptions<StudyHubDbContext> options) : DbContext(options)
{
    public DbSet<Phase> Phases => Set<Phase>();
    public DbSet<Lesson> Lessons => Set<Lesson>();
    public DbSet<Resource> Resources => Set<Resource>();
    public DbSet<CheckpointQuestion> Questions => Set<CheckpointQuestion>();
    public DbSet<LessonProgress> Progress => Set<LessonProgress>();
    public DbSet<CheckpointAnswer> Answers => Set<CheckpointAnswer>();
    public DbSet<AppSettings> Settings => Set<AppSettings>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Phase>(e =>
        {
            e.HasIndex(p => p.Number).IsUnique();
            e.HasMany(p => p.Lessons).WithOne(l => l.Phase).HasForeignKey(l => l.PhaseId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Lesson>(e =>
        {
            e.HasIndex(l => l.Slug).IsUnique();
            e.HasMany(l => l.Resources).WithOne(r => r.Lesson).HasForeignKey(r => r.LessonId).OnDelete(DeleteBehavior.Cascade);
            e.HasMany(l => l.Questions).WithOne(q => q.Lesson).HasForeignKey(q => q.LessonId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<LessonProgress>(e =>
        {
            e.HasKey(p => p.LessonId);
            e.HasOne(p => p.Lesson).WithOne().HasForeignKey<LessonProgress>(p => p.LessonId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CheckpointAnswer>(e =>
        {
            e.HasKey(a => a.QuestionId);
            e.HasOne(a => a.Question).WithOne().HasForeignKey<CheckpointAnswer>(a => a.QuestionId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<AppSettings>(e => e.HasKey(s => s.Id));
    }
}
