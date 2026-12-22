import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DashboardQuery, DashboardStats } from './dashboard.models';

/** Administrator statistics, combined from the API's `count` endpoints. */
@Injectable()
export abstract class DashboardService {
  abstract stats(q: DashboardQuery): Observable<DashboardStats>;
}
