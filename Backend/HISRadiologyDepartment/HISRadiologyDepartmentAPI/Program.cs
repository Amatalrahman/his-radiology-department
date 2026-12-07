
using AppCore.Extensions;
using Infrastructure.Extensions;
using Infrastructure.Identity.Seeders;
using Infrastructure.Auth;

namespace HISRadiologyDepartmentAPI
{
    public class Program
    {
        public static async Task Main(string[] args)
        {
            var builder = WebApplication.CreateBuilder(args);

            builder.Services.AddControllers();
            builder.Services.AddOpenApi();
            builder.Services.AddInfrastructure(builder.Configuration);
            builder.Services.AddJwtAuthentication(builder.Configuration);
            builder.Services.AddApplication();




            var app = builder.Build();
            await app.Services.SeedRolesAsync();

            // Configure the HTTP request pipeline.
            if (app.Environment.IsDevelopment())
            {
                app.MapOpenApi();
                await app.Services.SeedAccountsAsync(app.Configuration);
            }


            app.UseHttpsRedirection();
            app.UseHttpsRedirection();

            app.UseAuthentication();
            app.UseAuthorization();


            app.MapControllers();

            app.Run();
        }
    }
}
