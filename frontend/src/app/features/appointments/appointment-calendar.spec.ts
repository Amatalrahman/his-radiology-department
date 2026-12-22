import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { AuthService } from '../../core/auth/auth.service';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { AppointmentCalendar } from './appointment-calendar';

describe('Appointment calendar paging', () => {
  it('loads all week pages without exceeding the backend limit of 100', () => {
    const list = vi.fn((query: { page: number }) => of({
      page: query.page, pageSize: 100, totalCount: 101, totalPages: 2, items: [],
    }));
    TestBed.configureTestingModule({ imports: [AppointmentCalendar], providers: [
      provideRouter([]),
      { provide: AppointmentsService, useValue: { list } },
      { provide: DoctorsService, useValue: { list: () => of([]) } },
      { provide: AuthService, useValue: { user: () => ({ id: 'staff', role: 'Staff' }), can: () => true } },
    ] });
    const fixture = TestBed.createComponent(AppointmentCalendar); fixture.detectChanges();
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls.map(([query]) => query)).toEqual([
      expect.objectContaining({ page: 1, pageSize: 100 }),
      expect.objectContaining({ page: 2, pageSize: 100 }),
    ]);
    fixture.destroy();
  });
});
