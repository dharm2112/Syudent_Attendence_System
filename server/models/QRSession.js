const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

// QR Session Schema Definition
const qrSessionSchema = new mongoose.Schema({
  sessionId: {
    type: String,
    unique: true,
    default: uuidv4
  },
  subject: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Subject',
    required: [true, 'Subject is required']
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Teacher is required']
  },
  title: {
    type: String,
    required: [true, 'Session title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  startTime: {
    type: Date,
    required: true,
    default: Date.now
  },
  endTime: {
    type: Date,
    required: true
  },
  validUntil: {
    type: Date,
    required: true
  },
  qrCode: {
    type: String,
    required: true
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      default: [0, 0]
    },
    address: {
      type: String,
      trim: true
    },
    room: {
      type: String,
      trim: true
    }
  },
  settings: {
    locationRequired: {
      type: Boolean,
      default: false
    },
    locationRadius: {
      type: Number,
      default: 100 // meters
    },
    allowLateEntry: {
      type: Boolean,
      default: true
    },
    lateEntryGracePeriod: {
      type: Number,
      default: 15 // minutes
    },
    maxScansPerStudent: {
      type: Number,
      default: 1
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  attendanceMarked: [{
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    scannedAt: {
      type: Date,
      default: Date.now
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0]
      }
    },
    status: {
      type: String,
      enum: ['present', 'late'],
      default: 'present'
    },
    ipAddress: {
      type: String
    },
    userAgent: {
      type: String
    }
  }],
  stats: {
    totalScans: {
      type: Number,
      default: 0
    },
    uniqueStudents: {
      type: Number,
      default: 0
    },
    presentCount: {
      type: Number,
      default: 0
    },
    lateCount: {
      type: Number,
      default: 0
    }
  }
}, {
  timestamps: true
});

// Create geospatial index for location-based queries
qrSessionSchema.index({ 'location.coordinates': '2dsphere' });

// Indexes for efficient queries
qrSessionSchema.index({ teacher: 1, createdAt: -1 });
qrSessionSchema.index({ subject: 1, createdAt: -1 });
qrSessionSchema.index({ sessionId: 1 });
qrSessionSchema.index({ validUntil: 1 });
qrSessionSchema.index({ isActive: 1 });

// Create TTL index for automatic cleanup of expired sessions
qrSessionSchema.index({ validUntil: 1 }, { expireAfterSeconds: 86400 }); // Delete 1 day after expiry

// Static method to find active session by ID
qrSessionSchema.statics.findActiveSession = function(sessionId) {
  return this.findOne({
    sessionId,
    isActive: true,
    validUntil: { $gt: new Date() }
  }).populate('subject', 'name code')
    .populate('teacher', 'name email');
};

// Static method to get teacher's sessions
qrSessionSchema.statics.getTeacherSessions = function(teacherId, options = {}) {
  const {
    page = 1,
    limit = 10,
    activeOnly = false,
    subjectId = null
  } = options;

  const query = { teacher: teacherId };
  
  if (activeOnly) {
    query.isActive = true;
    query.validUntil = { $gt: new Date() };
  }
  
  if (subjectId) {
    query.subject = subjectId;
  }

  const skip = (page - 1) * limit;

  return this.find(query)
    .populate('subject', 'name code')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
};

// Instance method to check if session is valid
qrSessionSchema.methods.isValid = function() {
  return this.isActive && this.validUntil > new Date();
};

// Instance method to check if location is within allowed radius
qrSessionSchema.methods.isLocationValid = function(studentLat, studentLon) {
  if (!this.settings.locationRequired) {
    return true;
  }

  const [sessionLon, sessionLat] = this.location.coordinates;
  
  // Calculate distance using Haversine formula
  const R = 6371e3; // Earth's radius in meters
  const φ1 = sessionLat * Math.PI / 180;
  const φ2 = studentLat * Math.PI / 180;
  const Δφ = (studentLat - sessionLat) * Math.PI / 180;
  const Δλ = (studentLon - sessionLon) * Math.PI / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) *
    Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = R * c;

  return distance <= this.settings.locationRadius;
};

// Instance method to mark attendance
qrSessionSchema.methods.markAttendance = function(studentId, location = null, metadata = {}) {
  // Check if student already scanned
  const existingAttendance = this.attendanceMarked.find(
    att => att.student.toString() === studentId.toString()
  );

  if (existingAttendance) {
    throw new Error('Attendance already marked for this session');
  }

  // Determine if student is late
  const now = new Date();
  const isLate = now > this.endTime;
  const status = isLate ? 'late' : 'present';

  // Create attendance record
  const attendanceRecord = {
    student: studentId,
    scannedAt: now,
    status,
    ipAddress: metadata.ipAddress,
    userAgent: metadata.userAgent
  };

  if (location) {
    attendanceRecord.location = {
      type: 'Point',
      coordinates: [location.longitude, location.latitude]
    };
  }

  this.attendanceMarked.push(attendanceRecord);

  // Update stats
  this.stats.totalScans += 1;
  this.stats.uniqueStudents = new Set(
    this.attendanceMarked.map(att => att.student.toString())
  ).size;

  if (status === 'present') {
    this.stats.presentCount += 1;
  } else {
    this.stats.lateCount += 1;
  }

  return this.save();
};

// Instance method to extend session validity
qrSessionSchema.methods.extendValidity = function(minutes) {
  this.validUntil = new Date(this.validUntil.getTime() + minutes * 60000);
  return this.save();
};

// Instance method to deactivate session
qrSessionSchema.methods.deactivate = function() {
  this.isActive = false;
  return this.save();
};

// Virtual for session duration
qrSessionSchema.virtual('duration').get(function() {
  return Math.ceil((this.endTime - this.startTime) / (1000 * 60)); // in minutes
});

// Virtual for remaining time
qrSessionSchema.virtual('remainingTime').get(function() {
  const now = new Date();
  if (now > this.validUntil) {
    return 0;
  }
  return Math.ceil((this.validUntil - now) / (1000 * 60)); // in minutes
});

// Virtual for session status
qrSessionSchema.virtual('sessionStatus').get(function() {
  const now = new Date();
  
  if (!this.isActive) {
    return 'inactive';
  }
  
  if (now < this.startTime) {
    return 'scheduled';
  }
  
  if (now > this.validUntil) {
    return 'expired';
  }
  
  if (now > this.endTime) {
    return 'overtime';
  }
  
  return 'active';
});

// Ensure virtual fields are serialized
qrSessionSchema.set('toJSON', {
  virtuals: true
});

module.exports = mongoose.model('QRSession', qrSessionSchema);
