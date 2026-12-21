using Domain.Patients;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class PatientMedicalHistoryEntryConfiguration : IEntityTypeConfiguration<PatientMedicalHistoryEntry>
{
    public void Configure(EntityTypeBuilder<PatientMedicalHistoryEntry> builder)
    {
        builder.ToTable("PatientMedicalHistory");

        builder.HasKey(e => e.Id);
        builder.Property(e => e.Id).ValueGeneratedNever();

        builder.Property(e => e.EntryDate).IsRequired();
        builder.Property(e => e.Title).IsRequired().HasMaxLength(200);
        builder.Property(e => e.Notes).HasMaxLength(2000);
        builder.Property(e => e.CreatedAtUtc).IsRequired();

        // same database, so a real foreign key (no navigation properties on either side)
        builder.HasOne<Patient>()
               .WithMany()
               .HasForeignKey(e => e.PatientId)
               .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(e => new { e.PatientId, e.EntryDate });
    }
}