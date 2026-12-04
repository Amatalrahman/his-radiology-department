export interface User {
  id: number;
  username: string;
  fullName: string;
  role: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface Patient {
  id: number;
  patientNumber: string;
  fullName: string;
  dateOfBirth: string;      // yyyy-MM-dd
  phone: string;
  email: string | null;
  address: string | null;
  photoUrl: string | null;  // relative, e.g. /uploads/patients/x.jpg
  createdAt: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}