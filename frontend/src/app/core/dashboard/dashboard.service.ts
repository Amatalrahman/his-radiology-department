import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DashboardQuery, DashboardStats } from './dashboard.models';

/** GET /api/dashboard/stats (Administrator only). */
@Injectable()
export abstract class DashboardService {
  abstract stats(q: DashboardQuery): Observable<DashboardStats>;
}
