using Domain.Exams;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class ExamReportConfiguration : IEntityTypeConfiguration<ExamReport>
{
    public void Configure(EntityTypeBuilder<ExamReport> builder)
    {
        builder.ToTable("ExamReports");

        builder.HasKey(r => r.Id);
        builder.Property(r => r.Id).ValueGeneratedNever();

        builder.Property(r => r.ExamId).IsRequired();

        builder.Property(r => r.Findings)
            .IsRequired()
            .HasMaxLength(8000);

        builder.Property(r => r.Impression)
            .IsRequired()
            .HasMaxLength(4000);

        builder.Property(r => r.Outcome)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(r => r.FollowUpRecommended).IsRequired();
        builder.Property(r => r.FollowUpRecommendation).HasMaxLength(500);
        builder.Property(r => r.FollowUpInDays);

        builder.Property(r => r.AuthorId).IsRequired();
        builder.Property(r => r.UpdatedAtUtc).IsRequired();
        builder.Property(r => r.FinalizedAtUtc);

        builder.HasOne(r => r.Exam)
            .WithOne(e => e.Report)
            .HasForeignKey<ExamReport>(r => r.ExamId)
            .OnDelete(DeleteBehavior.Restrict);

        // Enforce strictly one report per examination at the database level.
        builder.HasIndex(r => r.ExamId).IsUnique();
        builder.HasIndex(r => r.AuthorId);
    }
}
