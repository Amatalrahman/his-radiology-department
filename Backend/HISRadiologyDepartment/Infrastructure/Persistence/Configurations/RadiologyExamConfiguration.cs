using Domain.Exams;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class RadiologyExamConfiguration : IEntityTypeConfiguration<RadiologyExam>
{
    public void Configure(EntityTypeBuilder<RadiologyExam> builder)
    {
        builder.ToTable("RadiologyExams");

        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).ValueGeneratedNever();

        builder.Property(e => e.PatientId).IsRequired();
        builder.Property(e => e.RequestedById).IsRequired();
        builder.Property(e => e.AssignedRadiologistId);

        builder.Property(e => e.Modality)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(e => e.BodyPart)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(e => e.ClinicalIndication)
            .IsRequired()
            .HasMaxLength(1000);

        builder.Property(e => e.Priority)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(e => e.SourceAppointmentId);
        builder.HasOne(e => e.SourceAppointment)
            .WithMany()
            .HasForeignKey(e => e.SourceAppointmentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.Property(e => e.Status)
            .IsRequired()
            .HasConversion<string>()
            .HasMaxLength(32);

        builder.Property(e => e.RequestedAtUtc).IsRequired();
        builder.Property(e => e.ScheduledAtUtc);

        builder.Property(e => e.ConcurrencyStamp)
            .IsRequired()
            .IsConcurrencyToken();

        // Patient -> Examinations (1-to-many). Restrict so clinical exams are never cascade-deleted.
        builder.HasOne(e => e.Patient)
            .WithMany()
            .HasForeignKey(e => e.PatientId)
            .OnDelete(DeleteBehavior.Restrict);

        // Doctor (Radiologist) -> Assigned Examinations (optional 1-to-many).
        builder.HasOne(e => e.AssignedRadiologist)
            .WithMany()
            .HasForeignKey(e => e.AssignedRadiologistId)
            .OnDelete(DeleteBehavior.Restrict);

        // Exam -> Report (1-to-1) configured in ExamReportConfiguration.
        // Exam -> StatusHistory (1-to-many) configured in ExamStatusHistoryConfiguration.

        builder.HasIndex(e => e.PatientId);
        builder.HasIndex(e => e.RequestedById);
        builder.HasIndex(e => e.AssignedRadiologistId);
        builder.HasIndex(e => e.SourceAppointmentId);
        builder.HasIndex(e => new { e.Status, e.RequestedAtUtc });
        builder.HasIndex(e => new { e.Modality, e.Priority });
    }
}
