using Domain.Identity;
using Domain.Patients;
using Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Domain.Doctors;

namespace Infrastructure.Persistence
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
        {
        }

        public DbSet<Patient> Patients => Set<Patient>();
        public DbSet<Doctor> Doctors => Set<Doctor>();
        public DbSet<PatientMedicalHistoryEntry> PatientMedicalHistory => Set<PatientMedicalHistoryEntry>();
        
        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            builder.ApplyConfigurationsFromAssembly(
                typeof(ApplicationDbContext).Assembly,
                type => type.Namespace == "Infrastructure.Persistence.Configurations");
        }
    }
}
