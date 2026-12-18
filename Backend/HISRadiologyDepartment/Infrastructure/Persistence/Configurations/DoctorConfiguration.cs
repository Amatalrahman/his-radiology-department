using Domain.Doctors;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public class DoctorConfiguration : IEntityTypeConfiguration<Doctor>
{
    public void Configure(EntityTypeBuilder<Doctor> builder)
    {
        builder.ToTable("Doctors");

        builder.HasKey(d => d.Id);
        builder.Property(d => d.Id).ValueGeneratedNever();   // ids are Guid v7 made in code

        builder.Property(d => d.FullName).IsRequired().HasMaxLength(200);
        builder.Property(d => d.Specialty).IsRequired().HasMaxLength(200);
        builder.Property(d => d.Bio).IsRequired().HasMaxLength(2000);
        builder.Property(d => d.Email).HasMaxLength(256);
        builder.Property(d => d.PhotoStorageKey);
        builder.Property(d => d.CreatedAtUtc).IsRequired();

        builder.HasIndex(d => d.ApplicationUserId).IsUnique();  // one account per doctor
        builder.HasIndex(d => d.Email).IsUnique();              // no duplicate doctor emails
    }
}