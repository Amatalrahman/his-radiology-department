using Domain.Doctors;
using Domain.Appointments;
using Domain.Exams;
using Domain.Identity;
using Domain.Patients;
using Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Persistence
{
    public class ApplicationDbContext : DbContext
    {
        public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
        {
        }

        public DbSet<Patient> Patients => Set<Patient>();
        public DbSet<Doctor> Doctors => Set<Doctor>();
        public DbSet<Appointment> Appointments => Set<Appointment>();
        public DbSet<Domain.Contact_Message.ContactMessage> ContactMessages => Set<Domain.Contact_Message.ContactMessage>();
        public DbSet<AppointmentHistory> AppointmentHistory => Set<AppointmentHistory>();
        public DbSet<DoctorWorkingHours> DoctorWorkingHours => Set<DoctorWorkingHours>();
        public DbSet<DoctorTimeOff> DoctorTimeOff => Set<DoctorTimeOff>();
        public DbSet<AppointmentCalendarSync> AppointmentCalendarSync => Set<AppointmentCalendarSync>();
        public DbSet<CalendarOutboxMessage> CalendarOutbox => Set<CalendarOutboxMessage>();
        public DbSet<GoogleCalendarConnection> GoogleCalendarConnections => Set<GoogleCalendarConnection>();
        public DbSet<GoogleCalendarAuthorization> GoogleCalendarAuthorizations => Set<GoogleCalendarAuthorization>();
        public DbSet<PatientMedicalHistoryEntry> PatientMedicalHistory => Set<PatientMedicalHistoryEntry>();
        public DbSet<RadiologyExam> RadiologyExams => Set<RadiologyExam>();
        public DbSet<ExamReport> ExamReports => Set<ExamReport>();
        public DbSet<ExamStatusHistory> ExamStatusHistory => Set<ExamStatusHistory>();
        
        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            builder.ApplyConfigurationsFromAssembly(
                typeof(ApplicationDbContext).Assembly,
                type => type.Namespace == "Infrastructure.Persistence.Configurations");
        }
    }
}
