const express = require('express');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { 
  authenticateToken, 
  requireTeacherOrAdmin, 
  requireOwnershipOrAdmin 
} = require('../middleware/auth');
const router = express.Router();

// @route   POST /api/attendance/mark
// @desc    Mark attendance for a student
// @access  Private (Student, Teacher, Admin)
router.post('/mark', authenticateToken, async (req, res) => {
  try {
    const {
      subject,
      status,
      location,
      method,
      notes,
      semester,
      academicYear,
      classSession
    } = req.body;

    // Input validation
    if (!subject || !semester || !academicYear || !classSession) {
      return res.status(400).json({
        success: false,
        message: 'Subject, semester, academic year, and class session are required'
      });
    }

    // Get current date and time
    const currentDate = new Date();
    const currentTime = currentDate.toLocaleTimeString('en-US', { 
      hour12: false,
      hour: '2-digit',
      minute: '2-digit'
    });

    // Check if attendance already marked for today
    const existingAttendance = await Attendance.isAttendanceMarked(
      req.user._id,
      subject,
      currentDate
    );

    if (existingAttendance) {
      return res.status(400).json({
        success: false,
        message: 'Attendance already marked for today for this subject',
        data: existingAttendance
      });
    }

    // Find a teacher for the subject (for now, we'll assign the first available teacher)
    // In a real application, you would have a proper subject-teacher mapping
    let teacher = await User.findOne({ role: 'teacher' });
    if (!teacher) {
      // Create a default teacher if none exists (for testing purposes)
      teacher = new User({
        name: 'Default Teacher',
        email: 'teacher@example.com',
        password: 'password123',
        role: 'teacher'
      });
      await teacher.save();
    }

    // Create attendance record
    const attendanceData = {
      student: req.user._id,
      subject: subject.trim(),
      teacher: teacher._id,
      date: currentDate,
      time: currentTime,
      status: status || 'present',
      semester,
      academicYear,
      classSession: {
        startTime: classSession.startTime,
        endTime: classSession.endTime,
        room: classSession.room || ''
      },
      markedBy: req.user.role,
      method: method || 'manual'
    };

    // Add location if provided
    if (location && location.coordinates) {
      attendanceData.location = {
        type: 'Point',
        coordinates: location.coordinates // [longitude, latitude]
      };
    }

    // Add notes if provided
    if (notes) {
      attendanceData.notes = notes.trim();
    }

    const attendance = new Attendance(attendanceData);
    await attendance.save();

    // Populate the saved attendance with user details
    await attendance.populate([
      { path: 'student', select: 'name email studentId' },
      { path: 'teacher', select: 'name email' }
    ]);

    res.status(201).json({
      success: true,
      message: 'Attendance marked successfully',
      data: attendance
    });

  } catch (error) {
    console.error('Mark Attendance Error:', error);

    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }

    res.status(500).json({
      success: false,
      message: 'Server error while marking attendance'
    });
  }
});

// @route   GET /api/attendance/my-attendance
// @desc    Get current user's attendance records
// @access  Private (Student)
router.get('/my-attendance', authenticateToken, async (req, res) => {
  try {
    const { subject, startDate, endDate, page = 1, limit = 10 } = req.query;

    // Build query
    const query = { student: req.user._id };

    if (subject) {
      query.subject = subject;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get attendance records with pagination
    const attendanceRecords = await Attendance.find(query)
      .populate('teacher', 'name email')
      .sort({ date: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count for pagination
    const totalRecords = await Attendance.countDocuments(query);

    // Get attendance summary
    const summary = await Attendance.getStudentSummary(req.user._id, subject);

    res.json({
      success: true,
      data: {
        attendance: attendanceRecords,
        summary,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalRecords / limit),
          totalRecords,
          hasNextPage: page < Math.ceil(totalRecords / limit),
          hasPrevPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error('Get My Attendance Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching attendance records'
    });
  }
});

// @route   GET /api/attendance/student/:studentId
// @desc    Get specific student's attendance (for teachers/admins)
// @access  Private (Teacher, Admin, or Own Records)
router.get('/student/:studentId', authenticateToken, requireOwnershipOrAdmin, async (req, res) => {
  try {
    const { studentId } = req.params;
    const { subject, startDate, endDate, page = 1, limit = 10 } = req.query;

    // Verify student exists
    const student = await User.findById(studentId);
    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found'
      });
    }

    // Build query
    const query = { student: studentId };

    if (subject) {
      query.subject = subject;
    }

    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get attendance records
    const attendanceRecords = await Attendance.find(query)
      .populate('teacher', 'name email')
      .sort({ date: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count
    const totalRecords = await Attendance.countDocuments(query);

    // Get attendance summary
    const summary = await Attendance.getStudentSummary(studentId, subject);

    res.json({
      success: true,
      data: {
        student: {
          _id: student._id,
          name: student.name,
          email: student.email,
          studentId: student.studentId
        },
        attendance: attendanceRecords,
        summary,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalRecords / limit),
          totalRecords,
          hasNextPage: page < Math.ceil(totalRecords / limit),
          hasPrevPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error('Get Student Attendance Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching student attendance'
    });
  }
});

// @route   GET /api/attendance/class-report
// @desc    Get attendance report for a class/subject
// @access  Private (Teacher, Admin)
router.get('/class-report', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { subject, date, semester, academicYear } = req.query;

    if (!subject) {
      return res.status(400).json({
        success: false,
        message: 'Subject is required'
      });
    }

    // Build query
    const query = { subject };

    if (date) {
      const reportDate = new Date(date);
      const startOfDay = new Date(reportDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(reportDate);
      endOfDay.setHours(23, 59, 59, 999);

      query.date = {
        $gte: startOfDay,
        $lte: endOfDay
      };
    }

    if (semester) {
      query.semester = semester;
    }

    if (academicYear) {
      query.academicYear = academicYear;
    }

    // Get attendance records
    const attendanceRecords = await Attendance.find(query)
      .populate('student', 'name email studentId department semester')
      .sort({ 'student.name': 1 });

    // Group by status
    const statusSummary = {
      present: attendanceRecords.filter(record => record.status === 'present').length,
      absent: attendanceRecords.filter(record => record.status === 'absent').length,
      late: attendanceRecords.filter(record => record.status === 'late').length,
      total: attendanceRecords.length
    };

    res.json({
      success: true,
      data: {
        attendance: attendanceRecords,
        summary: statusSummary,
        query: {
          subject,
          date,
          semester,
          academicYear
        }
      }
    });

  } catch (error) {
    console.error('Get Class Report Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while generating class report'
    });
  }
});

// @route   PUT /api/attendance/:attendanceId
// @desc    Update attendance record
// @access  Private (Teacher, Admin)
router.put('/:attendanceId', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { attendanceId } = req.params;
    const { status, notes } = req.body;

    // Find attendance record
    const attendance = await Attendance.findById(attendanceId);
    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'Attendance record not found'
      });
    }

    // Update fields
    if (status) attendance.status = status;
    if (notes !== undefined) attendance.notes = notes;

    await attendance.save();

    // Populate updated record
    await attendance.populate([
      { path: 'student', select: 'name email studentId' },
      { path: 'teacher', select: 'name email' }
    ]);

    res.json({
      success: true,
      message: 'Attendance updated successfully',
      data: attendance
    });

  } catch (error) {
    console.error('Update Attendance Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while updating attendance'
    });
  }
});

// @route   DELETE /api/attendance/:attendanceId
// @desc    Delete attendance record
// @access  Private (Admin only)
router.delete('/:attendanceId', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { attendanceId } = req.params;

    const attendance = await Attendance.findById(attendanceId);
    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: 'Attendance record not found'
      });
    }

    await Attendance.findByIdAndDelete(attendanceId);

    res.json({
      success: true,
      message: 'Attendance record deleted successfully'
    });

  } catch (error) {
    console.error('Delete Attendance Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting attendance record'
    });
  }
});

module.exports = router;
