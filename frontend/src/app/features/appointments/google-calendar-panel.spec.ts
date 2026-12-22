import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GoogleCalendarService } from '../../core/appointments/google-calendar.service';
import { GoogleCalendarPanel } from './google-calendar-panel';

describe('Doctor Google Calendar connection', () => {
  let api: { status: ReturnType<typeof vi.fn>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      status: vi.fn(() => of({ enabled: true, connected: false, requiresReconnection: false })),
      connect: vi.fn(() => of({ authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=test-state' })),
      disconnect: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({ imports: [GoogleCalendarPanel], providers: [{ provide: GoogleCalendarService, useValue: api }] });
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.useRealTimers(); });

  it('opens a server-provided Google authorization link and polls until connected', async () => {
    const fixture = TestBed.createComponent(GoogleCalendarPanel); fixture.detectChanges();
    const connect = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.includes('Connect Google')) as HTMLButtonElement;
    connect.click(); fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toContain('https://accounts.google.com/');
    expect(link.target).toBe('_blank'); expect(link.rel).toContain('noopener');
    api.status.mockReturnValue(of({ enabled: true, connected: true, requiresReconnection: false }));
    await vi.advanceTimersByTimeAsync(2000); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your Google Calendar is connected.');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(api.status).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(20000); fixture.detectChanges();
    expect(api.status).toHaveBeenCalledTimes(2);
  });

  it('rejects an authorization URL outside Google', () => {
    api.connect.mockReturnValue(of({ authorizationUrl: 'https://example.com/untrusted' }));
    const fixture = TestBed.createComponent(GoogleCalendarPanel); fixture.detectChanges();
    const connect = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.includes('Connect Google')) as HTMLButtonElement;
    connect.click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('connection could not be started');
  });

  it('disconnects the current doctor and updates the displayed status', () => {
    api.status.mockReturnValue(of({ enabled: true, connected: true, requiresReconnection: false }));
    const fixture = TestBed.createComponent(GoogleCalendarPanel); fixture.detectChanges();
    const disconnect = [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent === 'Disconnect') as HTMLButtonElement;
    disconnect.click(); fixture.detectChanges();
    expect(api.disconnect).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Connect your Google account');
  });
});
