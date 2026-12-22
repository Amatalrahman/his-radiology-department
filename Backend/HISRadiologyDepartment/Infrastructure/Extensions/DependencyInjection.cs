using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using Infrastructure.Calendar;
using Infrastructure.Imaging;
using Microsoft.AspNetCore.DataProtection;
using Domain.Identity;
using Infrastructure.Identity;
using Infrastructure.Persistence;
using Infrastructure.Repositories;
using Infrastructure.Services;
using Infrastructure.Storage;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using System;
using System.Collections.Generic;
using System.Text;

namespace Infrastructure.Extensions
{
    public static class DependencyInjection
    {
        public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
        {
            services.AddOptions<AppointmentOptions>().Bind(configuration.GetSection(AppointmentOptions.SectionName))
                .Validate(o => o.SlotDurationMinutes is >= 1 and <= 1440, "Slot duration must be between 1 and 1440 minutes.")
                .Validate(o => TimeZoneInfo.TryFindSystemTimeZoneById(o.TimeZoneId, out _), "Appointments require a valid time zone.")
                .ValidateOnStart();
            services.AddOptions<GoogleCalendarOptions>().Bind(configuration.GetSection(GoogleCalendarOptions.SectionName))
                .Validate(o => o.PollIntervalSeconds >= 1 && o.MaxAttempts is >= 1 and <= 20, "Invalid calendar retry settings.")
                .Validate(o => !o.Enabled || !string.IsNullOrWhiteSpace(o.ClientId) && !string.IsNullOrWhiteSpace(o.ClientSecret)
                    && Uri.TryCreate(o.RedirectUri, UriKind.Absolute, out var uri) && (uri.Scheme == "https" || uri.IsLoopback),
                    "Enabled Google Calendar requires a client ID, secret, and HTTPS callback URI (HTTP localhost is allowed).")
                .ValidateOnStart();
            var dataProtection = services.AddDataProtection().SetApplicationName("HISRadiologyDepartment");
            var keyPath = configuration[$"{GoogleCalendarOptions.SectionName}:DataProtectionKeysPath"];
            if (!string.IsNullOrWhiteSpace(keyPath))
            {
                dataProtection.PersistKeysToFileSystem(new DirectoryInfo(keyPath));
                if (OperatingSystem.IsWindows()) dataProtection.ProtectKeysWithDpapi();
            }
            services.AddHttpClient<IGoogleCalendarClient, GoogleCalendarClient>(client => client.Timeout = TimeSpan.FromSeconds(20))
                .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
            services.AddScoped<IGoogleCalendarConnectionService, GoogleCalendarConnectionService>();
            services.AddScoped<CalendarSyncProcessor>();
            services.AddHostedService<CalendarSyncWorker>();

            // Application Database
            services.AddDbContext<ApplicationDbContext>(options =>
                options.UseNpgsql(configuration.GetConnectionString("DefaultConnection")));

            // Identity Database
            services.AddDbContext<ApplicationIdentityDbContext>(options =>
                options.UseNpgsql(configuration.GetConnectionString("IdentityConnection")));

            // ASP.NET Core Identity
            services.AddIdentityCore<ApplicationUser>(
                options =>
                {
                    options.User.RequireUniqueEmail = true;       // one account per email
                    options.Password.RequiredLength = 8;          // matches the API contract

                    options.Lockout.AllowedForNewUsers = true;
                    options.Lockout.MaxFailedAccessAttempts = 5;  // 5 wrong passwords...
                    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5); // ...locks for 5 min
                })
                .AddRoles<IdentityRole<Guid>>()
                .AddEntityFrameworkStores<ApplicationIdentityDbContext>();


            //Repositories
            services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
            services.AddScoped<IUnitOfWork, UnitOfWork>();
            services.AddScoped<IIdentityAccountService, IdentityAccountService>();
            services.AddScoped<IUserAdministrationService, UserAdministrationService>();

            //Storage
            services.AddSingleton<IPatientPhotoStorage, LocalPatientPhotoStorage>();
            services.AddScoped<IScanStorage, ScanStorage>();
            services.AddScoped<IDicomFrameRenderer, DicomFrameRenderer>();

            return services;
        }
    }
}
