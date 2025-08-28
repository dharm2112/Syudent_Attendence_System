// User related types
export interface User {
  _id: string;
  name: string;
  email: string;
  role: 'student' | 'teacher' | 'admin';
  studentId?: string;
  department?: string;
  semester?: number;
  isActive: boolean;
  profileImage?: string;
  createdAt: string;
  updatedAt: string;
}

// Authentication related types
export interface AuthResponse {
  success: boolean;
  message: string;
  data: {
    token: string;
    user: User;
  };
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  role?: 'student' | 'teacher' | 'admin';
  studentId?: string;
  department?: string;
  semester?: number;
}

// Attendance related types
export interface Attendance {
  _id: string;
  student: {
    _id: string;
    name: string;
    email: string;
    studentId: string;
  };
  subject: string;
  teacher: {
    _id: string;
    name: string;
    email: string;
  };
  date: string;
  time: string;
  status: 'present' | 'absent' | 'late';
  location?: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
  };
  markedBy: 'student' | 'teacher' | 'system';
  method: 'qr_code' | 'manual' | 'geolocation' | 'biometric';
  notes?: string;
  semester: number;
  academicYear: string;
  classSession: {
    startTime: string;
    endTime: string;
    room?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceMarkData {
  subject: string;
  status?: 'present' | 'absent' | 'late';
  location?: {
    coordinates: [number, number];
  };
  method?: 'qr_code' | 'manual' | 'geolocation' | 'biometric';
  notes?: string;
  semester: number;
  academicYear: string;
  classSession: {
    startTime: string;
    endTime: string;
    room?: string;
  };
}

export interface AttendanceSummary {
  _id: string;
  subject: string;
  totalClasses: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  attendancePercentage: number;
}

export interface AttendanceResponse {
  success: boolean;
  data: {
    attendance: Attendance[];
    summary: AttendanceSummary[];
    pagination?: {
      currentPage: number;
      totalPages: number;
      totalRecords: number;
      hasNextPage: boolean;
      hasPrevPage: boolean;
    };
  };
}

// API Response types
export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  errors?: string[];
}

// Context types
export interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
  loading: boolean;
  error: string | null;
}

// Component props types
export interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: 'student' | 'teacher' | 'admin';
}

export interface DashboardStats {
  totalClasses: number;
  presentClasses: number;
  absentClasses: number;
  attendancePercentage: number;
  recentAttendance: Attendance[];
}

// Form types
export interface AttendanceFormData {
  subject: string;
  semester: number;
  academicYear: string;
  startTime: string;
  endTime: string;
  room?: string;
  method?: 'manual' | 'qr_code' | 'geolocation';
  notes?: string;
}

// Filter types
export interface AttendanceFilters {
  subject?: string;
  startDate?: string;
  endDate?: string;
  status?: 'present' | 'absent' | 'late';
  page?: number;
  limit?: number;
}
