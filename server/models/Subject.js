const mongoose = require('mongoose');

// Subject Schema Definition
const subjectSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Subject name is required'],
    trim: true,
    unique: true,
    maxlength: [100, 'Subject name cannot exceed 100 characters']
  },
  code: {
    type: String,
    required: [true, 'Subject code is required'],
    trim: true,
    unique: true,
    uppercase: true,
    maxlength: [20, 'Subject code cannot exceed 20 characters']
  },
  description: {
    type: String,
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Teacher assignment is required']
  },
  department: {
    type: String,
    required: [true, 'Department is required'],
    trim: true
  },
  semester: {
    type: Number,
    required: [true, 'Semester is required'],
    min: 1,
    max: 8
  },
  academicYear: {
    type: String,
    required: [true, 'Academic year is required']
  },
  credits: {
    type: Number,
    required: [true, 'Credits are required'],
    min: 1,
    max: 10
  },
  schedule: [{
    day: {
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      required: true
    },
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
  }],
  enrolledStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  qrCodeSettings: {
    enabled: {
      type: Boolean,
      default: false
    },
    validityDuration: {
      type: Number,
      default: 15 // minutes
    },
    locationRequired: {
      type: Boolean,
      default: false
    },
    allowedLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [0, 0]
      },
      radius: {
        type: Number,
        default: 100 // meters
      }
    }
  }
}, {
  timestamps: true
});

// Indexes for efficient queries
subjectSchema.index({ teacher: 1 });
subjectSchema.index({ department: 1, semester: 1 });
subjectSchema.index({ academicYear: 1 });
subjectSchema.index({ code: 1 });

// Static method to get subjects by teacher
subjectSchema.statics.getByTeacher = function(teacherId) {
  return this.find({ teacher: teacherId, isActive: true })
    .populate('teacher', 'name email')
    .populate('enrolledStudents', 'name email studentId');
};

// Static method to get subjects for a semester
subjectSchema.statics.getBySemester = function(semester, academicYear) {
  const query = { semester, isActive: true };
  if (academicYear) {
    query.academicYear = academicYear;
  }
  
  return this.find(query)
    .populate('teacher', 'name email')
    .sort({ name: 1 });
};

// Instance method to enroll student
subjectSchema.methods.enrollStudent = function(studentId) {
  if (!this.enrolledStudents.includes(studentId)) {
    this.enrolledStudents.push(studentId);
    return this.save();
  }
  return Promise.resolve(this);
};

// Instance method to remove student enrollment
subjectSchema.methods.removeStudent = function(studentId) {
  this.enrolledStudents = this.enrolledStudents.filter(
    id => id.toString() !== studentId.toString()
  );
  return this.save();
};

// Virtual for total enrolled students
subjectSchema.virtual('totalEnrolled').get(function() {
  return this.enrolledStudents.length;
});

// Virtual for schedule display
subjectSchema.virtual('scheduleDisplay').get(function() {
  return this.schedule.map(s => `${s.day} ${s.startTime}-${s.endTime} (${s.room || 'TBA'})`).join(', ');
});

// Ensure virtual fields are serialized
subjectSchema.set('toJSON', {
  virtuals: true
});

module.exports = mongoose.model('Subject', subjectSchema);
