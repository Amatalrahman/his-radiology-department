using Domain.Exams;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class ExamStatusHistoryConfiguration : IEntityTypeConfiguration<ExamStatusHistory>
{
    public void Configure(EntityTypeBuilder<ExamStatusHistory> builder)
    {
        builder.ToTable("ExamStatusHistory");

        builder.HasKey(h => h.Id);
        builder.Property(h => h.Id).ValueGeneratedNever();

        builder.Property(h => h.ExamId).IsRequired();

        builder.Property(h => h.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(h => h.ChangedAtUtc).IsRequired();
        builder.Property(h => h.ChangedByUserId).IsRequired();
        builder.Property(h => h.Note).HasMaxLength(500);

        builder.HasOne(h => h.Exam)
            .WithMany(e => e.StatusHistory)
            .HasForeignKey(h => h.ExamId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(h => new { h.ExamId, h.ChangedAtUtc });
    }
}
