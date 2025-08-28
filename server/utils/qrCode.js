const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');

/**
 * Generate QR code for attendance session
 * @param {Object} sessionData - Session data for QR code
 * @returns {Promise<string>} Base64 encoded QR code image
 */
const generateAttendanceQR = async (sessionData) => {
  try {
    const qrData = {
      type: 'attendance',
      sessionId: sessionData.sessionId || uuidv4(),
      subjectId: sessionData.subjectId,
      subjectName: sessionData.subjectName,
      teacherId: sessionData.teacherId,
      timestamp: new Date().toISOString(),
      validUntil: sessionData.validUntil,
      location: sessionData.location || null,
      settings: sessionData.settings || {}
    };

    // Generate QR code with high error correction level
    const qrCodeOptions = {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      quality: 0.92,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      },
      width: 300
    };

    const qrString = JSON.stringify(qrData);
    const qrCodeDataURL = await QRCode.toDataURL(qrString, qrCodeOptions);
    
    return {
      qrCode: qrCodeDataURL,
      sessionId: qrData.sessionId,
      data: qrData
    };
  } catch (error) {
    throw new Error(`QR code generation failed: ${error.message}`);
  }
};

/**
 * Generate simple text QR code
 * @param {string} text - Text to encode
 * @param {Object} options - QR code options
 * @returns {Promise<string>} Base64 encoded QR code image
 */
const generateTextQR = async (text, options = {}) => {
  try {
    const defaultOptions = {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 2,
      width: 200,
      ...options
    };

    return await QRCode.toDataURL(text, defaultOptions);
  } catch (error) {
    throw new Error(`Text QR code generation failed: ${error.message}`);
  }
};

/**
 * Parse QR code data
 * @param {string} qrString - QR code string data
 * @returns {Object} Parsed QR code data
 */
const parseQRData = (qrString) => {
  try {
    const data = JSON.parse(qrString);
    
    // Validate QR code structure
    if (!data.type || !data.sessionId) {
      throw new Error('Invalid QR code format');
    }

    // Check if QR code is expired
    if (data.validUntil && new Date(data.validUntil) < new Date()) {
      throw new Error('QR code has expired');
    }

    return data;
  } catch (error) {
    if (error.message.includes('Unexpected token')) {
      throw new Error('Invalid QR code format');
    }
    throw error;
  }
};

/**
 * Validate attendance QR code
 * @param {Object} qrData - Parsed QR code data
 * @returns {boolean} Validation result
 */
const validateAttendanceQR = (qrData) => {
  const requiredFields = ['type', 'sessionId', 'subjectId', 'teacherId', 'timestamp'];
  
  for (const field of requiredFields) {
    if (!qrData[field]) {
      throw new Error(`Missing required field: ${field}`);
    }
  }

  if (qrData.type !== 'attendance') {
    throw new Error('Invalid QR code type');
  }

  // Check timestamp (QR code should not be older than 24 hours)
  const qrTimestamp = new Date(qrData.timestamp);
  const now = new Date();
  const hoursDiff = (now - qrTimestamp) / (1000 * 60 * 60);
  
  if (hoursDiff > 24) {
    throw new Error('QR code is too old');
  }

  return true;
};

/**
 * Generate unique session ID
 * @returns {string} Unique session ID
 */
const generateSessionId = () => {
  return uuidv4();
};

/**
 * Calculate QR code expiry time
 * @param {number} durationMinutes - Duration in minutes
 * @returns {Date} Expiry date
 */
const calculateExpiryTime = (durationMinutes = 15) => {
  return new Date(Date.now() + durationMinutes * 60 * 1000);
};

/**
 * Generate QR code for student profile
 * @param {Object} studentData - Student information
 * @returns {Promise<string>} Base64 encoded QR code
 */
const generateStudentQR = async (studentData) => {
  try {
    const qrData = {
      type: 'student',
      studentId: studentData.studentId,
      name: studentData.name,
      email: studentData.email,
      department: studentData.department,
      semester: studentData.semester,
      generated: new Date().toISOString()
    };

    const qrCodeOptions = {
      errorCorrectionLevel: 'M',
      type: 'image/png',
      quality: 0.92,
      margin: 2,
      width: 250
    };

    return await QRCode.toDataURL(JSON.stringify(qrData), qrCodeOptions);
  } catch (error) {
    throw new Error(`Student QR code generation failed: ${error.message}`);
  }
};

/**
 * Generate bulk QR codes
 * @param {Array} dataArray - Array of data objects
 * @param {string} type - Type of QR codes
 * @returns {Promise<Array>} Array of generated QR codes
 */
const generateBulkQR = async (dataArray, type = 'text') => {
  try {
    const qrPromises = dataArray.map(async (data, index) => {
      try {
        let qrCode;
        
        if (type === 'attendance') {
          const result = await generateAttendanceQR(data);
          qrCode = result.qrCode;
        } else if (type === 'student') {
          qrCode = await generateStudentQR(data);
        } else {
          qrCode = await generateTextQR(JSON.stringify(data));
        }

        return {
          index,
          data,
          qrCode,
          success: true
        };
      } catch (error) {
        return {
          index,
          data,
          error: error.message,
          success: false
        };
      }
    });

    return await Promise.all(qrPromises);
  } catch (error) {
    throw new Error(`Bulk QR code generation failed: ${error.message}`);
  }
};

module.exports = {
  generateAttendanceQR,
  generateTextQR,
  parseQRData,
  validateAttendanceQR,
  generateSessionId,
  calculateExpiryTime,
  generateStudentQR,
  generateBulkQR
};
