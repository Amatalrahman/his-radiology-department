using Domain.Appointments;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Persistence.Configurations;

public sealed class AppointmentHistoryConfiguration : IEntityTypeConfiguration<AppointmentHistory>
{
    public void Configure(EntityTypeBuilder<AppointmentHistory> builder)
    {
        builder.ToTable("AppointmentHistory");
        builder.HasKey(h => h.Id);
        builder.Property(h => h.Id).ValueGeneratedNever();
        builder.Property(h => h.Note).HasMaxLength(500);
        builder.HasOne(h => h.Appointment).WithMany(a => a.StatusHistory).HasForeignKey(h => h.AppointmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(h => new { h.AppointmentId, h.ChangedAtUtc });
    }
}

public sealed class DoctorWorkingHoursConfiguration : IEntityTypeConfiguration<DoctorWorkingHours>
{
    public void Configure(EntityTypeBuilder<DoctorWorkingHours> builder)
    {
        builder.ToTable("DoctorWorkingHours");
        builder.HasKey(h => h.Id);
        builder.Property(h => h.Id).ValueGeneratedNever();
        builder.HasOne(h => h.Doctor).WithMany().HasForeignKey(h => h.DoctorId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(h => new { h.DoctorId, h.DayOfWeek });
    }
}

public sealed class DoctorTimeOffConfiguration : IEntityTypeConfiguration<DoctorTimeOff>
{
    public void Configure(EntityTypeBuilder<DoctorTimeOff> builder)
    {
        builder.ToTable("DoctorTimeOff");
        builder.HasKey(t => t.Id);
        builder.Property(t => t.Id).ValueGeneratedNever();
        builder.Property(t => t.Reason).HasMaxLength(500);
        builder.HasOne(t => t.Doctor).WithMany().HasForeignKey(t => t.DoctorId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(t => new { t.DoctorId, t.StartUtc });
    }
}

public sealed class AppointmentCalendarSyncConfiguration : IEntityTypeConfiguration<AppointmentCalendarSync>
{
    public void Configure(EntityTypeBuilder<AppointmentCalendarSync> builder)
    {
        builder.ToTable("AppointmentCalendarSync");
        builder.HasKey(s => s.Id);
        builder.Property(s => s.Id).ValueGeneratedNever();
        builder.Property(s => s.EventId).HasMaxLength(128);
        builder.Property(s => s.EventUrl).HasMaxLength(2048);
        builder.Property(s => s.Error).HasMaxLength(500);
        builder.HasOne(s => s.Appointment).WithOne(a => a.CalendarSync).HasForeignKey<AppointmentCalendarSync>(s => s.AppointmentId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class CalendarOutboxMessageConfiguration : IEntityTypeConfiguration<CalendarOutboxMessage>
{
    public void Configure(EntityTypeBuilder<CalendarOutboxMessage> builder)
    {
        builder.ToTable("CalendarOutbox");
        builder.HasKey(m => m.Id);
        builder.Property(m => m.Id).ValueGeneratedNever();
        builder.Property(m => m.Error).HasMaxLength(500);
        builder.HasOne(m => m.Appointment).WithMany().HasForeignKey(m => m.AppointmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(m => new { m.ProcessedAtUtc, m.NextAttemptAtUtc });
        builder.HasIndex(m => new { m.AppointmentId, m.Revision });
    }
}

public sealed class GoogleCalendarConnectionConfiguration : IEntityTypeConfiguration<GoogleCalendarConnection>
{
    public void Configure(EntityTypeBuilder<GoogleCalendarConnection> builder)
    {
        builder.ToTable("GoogleCalendarConnections");
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).ValueGeneratedNever();
        builder.Property(c => c.CalendarId).HasMaxLength(1024);
        builder.HasIndex(c => c.DoctorId).IsUnique();
        builder.HasOne(c => c.Doctor).WithMany().HasForeignKey(c => c.DoctorId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class GoogleCalendarAuthorizationConfiguration : IEntityTypeConfiguration<GoogleCalendarAuthorization>
{
    public void Configure(EntityTypeBuilder<GoogleCalendarAuthorization> builder)
    {
        builder.ToTable("GoogleCalendarAuthorizations");
        builder.HasKey(a => a.Id);
        builder.Property(a => a.Id).ValueGeneratedNever();
        builder.Property(a => a.StateDigest).HasMaxLength(64);
        builder.Property(a => a.ConsumedAtUtc).IsConcurrencyToken();
        builder.HasIndex(a => a.StateDigest).IsUnique();
        builder.HasIndex(a => a.ExpiresAtUtc);
        builder.HasOne(a => a.Doctor).WithMany().HasForeignKey(a => a.DoctorId).OnDelete(DeleteBehavior.Cascade);
    }
}
