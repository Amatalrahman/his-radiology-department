using Domain.Patients;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class PatientConfiguration : IEntityTypeConfiguration<Patient>
{
    public void Configure(EntityTypeBuilder<Patient> builder)
    {
        builder.ToTable("Patients");

        // Primary Key
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Id).ValueGeneratedNever();

        // Properties
        builder.Property(p => p.FullName).IsRequired().HasMaxLength(200);

        builder.Property(p => p.DateOfBirth).IsRequired();

        builder.Property(p => p.Gender).IsRequired();

        builder.Property(p => p.Email).HasMaxLength(256);

        builder.Property(p => p.PhoneNumber).IsRequired().HasMaxLength(20);

        builder.Property(p => p.Address).HasMaxLength(500);

        builder.Property(p => p.PhotoStorageKey);

        builder.Property(p => p.CreatedAtUtc).IsRequired();

        builder.HasIndex(p => p.ApplicationUserId).IsUnique();

        builder.HasIndex(p => p.CreatedByUserId);
    }
}