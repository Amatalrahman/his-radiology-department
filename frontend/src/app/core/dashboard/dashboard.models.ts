export interface CountBy { key: string; count: number; }

export interface DashboardStats {
  totals: { patients: number; doctors: number; appointmentsToday: number; pendingExams: number; openInquiries: number };
  appointmentsByStatus: CountBy[];
  /** key = 'yyyy-MM' (Cairo month), oldest first, zero-filled. */
  completedVisitsByMonth: CountBy[];
  examsByStatus: CountBy[];
  examsByModality: CountBy[];
  generatedAtUtc: string;
}

export interface DashboardQuery { from?: string; to?: string; }
