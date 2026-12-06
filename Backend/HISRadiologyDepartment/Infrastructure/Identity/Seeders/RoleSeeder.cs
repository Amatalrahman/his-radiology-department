using Domain.Constants;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace Infrastructure.Identity.Seeders;

public static class RoleSeeder
{
    public static async Task SeedRolesAsync(this IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();

        foreach (var role in Roles.All)
        {
            if (await roleManager.RoleExistsAsync(role))
                continue;

            var result = await roleManager.CreateAsync(
                new IdentityRole<Guid>
                {
                    Id = Guid.CreateVersion7(),
                    Name = role
                });

            if (!result.Succeeded)
            {
                throw new InvalidOperationException(
                    $"Failed to seed role {role}: " +
                    string.Join(", ", result.Errors.Select(e => e.Description)));
            }
        }
    }
}