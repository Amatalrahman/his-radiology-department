import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { DoctorSchedule, DoctorTimeOff, TimeOffInput, WorkingHoursInput } from './scheduling.models';

@Injectable({ providedIn: 'root' })
export class DoctorSchedulingService {
  private readonly http = inject(HttpClient);
  private base(id: string) { return `${environment.apiBaseUrl}/doctors/${encodeURIComponent(id)}`; }

  workingHours(id: string) { return this.http.get<DoctorSchedule>(`${this.base(id)}/working-hours`); }
  replaceWorkingHours(id: string, hours: WorkingHoursInput[]) {
    return this.http.put<DoctorSchedule>(`${this.base(id)}/working-hours`, { hours });
  }
  timeOff(id: string) { return this.http.get<DoctorTimeOff[]>(`${this.base(id)}/time-off`); }
  addTimeOff(id: string, input: TimeOffInput) { return this.http.post<DoctorTimeOff>(`${this.base(id)}/time-off`, input); }
  deleteTimeOff(id: string, timeOffId: string) { return this.http.delete<void>(`${this.base(id)}/time-off/${encodeURIComponent(timeOffId)}`); }
}
