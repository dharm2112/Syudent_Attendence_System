const mongoose = require('mongoose');

// Attendance Schema Definition
const attendanceSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Student reference is required']
  },
  subject: {
    type: String,
    required: [true, 'Subject is required'],
    trim: true
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Teacher reference is required']
  },
  date: {
    type: Date,
    required: true,
    default: Date.now
  },
  time: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['present', 'absent', 'late'],
    default: 'present',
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
    }
  },
  markedBy: {
    type: String,
    enum: ['student', 'teacher', 'system'],
    default: 'student'
  },
  method: {
    type: String,
    enum: ['qr_code', 'manual', 'geolocation', 'biometric'],
    default: 'manual'
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [200, 'Notes cannot exceed 200 characters']
  },
  semester: {
    type: Number,
    required: true,
    min: 1,
    max: 8
  },
  academicYear: {
    type: String,
    required: true
  },
  classSession: {
    startTime: {
      type: String,
      required: true
    },
    endTime: {
      type: String,
      required: true
    },
    room: {
      type: String,
      trim: true
    }
  }
}, {
  timestamps: true
});

// Create geospatial index for location-based queries
attendanceSchema.index({ location: '2dsphere' });

// Compound indexes for efficient queries
attendanceSchema.index({ student: 1, date: -1 });
attendanceSchema.index({ teacher: 1, subject: 1, date: -1 });
attendanceSchema.index({ date: -1, subject: 1 });

// Static method to get attendance by date range
attendanceSchema.statics.getAttendanceByDateRange = function(startDate, endDate, filters = {}) {
  const query = {
    date: {
      $gte: startDate,
      $lte: endDate
    },
    ...filters
  };
  
  return this.find(query)
    .populate('student', 'name email studentId')
    .populate('teacher', 'name email')
    .sort({ date: -1 });
};

// Static method to get student attendance summary
attendanceSchema.statics.getStudentSummary = function(studentId, subject = null) {
  const matchStage = { student: new mongoose.Types.ObjectId(studentId) };
  if (subject) {
    matchStage.subject = subject;
  }

  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$subject',
        totalClasses: { $sum: 1 },
        presentCount: {
          $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] }
        },
        absentCount: {
          $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] }
        },
        lateCount: {
          $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] }
        }
      }
    },
    {
      $project: {
        subject: '$_id',
        totalClasses: 1,
        presentCount: 1,
        absentCount: 1,
        lateCount: 1,
        attendancePercentage: {
          $multiply: [
            { $divide: ['$presentCount', '$totalClasses'] },
            100
          ]
        }
      }
    }
  ]);
};

// Static method to check if attendance already marked
attendanceSchema.statics.isAttendanceMarked = function(studentId, subject, date) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);
  
  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  return this.findOne({
    student: studentId,
    subject: subject,
    date: {
      $gte: startOfDay,
      $lte: endOfDay
    }
  });
};

// Virtual for formatted date
attendanceSchema.virtual('formattedDate').get(function() {
  return this.date.toLocaleDateString();
});

// Virtual for attendance percentage calculation (for individual record)
attendanceSchema.virtual('isPresent').get(function() {
  return this.status === 'present' || this.status === 'late';
});

module.exports = mongoose.model('Attendance', attendanceSchema);
