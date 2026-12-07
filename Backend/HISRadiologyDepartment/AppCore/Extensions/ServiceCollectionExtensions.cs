using AppCore.Interfaces.IServices;
using AppCore.Services;
using Microsoft.Extensions.DependencyInjection;

namespace AppCore.Extensions
{
    public static class ServiceCollectionExtensions
    {
        public static IServiceCollection AddApplication(
            this IServiceCollection services)
        {
            services.AddScoped<IPatientService, PatientService>();
            return services;
        }
    }
}