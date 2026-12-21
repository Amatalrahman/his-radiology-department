using AppCore.Interfaces.IRepositories;
using AppCore.Interfaces.IServices;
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
            // Application Database
            services.AddDbContext<ApplicationDbContext>(options =>
                options.UseNpgsql(configuration.GetConnectionString("DefaultConnection")));

            // Identity Database
            services.AddDbContext<ApplicationIdentityDbContext>(options =>
                options.UseNpgsql(configuration.GetConnectionString("IdentityConnection")));

            // ASP.NET Core Identity
            services.AddIdentityCore<ApplicationUser>()
                .AddRoles<IdentityRole<Guid>>()
                .AddEntityFrameworkStores<ApplicationIdentityDbContext>();


            //Repositories
            services.AddScoped(typeof(IGenericRepository<>), typeof(GenericRepository<>));
            services.AddScoped<IUnitOfWork, UnitOfWork>();

            //Storage
            services.AddSingleton<IPatientPhotoStorage, LocalPatientPhotoStorage>();
            services.AddScoped<IScanStorage, ScanStorage>();

            return services;
        }
    }
}
