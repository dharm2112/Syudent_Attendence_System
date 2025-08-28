import axios, { AxiosResponse } from 'axios';
import {
  AuthResponse,
  LoginCredentials,
  RegisterData,
  ApiResponse,
  AttendanceResponse,
  AttendanceMarkData,
  Attendance,
  User
} from '../types';

// Create axios instance with base configuration
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors globally
api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  (error) => {
    // Handle 401 errors by clearing token and redirecting to login
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    // Extract error message from response
    const errorMessage = error.response?.data?.message || 
                        error.response?.data?.errors?.[0] || 
                        error.message || 
                        'An unexpected error occurred';

    return Promise.reject(new Error(errorMessage));
  }
);

// Authentication API calls
export const authAPI = {
  // Login user
  login: async (credentials: LoginCredentials): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/auth/login', credentials);
    return response.data;
  },

  // Register user
  register: async (userData: RegisterData): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/auth/register', userData);
    return response.data;
  },

  // Get user profile
  getProfile: async (): Promise<ApiResponse<{ user: User }>> => {
    const response = await api.get<ApiResponse<{ user: User }>>('/auth/profile');
    return response.data;
  },

  // Update user profile
  updateProfile: async (userData: Partial<User>): Promise<ApiResponse<{ user: User }>> => {
    const response = await api.put<ApiResponse<{ user: User }>>('/auth/profile', userData);
    return response.data;
  },

  // Change password
  changePassword: async (passwordData: { currentPassword: string; newPassword: string }): Promise<ApiResponse> => {
    const response = await api.post<ApiResponse>('/auth/change-password', passwordData);
    return response.data;
  },
};

// Attendance API calls
export const attendanceAPI = {
  // Mark attendance
  markAttendance: async (attendanceData: AttendanceMarkData): Promise<ApiResponse<Attendance>> => {
    const response = await api.post<ApiResponse<Attendance>>('/attendance/mark', attendanceData);
    return response.data;
  },

  // Get my attendance records
  getMyAttendance: async (filters?: {
    subject?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }): Promise<AttendanceResponse> => {
    const params = new URLSearchParams();
    if (filters?.subject) params.append('subject', filters.subject);
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());

    const response = await api.get<AttendanceResponse>(`/attendance/my-attendance?${params.toString()}`);
    return response.data;
  },

  // Get student attendance (for teachers/admins)
  getStudentAttendance: async (
    studentId: string,
    filters?: {
      subject?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      limit?: number;
    }
  ): Promise<AttendanceResponse> => {
    const params = new URLSearchParams();
    if (filters?.subject) params.append('subject', filters.subject);
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    if (filters?.page) params.append('page', filters.page.toString());
    if (filters?.limit) params.append('limit', filters.limit.toString());

    const response = await api.get<AttendanceResponse>(`/attendance/student/${studentId}?${params.toString()}`);
    return response.data;
  },

  // Get class report (for teachers/admins)
  getClassReport: async (filters: {
    subject: string;
    date?: string;
    semester?: number;
    academicYear?: string;
  }): Promise<ApiResponse<{
    attendance: Attendance[];
    summary: {
      present: number;
      absent: number;
      late: number;
      total: number;
    };
    query: any;
  }>> => {
    const params = new URLSearchParams();
    params.append('subject', filters.subject);
    if (filters.date) params.append('date', filters.date);
    if (filters.semester) params.append('semester', filters.semester.toString());
    if (filters.academicYear) params.append('academicYear', filters.academicYear);

    const response = await api.get(`/attendance/class-report?${params.toString()}`);
    return response.data;
  },

  // Update attendance record (for teachers/admins)
  updateAttendance: async (
    attendanceId: string,
    updateData: { status?: string; notes?: string }
  ): Promise<ApiResponse<Attendance>> => {
    const response = await api.put<ApiResponse<Attendance>>(`/attendance/${attendanceId}`, updateData);
    return response.data;
  },

  // Delete attendance record (for admins)
  deleteAttendance: async (attendanceId: string): Promise<ApiResponse> => {
    const response = await api.delete<ApiResponse>(`/attendance/${attendanceId}`);
    return response.data;
  },
};

// Utility functions
export const utils = {
  // Test API connection
  healthCheck: async (): Promise<ApiResponse> => {
    const response = await api.get('/health');
    return response.data;
  },

  // Get API documentation
  getApiDocs: async (): Promise<any> => {
    const response = await api.get('/');
    return response.data;
  },
};

// Export the configured axios instance for custom requests
export default api;
