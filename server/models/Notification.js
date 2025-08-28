const mongoose = require('mongoose');

// Notification Schema Definition
const notificationSchema = new mongoose.Schema({
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Recipient is required']
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null // null for system notifications
  },
  type: {
    type: String,
    enum: [
      'attendance_marked',
      'attendance_reminder',
      'low_attendance_warning',
      'class_cancelled',
      'schedule_change',
      'system_announcement',
      'profile_updated',
      'password_changed'
    ],
    required: true
  },
  title: {
    type: String,
    required: [true, 'Title is required'],
    trim: true,
    maxlength: [200, 'Title cannot exceed 200 characters']
  },
  message: {
    type: String,
    required: [true, 'Message is required'],
    trim: true,
    maxlength: [1000, 'Message cannot exceed 1000 characters']
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: {
    type: Date,
    default: null
  },
  actionRequired: {
    type: Boolean,
    default: false
  },
  actionUrl: {
    type: String,
    trim: true
  },
  expiresAt: {
    type: Date,
    default: null
  },
  channels: [{
    type: String,
    enum: ['in_app', 'email', 'sms'],
    default: 'in_app'
  }],
  emailSent: {
    type: Boolean,
    default: false
  },
  smsSent: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Indexes for efficient queries
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, isRead: 1 });
notificationSchema.index({ type: 1 });
notificationSchema.index({ priority: 1 });
notificationSchema.index({ expiresAt: 1 });

// Create TTL index for automatic deletion of expired notifications
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Static method to get notifications for a user
notificationSchema.statics.getForUser = function(userId, options = {}) {
  const {
    page = 1,
    limit = 20,
    unreadOnly = false,
    type = null,
    priority = null
  } = options;

  const query = { recipient: userId };
  
  if (unreadOnly) {
    query.isRead = false;
  }
  
  if (type) {
    query.type = type;
  }
  
  if (priority) {
    query.priority = priority;
  }

  const skip = (page - 1) * limit;

  return this.find(query)
    .populate('sender', 'name email role')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);
};

// Static method to get unread count for a user
notificationSchema.statics.getUnreadCount = function(userId) {
  return this.countDocuments({
    recipient: userId,
    isRead: false
  });
};

// Static method to mark multiple notifications as read
notificationSchema.statics.markAsRead = function(userId, notificationIds = []) {
  const query = { recipient: userId };
  
  if (notificationIds.length > 0) {
    query._id = { $in: notificationIds };
  } else {
    query.isRead = false;
  }

  return this.updateMany(query, {
    $set: {
      isRead: true,
      readAt: new Date()
    }
  });
};

// Static method to create bulk notifications
notificationSchema.statics.createBulk = function(notifications) {
  return this.insertMany(notifications);
};

// Static method to create attendance reminder notifications
notificationSchema.statics.createAttendanceReminders = function(students, subject, classTime) {
  const notifications = students.map(student => ({
    recipient: student._id,
    type: 'attendance_reminder',
    title: 'Attendance Reminder',
    message: `Don't forget to mark your attendance for ${subject.name} class at ${classTime}.`,
    data: {
      subjectId: subject._id,
      subjectName: subject.name,
      classTime: classTime
    },
    priority: 'medium',
    channels: ['in_app', 'email'],
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // Expires in 24 hours
  }));

  return this.insertMany(notifications);
};

// Static method to create low attendance warnings
notificationSchema.statics.createLowAttendanceWarnings = function(studentsWithLowAttendance) {
  const notifications = studentsWithLowAttendance.map(data => ({
    recipient: data.student._id,
    type: 'low_attendance_warning',
    title: 'Low Attendance Warning',
    message: `Your attendance in ${data.subject} is ${data.percentage.toFixed(1)}%. Please improve your attendance to meet the minimum requirement.`,
    data: {
      subjectId: data.subjectId,
      subjectName: data.subject,
      attendancePercentage: data.percentage
    },
    priority: 'high',
    actionRequired: true,
    channels: ['in_app', 'email'],
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // Expires in 7 days
  }));

  return this.insertMany(notifications);
};

// Instance method to mark as read
notificationSchema.methods.markAsRead = function() {
  this.isRead = true;
  this.readAt = new Date();
  return this.save();
};

// Instance method to check if expired
notificationSchema.methods.isExpired = function() {
  return this.expiresAt && this.expiresAt < new Date();
};

// Virtual for time ago
notificationSchema.virtual('timeAgo').get(function() {
  const now = new Date();
  const diff = now - this.createdAt;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days} day${days > 1 ? 's' : ''} ago`;
  } else if (hours > 0) {
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else if (minutes > 0) {
    return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  } else {
    return 'Just now';
  }
});

// Ensure virtual fields are serialized
notificationSchema.set('toJSON', {
  virtuals: true
});

module.exports = mongoose.model('Notification', notificationSchema);
