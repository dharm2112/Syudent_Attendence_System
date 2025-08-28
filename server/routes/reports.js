const express = require('express');
const { generateAttendanceReport, exportToExcel } = require('../utils/reportGenerator');
const { authenticateToken, requireTeacherOrAdmin } = require('../middleware/auth');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Subject = require('../models/Subject');
const router = express.Router();

// @route   POST /api/reports/attendance
// @desc    Generate attendance report
// @access  Private (Teacher, Admin)
router.post('/attendance', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const {
      reportType = 'summary',
      startDate,
      endDate,
      subjectId,
      studentId,
      department,
      semester,
      academicYear,
      status,
      format = 'json'
    } = req.body;

    // Build filters
    const filters = {
      reportType,
      startDate,
      endDate,
      subjectId,
      studentId,
      department,
      semester,
      academicYear,
      status
    };

    // Add teacher filter if not admin
    if (req.user.role === 'teacher') {
      filters.teacherId = req.user._id;
    }

    // Generate report
    const report = await generateAttendanceReport(filters);

    // Export to Excel if requested
    if (format === 'excel') {
      const excelData = await exportToExcel(report, {
        reportType,
        filename: `attendance_report_${Date.now()}.xlsx`
      });

      res.setHeader('Content-Type', excelData.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${excelData.filename}"`);
      return res.send(excelData.buffer);
    }

    res.json({
      success: true,
      ...report
    });

  } catch (error) {
    console.error('Generate Report Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while generating report'
    });
  }
});

// @route   GET /api/reports/dashboard
// @desc    Get dashboard statistics
// @access  Private
router.get('/dashboard', authenticateToken, async (req, res) => {
  try {
    const { timeframe = '30d' } = req.query;
    
    // Calculate date range based on timeframe
    const now = new Date();
    let startDate;
    
    switch (timeframe) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      case '1y':
        startDate = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Build query based on user role
    let baseQuery = {
      date: { $gte: startDate, $lte: now }
    };

    if (req.user.role === 'teacher') {
      baseQuery.teacher = req.user._id;
    } else if (req.user.role === 'student') {
      baseQuery.student = req.user._id;
    }

    // Get attendance statistics
    const attendanceStats = await Attendance.aggregate([
      { $match: baseQuery },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get total counts
    const totalAttendanceRecords = await Attendance.countDocuments(baseQuery);
    
    // Format attendance statistics
    const formattedStats = {
      present: 0,
      absent: 0,
      late: 0,
      total: totalAttendanceRecords
    };

    attendanceStats.forEach(stat => {
      formattedStats[stat._id] = stat.count;
    });

    // Calculate attendance rate
    const attendanceRate = totalAttendanceRecords > 0 ? 
      ((formattedStats.present + formattedStats.late) / totalAttendanceRecords * 100).toFixed(2) : 0;

    // Get recent activity (last 10 records)
    const recentActivity = await Attendance.find(baseQuery)
      .populate('student', 'name email studentId')
      .populate('teacher', 'name email')
      .sort({ date: -1 })
      .limit(10);

    // Get daily attendance for chart
    const dailyAttendance = await Attendance.aggregate([
      { $match: baseQuery },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$date" } }
          },
          present: { $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] } },
          absent: { $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] } },
          late: { $sum: { $cond: [{ $eq: ["$status", "late"] }, 1, 0] } },
          total: { $sum: 1 }
        }
      },
      { $sort: { "_id.date": 1 } }
    ]);

    // Role-specific statistics
    let roleSpecificStats = {};

    if (req.user.role === 'admin') {
      // Admin gets overall system statistics
      const totalUsers = await User.countDocuments({ isActive: true });
      const totalStudents = await User.countDocuments({ role: 'student', isActive: true });
      const totalTeachers = await User.countDocuments({ role: 'teacher', isActive: true });
      const totalSubjects = await Subject.countDocuments({ isActive: true });

      roleSpecificStats = {
        totalUsers,
        totalStudents,
        totalTeachers,
        totalSubjects,
        systemStats: {
          attendanceRate: attendanceRate + '%',
          totalRecords: totalAttendanceRecords
        }
      };
    } else if (req.user.role === 'teacher') {
      // Teacher gets their subject and student statistics
      const mySubjects = await Subject.find({ teacher: req.user._id, isActive: true });
      const totalStudentsEnrolled = mySubjects.reduce((sum, subject) => 
        sum + subject.enrolledStudents.length, 0);

      roleSpecificStats = {
        totalSubjects: mySubjects.length,
        totalStudentsEnrolled,
        subjects: mySubjects.map(subject => ({
          id: subject._id,
          name: subject.name,
          code: subject.code,
          enrolledCount: subject.enrolledStudents.length
        }))
      };
    } else if (req.user.role === 'student') {
      // Student gets their enrollment and attendance summary
      const enrolledSubjects = await Subject.find({ 
        enrolledStudents: req.user._id, 
        isActive: true 
      });

      const subjectAttendance = await Promise.all(
        enrolledSubjects.map(async (subject) => {
          const subjectStats = await Attendance.aggregate([
            { 
              $match: { 
                student: req.user._id,
                subject: subject.name,
                date: { $gte: startDate, $lte: now }
              }
            },
            {
              $group: {
                _id: '$status',
                count: { $sum: 1 }
              }
            }
          ]);

          const stats = { present: 0, absent: 0, late: 0, total: 0 };
          let total = 0;
          
          subjectStats.forEach(stat => {
            stats[stat._id] = stat.count;
            total += stat.count;
          });
          
          stats.total = total;
          stats.percentage = total > 0 ? ((stats.present + stats.late) / total * 100).toFixed(2) : 0;

          return {
            subject: {
              id: subject._id,
              name: subject.name,
              code: subject.code
            },
            attendance: stats
          };
        })
      );

      roleSpecificStats = {
        enrolledSubjects: enrolledSubjects.length,
        subjectAttendance
      };
    }

    const dashboardData = {
      timeframe,
      dateRange: {
        start: startDate.toISOString().split('T')[0],
        end: now.toISOString().split('T')[0]
      },
      attendanceOverview: {
        ...formattedStats,
        attendanceRate: attendanceRate + '%'
      },
      recentActivity: recentActivity.map(record => ({
        id: record._id,
        date: record.date,
        time: record.time,
        student: record.student ? {
          name: record.student.name,
          studentId: record.student.studentId
        } : null,
        teacher: record.teacher ? {
          name: record.teacher.name
        } : null,
        subject: record.subject,
        status: record.status,
        method: record.method
      })),
      chartData: {
        daily: dailyAttendance.map(day => ({
          date: day._id.date,
          present: day.present,
          absent: day.absent,
          late: day.late,
          total: day.total,
          percentage: day.total > 0 ? ((day.present + day.late) / day.total * 100).toFixed(2) : 0
        }))
      },
      ...roleSpecificStats
    };

    res.json({
      success: true,
      data: dashboardData
    });

  } catch (error) {
    console.error('Dashboard Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching dashboard data'
    });
  }
});

// @route   GET /api/reports/analytics
// @desc    Get detailed analytics
// @access  Private (Teacher, Admin)
router.get('/analytics', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      subjectId,
      department,
      semester,
      academicYear
    } = req.query;

    const filters = {
      reportType: 'analytics',
      startDate,
      endDate,
      subjectId,
      department,
      semester,
      academicYear
    };

    // Add teacher filter if not admin
    if (req.user.role === 'teacher') {
      filters.teacherId = req.user._id;
    }

    const analyticsReport = await generateAttendanceReport(filters);

    res.json({
      success: true,
      ...analyticsReport
    });

  } catch (error) {
    console.error('Analytics Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching analytics'
    });
  }
});

// @route   GET /api/reports/trends
// @desc    Get attendance trends
// @access  Private (Teacher, Admin)
router.get('/trends', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      subjectId,
      period = 'daily'
    } = req.query;

    const filters = {
      reportType: 'trends',
      startDate,
      endDate,
      subjectId,
      period
    };

    // Add teacher filter if not admin
    if (req.user.role === 'teacher') {
      filters.teacherId = req.user._id;
    }

    const trendsReport = await generateAttendanceReport(filters);

    res.json({
      success: true,
      ...trendsReport
    });

  } catch (error) {
    console.error('Trends Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching trends'
    });
  }
});

// @route   GET /api/reports/low-attendance
// @desc    Get students with low attendance
// @access  Private (Teacher, Admin)
router.get('/low-attendance', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { 
      threshold = 75,
      subjectId,
      department,
      semester 
    } = req.query;

    // Build aggregation pipeline
    let matchStage = {};
    
    if (req.user.role === 'teacher') {
      matchStage.teacher = req.user._id;
    }
    
    if (subjectId) {
      matchStage.subject = subjectId;
    }
    
    if (semester) {
      matchStage.semester = parseInt(semester);
    }

    const lowAttendanceStudents = await Attendance.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            student: '$student',
            subject: '$subject'
          },
          totalClasses: { $sum: 1 },
          presentClasses: {
            $sum: { $cond: [{ $ne: ['$status', 'absent'] }, 1, 0] }
          }
        }
      },
      {
        $project: {
          student: '$_id.student',
          subject: '$_id.subject',
          totalClasses: 1,
          presentClasses: 1,
          attendancePercentage: {
            $multiply: [
              { $divide: ['$presentClasses', '$totalClasses'] },
              100
            ]
          }
        }
      },
      {
        $match: {
          attendancePercentage: { $lt: parseFloat(threshold) }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'student',
          foreignField: '_id',
          as: 'studentInfo'
        }
      },
      {
        $unwind: '$studentInfo'
      },
      {
        $project: {
          student: {
            id: '$studentInfo._id',
            name: '$studentInfo.name',
            email: '$studentInfo.email',
            studentId: '$studentInfo.studentId',
            department: '$studentInfo.department'
          },
          subject: 1,
          totalClasses: 1,
          presentClasses: 1,
          attendancePercentage: { $round: ['$attendancePercentage', 2] }
        }
      },
      {
        $sort: { attendancePercentage: 1 }
      }
    ]);

    // Filter by department if specified
    const filteredStudents = department ? 
      lowAttendanceStudents.filter(student => 
        student.student.department === department
      ) : lowAttendanceStudents;

    res.json({
      success: true,
      data: {
        threshold: parseFloat(threshold),
        totalStudentsWithLowAttendance: filteredStudents.length,
        students: filteredStudents
      }
    });

  } catch (error) {
    console.error('Low Attendance Report Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching low attendance report'
    });
  }
});

// @route   GET /api/reports/subject-wise
// @desc    Get subject-wise attendance report
// @access  Private (Teacher, Admin)
router.get('/subject-wise', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      department,
      semester,
      academicYear
    } = req.query;

    // Build match criteria
    let matchCriteria = {};
    
    if (startDate || endDate) {
      matchCriteria.date = {};
      if (startDate) matchCriteria.date.$gte = new Date(startDate);
      if (endDate) matchCriteria.date.$lte = new Date(endDate);
    }
    
    if (semester) matchCriteria.semester = parseInt(semester);
    if (academicYear) matchCriteria.academicYear = academicYear;
    if (req.user.role === 'teacher') matchCriteria.teacher = req.user._id;

    const subjectWiseReport = await Attendance.aggregate([
      { $match: matchCriteria },
      {
        $group: {
          _id: '$subject',
          totalClasses: { $sum: 1 },
          presentCount: {
            $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] }
          },
          lateCount: {
            $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] }
          },
          absentCount: {
            $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] }
          },
          uniqueStudents: { $addToSet: '$student' }
        }
      },
      {
        $project: {
          subject: '$_id',
          totalClasses: 1,
          presentCount: 1,
          lateCount: 1,
          absentCount: 1,
          uniqueStudentsCount: { $size: '$uniqueStudents' },
          attendanceRate: {
            $multiply: [
              { 
                $divide: [
                  { $add: ['$presentCount', '$lateCount'] }, 
                  '$totalClasses'
                ] 
              },
              100
            ]
          }
        }
      },
      {
        $sort: { attendanceRate: -1 }
      }
    ]);

    // Format the results
    const formattedReport = subjectWiseReport.map(subject => ({
      subject: subject.subject,
      statistics: {
        totalClasses: subject.totalClasses,
        presentCount: subject.presentCount,
        lateCount: subject.lateCount,
        absentCount: subject.absentCount,
        uniqueStudents: subject.uniqueStudentsCount,
        attendanceRate: subject.attendanceRate ? subject.attendanceRate.toFixed(2) + '%' : '0%'
      }
    }));

    res.json({
      success: true,
      data: {
        subjects: formattedReport,
        summary: {
          totalSubjects: formattedReport.length,
          averageAttendanceRate: formattedReport.length > 0 ? 
            (formattedReport.reduce((sum, s) => sum + parseFloat(s.statistics.attendanceRate), 0) / formattedReport.length).toFixed(2) + '%' : '0%'
        }
      }
    });

  } catch (error) {
    console.error('Subject-wise Report Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while generating subject-wise report'
    });
  }
});

// @route   GET /api/reports/export/:format
// @desc    Export reports in different formats
// @access  Private (Teacher, Admin)
router.get('/export/:format', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { format } = req.params;
    const {
      reportType = 'summary',
      startDate,
      endDate,
      subjectId,
      studentId,
      department,
      semester,
      academicYear
    } = req.query;

    if (!['excel', 'csv'].includes(format.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported export format. Use excel or csv.'
      });
    }

    // Build filters
    const filters = {
      reportType,
      startDate,
      endDate,
      subjectId,
      studentId,
      department,
      semester,
      academicYear
    };

    // Add teacher filter if not admin
    if (req.user.role === 'teacher') {
      filters.teacherId = req.user._id;
    }

    // Generate report
    const report = await generateAttendanceReport(filters);

    // Export based on format
    const timestamp = new Date().toISOString().split('T')[0];
    let filename, mimeType, buffer;

    if (format.toLowerCase() === 'excel') {
      const excelData = await exportToExcel(report, {
        reportType,
        filename: `attendance_report_${timestamp}.xlsx`
      });
      
      filename = excelData.filename;
      mimeType = excelData.mimeType;
      buffer = excelData.buffer;
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);

  } catch (error) {
    console.error('Export Report Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while exporting report'
    });
  }
});

module.exports = router;
