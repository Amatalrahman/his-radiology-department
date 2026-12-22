import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { DashboardQuery, DashboardStats } from './dashboard.models';
import { DashboardService } from './dashboard.service';

/** No dashboard statistics route exists in the current API. */
@Injectable()
export class HttpDashboardService extends DashboardService {
  stats(_query: DashboardQuery): Observable<DashboardStats> {
    return throwError(() => ({ status: 501, error: { detail: 'Dashboard statistics are not available on this server.' } }));
  }
}
