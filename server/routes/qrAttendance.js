const express = require('express');
const QRSession = require('../models/QRSession');
const Subject = require('../models/Subject');
const Attendance = require('../models/Attendance');
const Notification = require('../models/Notification');
const { generateAttendanceQR, parseQRData, validateAttendanceQR } = require('../utils/qrCode');
const { authenticateToken, requireTeacherOrAdmin } = require('../middleware/auth');
const router = express.Router();

// @route   POST /api/qr-attendance/sessions
// @desc    Create QR attendance session
// @access  Private (Teacher, Admin)
router.post('/sessions', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const {
      subjectId,
      title,
      description,
      duration = 15, // minutes
      location,
      settings = {}
    } = req.body;

    // Input validation
    if (!subjectId || !title) {
      return res.status(400).json({
        success: false,
        message: 'Subject ID and title are required'
      });
    }

    // Verify subject exists and user has access
    const subject = await Subject.findById(subjectId);
    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found'
      });
    }

    // Check if user is the assigned teacher (if not admin)
    if (req.user.role === 'teacher' && req.user._id.toString() !== subject.teacher.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only create sessions for your assigned subjects.'
      });
    }

    // Calculate session times
    const startTime = new Date();
    const endTime = new Date(startTime.getTime() + duration * 60000);
    const validUntil = new Date(endTime.getTime() + (settings.lateEntryGracePeriod || 15) * 60000);

    // Generate QR code data
    const qrData = await generateAttendanceQR({
      subjectId: subject._id,
      subjectName: subject.name,
      teacherId: req.user._id,
      validUntil: validUntil.toISOString(),
      location,
      settings
    });

    // Create QR session
    const session = new QRSession({
      sessionId: qrData.sessionId,
      subject: subjectId,
      teacher: req.user._id,
      title: title.trim(),
      description: description?.trim(),
      startTime,
      endTime,
      validUntil,
      qrCode: qrData.qrCode,
      location: location || {
        type: 'Point',
        coordinates: [0, 0]
      },
      settings: {
        locationRequired: settings.locationRequired || false,
        locationRadius: settings.locationRadius || 100,
        allowLateEntry: settings.allowLateEntry !== false,
        lateEntryGracePeriod: settings.lateEntryGracePeriod || 15,
        maxScansPerStudent: settings.maxScansPerStudent || 1
      }
    });

    await session.save();

    // Populate the saved session
    await session.populate([
      { path: 'subject', select: 'name code' },
      { path: 'teacher', select: 'name email' }
    ]);

    // Send notifications to enrolled students (optional)
    if (settings.sendNotifications !== false) {
      try {
        const enrolledStudents = await Subject.findById(subjectId)
          .populate('enrolledStudents', '_id name email');
        
        if (enrolledStudents && enrolledStudents.enrolledStudents.length > 0) {
          await Notification.createAttendanceReminders(
            enrolledStudents.enrolledStudents,
            subject,
            startTime.toLocaleTimeString()
          );
        }
      } catch (notificationError) {
        console.warn('Failed to send notifications:', notificationError.message);
        // Don't fail the entire request if notifications fail
      }
    }

    res.status(201).json({
      success: true,
      message: 'QR attendance session created successfully',
      data: { session }
    });

  } catch (error) {
    console.error('Create QR Session Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while creating QR session'
    });
  }
});

// @route   GET /api/qr-attendance/sessions
// @desc    Get QR sessions for teacher
// @access  Private (Teacher, Admin)
router.get('/sessions', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      activeOnly = false,
      subjectId 
    } = req.query;

    const teacherId = req.user.role === 'admin' ? null : req.user._id;
    
    const sessions = await QRSession.getTeacherSessions(teacherId, {
      page: parseInt(page),
      limit: parseInt(limit),
      activeOnly: activeOnly === 'true',
      subjectId
    });

    // Get total count for pagination
    const countQuery = req.user.role === 'admin' ? {} : { teacher: req.user._id };
    if (activeOnly === 'true') {
      countQuery.isActive = true;
      countQuery.validUntil = { $gt: new Date() };
    }
    if (subjectId) {
      countQuery.subject = subjectId;
    }

    const totalSessions = await QRSession.countDocuments(countQuery);

    res.json({
      success: true,
      data: {
        sessions,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalSessions / limit),
          totalSessions,
          hasNextPage: page < Math.ceil(totalSessions / limit),
          hasPrevPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error('Get QR Sessions Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching QR sessions'
    });
  }
});

// @route   GET /api/qr-attendance/sessions/:id
// @desc    Get specific QR session
// @access  Private
router.get('/sessions/:id', authenticateToken, async (req, res) => {
  try {
    const session = await QRSession.findById(req.params.id)
      .populate([
        { path: 'subject', select: 'name code' },
        { path: 'teacher', select: 'name email' },
        { path: 'attendanceMarked.student', select: 'name email studentId' }
      ]);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'QR session not found'
      });
    }

    // Check access permissions
    if (req.user.role === 'student') {
      // Students can only see session if they're enrolled in the subject
      const subject = await Subject.findById(session.subject._id);
      if (!subject || !subject.enrolledStudents.includes(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not enrolled in this subject.'
        });
      }
    } else if (req.user.role === 'teacher' && req.user._id.toString() !== session.teacher._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only view your own sessions.'
      });
    }

    res.json({
      success: true,
      data: { session }
    });

  } catch (error) {
    console.error('Get QR Session Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching QR session'
    });
  }
});

// @route   POST /api/qr-attendance/scan
// @desc    Scan QR code and mark attendance
// @access  Private (Student)
router.post('/scan', authenticateToken, async (req, res) => {
  try {
    const { qrData, location } = req.body;

    if (!qrData) {
      return res.status(400).json({
        success: false,
        message: 'QR code data is required'
      });
    }

    // Parse and validate QR code
    let parsedQR;
    try {
      parsedQR = parseQRData(qrData);
      validateAttendanceQR(parsedQR);
    } catch (qrError) {
      return res.status(400).json({
        success: false,
        message: `Invalid QR code: ${qrError.message}`
      });
    }

    // Find the QR session
    const session = await QRSession.findActiveSession(parsedQR.sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'QR session not found or expired'
      });
    }

    // Check if user is enrolled in the subject
    const subject = await Subject.findById(session.subject._id);
    if (!subject || !subject.enrolledStudents.includes(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You are not enrolled in this subject.'
      });
    }

    // Validate location if required
    if (session.settings.locationRequired && location) {
      const isLocationValid = session.isLocationValid(
        location.latitude, 
        location.longitude
      );
      
      if (!isLocationValid) {
        return res.status(400).json({
          success: false,
          message: `You must be within ${session.settings.locationRadius} meters of the class location to mark attendance.`
        });
      }
    }

    // Check if attendance already marked in this session
    const existingAttendance = session.attendanceMarked.find(
      att => att.student.toString() === req.user._id.toString()
    );

    if (existingAttendance) {
      return res.status(400).json({
        success: false,
        message: 'Attendance already marked for this session',
        data: { 
          markedAt: existingAttendance.scannedAt,
          status: existingAttendance.status
        }
      });
    }

    // Mark attendance in QR session
    const metadata = {
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    };

    await session.markAttendance(req.user._id, location, metadata);

    // Create attendance record in main attendance collection
    const now = new Date();
    const attendanceStatus = now > session.endTime ? 'late' : 'present';
    
    const attendanceRecord = new Attendance({
      student: req.user._id,
      subject: session.subject.name,
      teacher: session.teacher._id,
      date: now,
      time: now.toLocaleTimeString('en-US', { 
        hour12: false,
        hour: '2-digit',
        minute: '2-digit'
      }),
      status: attendanceStatus,
      semester: subject.semester,
      academicYear: subject.academicYear,
      classSession: {
        startTime: session.startTime.toLocaleTimeString(),
        endTime: session.endTime.toLocaleTimeString(),
        room: session.location.room || ''
      },
      method: 'qr_code',
      markedBy: 'student',
      location: location ? {
        type: 'Point',
        coordinates: [location.longitude, location.latitude]
      } : session.location,
      notes: `Marked via QR code session: ${session.title}`
    });

    await attendanceRecord.save();

    // Create success notification
    await new Notification({
      recipient: req.user._id,
      type: 'attendance_marked',
      title: 'Attendance Marked Successfully',
      message: `Your attendance for ${session.subject.name} has been marked as ${attendanceStatus}.`,
      data: {
        sessionId: session._id,
        subjectName: session.subject.name,
        status: attendanceStatus,
        markedAt: now.toISOString()
      },
      priority: 'low'
    }).save();

    res.json({
      success: true,
      message: 'Attendance marked successfully',
      data: {
        sessionId: session.sessionId,
        subjectName: session.subject.name,
        status: attendanceStatus,
        markedAt: now,
        location: location || null
      }
    });

  } catch (error) {
    console.error('QR Scan Error:', error);
    
    if (error.message.includes('Attendance already marked')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while scanning QR code'
    });
  }
});

// @route   PUT /api/qr-attendance/sessions/:id
// @desc    Update QR session
// @access  Private (Teacher, Admin)
router.put('/sessions/:id', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const session = await QRSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'QR session not found'
      });
    }

    // Check if user is the session creator (if not admin)
    if (req.user.role === 'teacher' && req.user._id.toString() !== session.teacher.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only update your own sessions.'
      });
    }

    const { title, description, extendMinutes, isActive } = req.body;

    // Update fields
    if (title) session.title = title.trim();
    if (description !== undefined) session.description = description?.trim();
    if (isActive !== undefined) session.isActive = isActive;

    // Extend session if requested
    if (extendMinutes && extendMinutes > 0) {
      await session.extendValidity(extendMinutes);
    }

    await session.save();

    res.json({
      success: true,
      message: 'QR session updated successfully',
      data: { session }
    });

  } catch (error) {
    console.error('Update QR Session Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating QR session'
    });
  }
});

// @route   DELETE /api/qr-attendance/sessions/:id
// @desc    Deactivate QR session
// @access  Private (Teacher, Admin)
router.delete('/sessions/:id', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const session = await QRSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'QR session not found'
      });
    }

    // Check if user is the session creator (if not admin)
    if (req.user.role === 'teacher' && req.user._id.toString() !== session.teacher.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only deactivate your own sessions.'
      });
    }

    await session.deactivate();

    res.json({
      success: true,
      message: 'QR session deactivated successfully'
    });

  } catch (error) {
    console.error('Deactivate QR Session Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deactivating QR session'
    });
  }
});

// @route   GET /api/qr-attendance/sessions/:id/statistics
// @desc    Get session statistics
// @access  Private (Teacher, Admin)
router.get('/sessions/:id/statistics', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const session = await QRSession.findById(req.params.id)
      .populate('subject', 'enrolledStudents')
      .populate('attendanceMarked.student', 'name email studentId');

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'QR session not found'
      });
    }

    // Check if user is the session creator (if not admin)
    if (req.user.role === 'teacher' && req.user._id.toString() !== session.teacher.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only view statistics for your own sessions.'
      });
    }

    const statistics = {
      sessionInfo: {
        title: session.title,
        status: session.sessionStatus,
        startTime: session.startTime,
        endTime: session.endTime,
        validUntil: session.validUntil,
        duration: session.duration,
        remainingTime: session.remainingTime
      },
      attendance: {
        totalEnrolled: session.subject.enrolledStudents.length,
        totalScanned: session.stats.totalScans,
        uniqueStudents: session.stats.uniqueStudents,
        presentCount: session.stats.presentCount,
        lateCount: session.stats.lateCount,
        absentCount: session.subject.enrolledStudents.length - session.stats.uniqueStudents,
        attendanceRate: session.subject.enrolledStudents.length > 0 ? 
          (session.stats.uniqueStudents / session.subject.enrolledStudents.length * 100).toFixed(2) : 0
      },
      breakdown: {
        present: session.attendanceMarked.filter(a => a.status === 'present'),
        late: session.attendanceMarked.filter(a => a.status === 'late')
      }
    };

    res.json({
      success: true,
      data: { statistics }
    });

  } catch (error) {
    console.error('Get Session Statistics Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching session statistics'
    });
  }
});

// @route   GET /api/qr-attendance/validate/:sessionId
// @desc    Validate QR session (for frontend QR display)
// @access  Private
router.get('/validate/:sessionId', authenticateToken, async (req, res) => {
  try {
    const session = await QRSession.findActiveSession(req.params.sessionId);
    
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'QR session not found or expired'
      });
    }

    res.json({
      success: true,
      data: {
        sessionId: session.sessionId,
        title: session.title,
        subjectName: session.subject.name,
        teacherName: session.teacher.name,
        validUntil: session.validUntil,
        remainingTime: session.remainingTime,
        status: session.sessionStatus,
        locationRequired: session.settings.locationRequired,
        allowLateEntry: session.settings.allowLateEntry
      }
    });

  } catch (error) {
    console.error('Validate QR Session Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while validating QR session'
    });
  }
});

module.exports = router;
