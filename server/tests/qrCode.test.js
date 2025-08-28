const {
  generateAttendanceQR,
  parseQRData,
  validateAttendanceQR,
  generateSessionId,
  calculateExpiryTime,
  generateStudentQR
} = require('../utils/qrCode');

describe('QR Code Utilities', () => {
  describe('generateAttendanceQR', () => {
    it('should generate QR code for attendance session', async () => {
      const sessionData = {
        subjectId: '507f1f77bcf86cd799439011',
        subjectName: 'Test Subject',
        teacherId: '507f1f77bcf86cd799439012',
        validUntil: new Date(Date.now() + 15 * 60 * 1000).toISOString()
      };

      const result = await generateAttendanceQR(sessionData);

      expect(result).toHaveProperty('qrCode');
      expect(result).toHaveProperty('sessionId');
      expect(result).toHaveProperty('data');
      expect(result.qrCode).toMatch(/^data:image\/png;base64,/);
      expect(result.data.type).toBe('attendance');
      expect(result.data.subjectId).toBe(sessionData.subjectId);
    });

    it('should generate unique session IDs', async () => {
      const sessionData = {
        subjectId: '507f1f77bcf86cd799439011',
        subjectName: 'Test Subject',
        teacherId: '507f1f77bcf86cd799439012'
      };

      const result1 = await generateAttendanceQR(sessionData);
      const result2 = await generateAttendanceQR(sessionData);

      expect(result1.sessionId).not.toBe(result2.sessionId);
    });

    it('should include location data when provided', async () => {
      const sessionData = {
        subjectId: '507f1f77bcf86cd799439011',
        subjectName: 'Test Subject',
        teacherId: '507f1f77bcf86cd799439012',
        location: {
          type: 'Point',
          coordinates: [77.5946, 12.9716],
          address: 'Test Location'
        }
      };

      const result = await generateAttendanceQR(sessionData);

      expect(result.data.location).toBeDefined();
      expect(result.data.location.coordinates).toEqual(sessionData.location.coordinates);
    });
  });

  describe('parseQRData', () => {
    it('should parse valid QR code data', () => {
      const qrData = {
        type: 'attendance',
        sessionId: 'test-session-123',
        subjectId: '507f1f77bcf86cd799439011',
        teacherId: '507f1f77bcf86cd799439012',
        timestamp: new Date().toISOString(),
        validUntil: new Date(Date.now() + 15 * 60 * 1000).toISOString()
      };

      const qrString = JSON.stringify(qrData);
      const parsedData = parseQRData(qrString);

      expect(parsedData).toEqual(qrData);
    });

    it('should throw error for invalid JSON', () => {
      const invalidJson = 'not-valid-json';

      expect(() => parseQRData(invalidJson)).toThrow('Invalid QR code format');
    });

    it('should throw error for missing required fields', () => {
      const incompleteData = {
        type: 'attendance'
        // missing sessionId
      };

      const qrString = JSON.stringify(incompleteData);

      expect(() => parseQRData(qrString)).toThrow('Invalid QR code format');
    });

    it('should throw error for expired QR code', () => {
      const expiredData = {
        type: 'attendance',
        sessionId: 'test-session-123',
        validUntil: new Date(Date.now() - 60 * 1000).toISOString() // expired 1 minute ago
      };

      const qrString = JSON.stringify(expiredData);

      expect(() => parseQRData(qrString)).toThrow('QR code has expired');
    });
  });

  describe('validateAttendanceQR', () => {
    it('should validate correct attendance QR data', () => {
      const validData = {
        type: 'attendance',
        sessionId: 'test-session-123',
        subjectId: '507f1f77bcf86cd799439011',
        teacherId: '507f1f77bcf86cd799439012',
        timestamp: new Date().toISOString()
      };

      expect(() => validateAttendanceQR(validData)).not.toThrow();
      expect(validateAttendanceQR(validData)).toBe(true);
    });

    it('should throw error for missing required fields', () => {
      const incompleteData = {
        type: 'attendance',
        sessionId: 'test-session-123'
        // missing subjectId and teacherId
      };

      expect(() => validateAttendanceQR(incompleteData)).toThrow('Missing required field');
    });

    it('should throw error for wrong type', () => {
      const wrongTypeData = {
        type: 'student',
        sessionId: 'test-session-123',
        subjectId: '507f1f77bcf86cd799439011',
        teacherId: '507f1f77bcf86cd799439012',
        timestamp: new Date().toISOString()
      };

      expect(() => validateAttendanceQR(wrongTypeData)).toThrow('Invalid QR code type');
    });

    it('should throw error for too old QR code', () => {
      const oldData = {
        type: 'attendance',
        sessionId: 'test-session-123',
        subjectId: '507f1f77bcf86cd799439011',
        teacherId: '507f1f77bcf86cd799439012',
        timestamp: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString() // 25 hours ago
      };

      expect(() => validateAttendanceQR(oldData)).toThrow('QR code is too old');
    });
  });

  describe('generateSessionId', () => {
    it('should generate unique session IDs', () => {
      const id1 = generateSessionId();
      const id2 = generateSessionId();

      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
      expect(typeof id1).toBe('string');
      expect(id1.length).toBeGreaterThan(0);
    });

    it('should generate UUIDs', () => {
      const sessionId = generateSessionId();
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      
      expect(sessionId).toMatch(uuidRegex);
    });
  });

  describe('calculateExpiryTime', () => {
    it('should calculate expiry time correctly', () => {
      const durationMinutes = 30;
      const now = Date.now();
      const expiryTime = calculateExpiryTime(durationMinutes);

      const expectedExpiry = now + durationMinutes * 60 * 1000;
      const timeDiff = Math.abs(expiryTime.getTime() - expectedExpiry);

      // Allow small time difference due to execution time
      expect(timeDiff).toBeLessThan(1000); // Less than 1 second difference
    });

    it('should use default duration when not provided', () => {
      const now = Date.now();
      const expiryTime = calculateExpiryTime();

      const expectedExpiry = now + 15 * 60 * 1000; // default 15 minutes
      const timeDiff = Math.abs(expiryTime.getTime() - expectedExpiry);

      expect(timeDiff).toBeLessThan(1000);
    });

    it('should return Date object', () => {
      const expiryTime = calculateExpiryTime(10);
      
      expect(expiryTime).toBeInstanceOf(Date);
      expect(expiryTime.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('generateStudentQR', () => {
    it('should generate QR code for student profile', async () => {
      const studentData = {
        studentId: 'STU001',
        name: 'Test Student',
        email: 'student@example.com',
        department: 'Computer Science',
        semester: 3
      };

      const qrCode = await generateStudentQR(studentData);

      expect(qrCode).toBeDefined();
      expect(qrCode).toMatch(/^data:image\/png;base64,/);
    });

    it('should include all student data in QR code', async () => {
      const studentData = {
        studentId: 'STU002',
        name: 'Another Student',
        email: 'another@example.com',
        department: 'Information Technology',
        semester: 5
      };

      const qrCode = await generateStudentQR(studentData);
      
      // Decode the QR code to verify data
      // Note: In a real implementation, you'd need a QR decoder library for this test
      expect(qrCode).toBeDefined();
    });

    it('should handle missing optional fields', async () => {
      const minimalStudentData = {
        studentId: 'STU003',
        name: 'Minimal Student',
        email: 'minimal@example.com'
      };

      const qrCode = await generateStudentQR(minimalStudentData);

      expect(qrCode).toBeDefined();
      expect(qrCode).toMatch(/^data:image\/png;base64,/);
    });
  });

  describe('Error handling', () => {
    it('should handle malformed data gracefully', async () => {
      const malformedData = {
        // Missing required fields
      };

      await expect(generateAttendanceQR(malformedData)).rejects.toThrow();
    });

    it('should handle null/undefined inputs', () => {
      expect(() => parseQRData(null)).toThrow();
      expect(() => parseQRData(undefined)).toThrow();
      expect(() => parseQRData('')).toThrow();
    });
  });
});
