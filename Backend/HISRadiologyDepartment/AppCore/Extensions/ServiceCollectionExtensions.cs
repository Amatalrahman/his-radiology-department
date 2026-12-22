using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
using AppCore.Options;
using AppCore.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using System.Text;

namespace AppCore.Extensions
{
    public static class ServiceCollectionExtensions
    {
        public static IServiceCollection AddApplication(this IServiceCollection services)
        {
            services.AddScoped<IPatientService, PatientService>();
            services.AddScoped<IContactMessageService, ContactMessageService>();
            services.AddScoped<IRadiologyScansService, RadiologyScansService>();
            services.AddScoped<IScanRenderingService, ScanRenderingService>();
            services.AddScoped<IRadiologyExamService, RadiologyExamService>();
            services.AddSingleton(TimeProvider.System);
            services.AddOptions<AppointmentOptions>();
            services.AddOptions<GoogleCalendarOptions>();
            services.AddScoped<AppointmentAccess>();
            services.AddScoped<AppointmentCalendarQueue>();
            services.AddScoped<IDoctorAvailabilityService, DoctorAvailabilityService>();
            services.AddScoped<IAppointmentService, AppointmentService>();
            return services;
        }

        public static IServiceCollection AddJwtAuthentication(this IServiceCollection services, IConfiguration configuration)
        {
            var section = configuration.GetSection(JWTOptions.SectionName);
            services.Configure<JWTOptions>(section);

            services.AddScoped<IJwtTokenService, JwtTokenService>();

            var jwt = section.Get<JWTOptions>()
                ?? throw new InvalidOperationException("Jwt settings are missing.");

            services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
                .AddJwtBearer(options =>
                {
                    options.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuer = true,
                        ValidIssuer = jwt.Issuer,
                        ValidateAudience = true,
                        ValidAudience = jwt.Audience,
                        ValidateIssuerSigningKey = true,
                        IssuerSigningKey = new SymmetricSecurityKey(
                            Encoding.UTF8.GetBytes(jwt.SecretKey)),
                        ValidateLifetime = true,
                        ClockSkew = TimeSpan.Zero
                    };
                });

            services.AddAuthorization();

            return services;
        }
    }
}
