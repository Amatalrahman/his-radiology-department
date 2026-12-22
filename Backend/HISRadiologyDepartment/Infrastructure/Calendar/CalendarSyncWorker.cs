using AppCore.Options;
using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Infrastructure.Calendar;

public sealed class CalendarSyncWorker(
    IServiceScopeFactory scopes, IOptions<GoogleCalendarOptions> options,
    TimeProvider clock, ILogger<CalendarSyncWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Enabled) return;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(options.Value.PollIntervalSeconds), clock);
        do
        {
            try
            {
                List<Guid> appointments;
                await using (var scope = scopes.CreateAsyncScope())
                {
                    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                    var now = clock.GetUtcNow().UtcDateTime;
                    appointments = await db.CalendarOutbox.AsNoTracking()
                        .Where(m => m.ProcessedAtUtc == null && m.NextAttemptAtUtc <= now && m.Attempts < options.Value.MaxAttempts)
                        .Select(m => m.AppointmentId).Distinct().Take(25).ToListAsync(stoppingToken);
                }
                foreach (var id in appointments)
                {
                    await using var scope = scopes.CreateAsyncScope();
                    await scope.ServiceProvider.GetRequiredService<CalendarSyncProcessor>().ProcessAsync(id, stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                // Do not log provider response bodies, authorization codes, or token values.
                logger.LogWarning("Calendar synchronization iteration failed ({FailureType}); pending jobs will be retried.", ex.GetType().Name);
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
