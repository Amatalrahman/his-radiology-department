import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { queryRecord } from '../paging';
import { DashboardQuery, DashboardStats } from './dashboard.models';
import { DashboardService } from './dashboard.service';

@Injectable()
export class HttpDashboardService extends DashboardService {
  private readonly http = inject(HttpClient);
  stats(q: DashboardQuery): Observable<DashboardStats> {
    return this.http.get<DashboardStats>(`${environment.apiBaseUrl}/dashboard/stats`, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }
}
