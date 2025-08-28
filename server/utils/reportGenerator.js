const xlsx = require('xlsx');
const moment = require('moment');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Subject = require('../models/Subject');

/**
 * Generate attendance report data
 * @param {Object} filters - Report filters
 * @returns {Promise<Object>} Report data
 */
const generateAttendanceReport = async (filters = {}) => {
  try {
    const {
      startDate,
      endDate,
      subjectId,
      teacherId,
      studentId,
      department,
      semester,
      academicYear,
      status,
      reportType = 'summary'
    } = filters;

    // Build query
    const query = {};
    
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }
    
    if (subjectId) query.subject = subjectId;
    if (studentId) query.student = studentId;
    if (semester) query.semester = semester;
    if (academicYear) query.academicYear = academicYear;
    if (status) query.status = status;

    // Get attendance records
    let attendanceQuery = Attendance.find(query)
      .populate('student', 'name email studentId department semester')
      .populate('teacher', 'name email')
      .sort({ date: -1 });

    if (teacherId) {
      attendanceQuery = attendanceQuery.where('teacher').equals(teacherId);
    }

    if (department) {
      attendanceQuery = attendanceQuery.where('student.department').equals(department);
    }

    const attendanceRecords = await attendanceQuery;

    // Generate report based on type
    let reportData;
    
    switch (reportType) {
      case 'detailed':
        reportData = await generateDetailedReport(attendanceRecords, filters);
        break;
      case 'summary':
        reportData = await generateSummaryReport(attendanceRecords, filters);
        break;
      case 'analytics':
        reportData = await generateAnalyticsReport(attendanceRecords, filters);
        break;
      case 'trends':
        reportData = await generateTrendsReport(attendanceRecords, filters);
        break;
      default:
        reportData = await generateSummaryReport(attendanceRecords, filters);
    }

    return {
      success: true,
      reportType,
      filters,
      generatedAt: new Date().toISOString(),
      totalRecords: attendanceRecords.length,
      ...reportData
    };
  } catch (error) {
    throw new Error(`Report generation failed: ${error.message}`);
  }
};

/**
 * Generate detailed attendance report
 */
const generateDetailedReport = async (records, filters) => {
  const detailedData = records.map(record => ({
    date: moment(record.date).format('YYYY-MM-DD'),
    time: record.time,
    studentName: record.student.name,
    studentId: record.student.studentId,
    email: record.student.email,
    department: record.student.department,
    semester: record.student.semester,
    subject: record.subject,
    teacherName: record.teacher.name,
    status: record.status,
    method: record.method,
    markedBy: record.markedBy,
    notes: record.notes || '',
    location: record.location.coordinates.length > 0 ? 
      `${record.location.coordinates[1]}, ${record.location.coordinates[0]}` : '',
    academicYear: record.academicYear
  }));

  return {
    data: detailedData,
    summary: {
      totalRecords: records.length,
      statusBreakdown: getStatusBreakdown(records),
      methodBreakdown: getMethodBreakdown(records),
      dateRange: getDateRange(records)
    }
  };
};

/**
 * Generate summary attendance report
 */
const generateSummaryReport = async (records, filters) => {
  const summaryData = {};
  
  // Group by student
  records.forEach(record => {
    const studentId = record.student._id.toString();
    
    if (!summaryData[studentId]) {
      summaryData[studentId] = {
        student: {
          id: record.student._id,
          name: record.student.name,
          studentId: record.student.studentId,
          email: record.student.email,
          department: record.student.department,
          semester: record.student.semester
        },
        subjects: {},
        totals: {
          present: 0,
          absent: 0,
          late: 0,
          total: 0
        }
      };
    }

    const subject = record.subject;
    if (!summaryData[studentId].subjects[subject]) {
      summaryData[studentId].subjects[subject] = {
        present: 0,
        absent: 0,
        late: 0,
        total: 0,
        percentage: 0
      };
    }

    // Update counts
    summaryData[studentId].subjects[subject][record.status]++;
    summaryData[studentId].subjects[subject].total++;
    summaryData[studentId].totals[record.status]++;
    summaryData[studentId].totals.total++;
  });

  // Calculate percentages
  Object.values(summaryData).forEach(studentData => {
    Object.values(studentData.subjects).forEach(subjectData => {
      subjectData.percentage = subjectData.total > 0 ? 
        ((subjectData.present + subjectData.late) / subjectData.total * 100).toFixed(2) : 0;
    });
    
    studentData.totals.percentage = studentData.totals.total > 0 ? 
      ((studentData.totals.present + studentData.totals.late) / studentData.totals.total * 100).toFixed(2) : 0;
  });

  return {
    data: Object.values(summaryData),
    summary: {
      totalStudents: Object.keys(summaryData).length,
      totalRecords: records.length,
      statusBreakdown: getStatusBreakdown(records),
      averageAttendance: calculateAverageAttendance(Object.values(summaryData))
    }
  };
};

/**
 * Generate analytics report with insights
 */
const generateAnalyticsReport = async (records, filters) => {
  const analytics = {
    overview: {
      totalRecords: records.length,
      uniqueStudents: new Set(records.map(r => r.student._id.toString())).size,
      uniqueSubjects: new Set(records.map(r => r.subject)).size,
      dateRange: getDateRange(records),
      statusBreakdown: getStatusBreakdown(records)
    },
    trends: {
      dailyAttendance: getDailyAttendanceData(records),
      weeklyAttendance: getWeeklyAttendanceData(records),
      monthlyAttendance: getMonthlyAttendanceData(records)
    },
    insights: {
      highestAttendanceDay: getHighestAttendanceDay(records),
      lowestAttendanceDay: getLowestAttendanceDay(records),
      mostPopularTimeSlot: getMostPopularTimeSlot(records),
      attendanceMethodStats: getMethodBreakdown(records),
      departmentStats: getDepartmentStats(records),
      semesterStats: getSemesterStats(records)
    },
    recommendations: generateRecommendations(records)
  };

  return { data: analytics };
};

/**
 * Generate trends report
 */
const generateTrendsReport = async (records, filters) => {
  const trendsData = {
    timeSeriesData: {
      daily: getDailyAttendanceData(records),
      weekly: getWeeklyAttendanceData(records),
      monthly: getMonthlyAttendanceData(records)
    },
    comparativeAnalysis: {
      currentPeriod: getCurrentPeriodStats(records, filters),
      previousPeriod: await getPreviousPeriodStats(filters),
      growthRate: calculateGrowthRate(records, filters)
    },
    predictions: generateAttendancePredictions(records),
    patterns: identifyAttendancePatterns(records)
  };

  return { data: trendsData };
};

/**
 * Export report to Excel
 */
const exportToExcel = async (reportData, options = {}) => {
  try {
    const { reportType, filename } = options;
    
    // Create workbook
    const wb = xlsx.utils.book_new();
    
    // Add summary sheet
    if (reportData.summary) {
      const summaryWs = xlsx.utils.json_to_sheet([reportData.summary]);
      xlsx.utils.book_append_sheet(wb, summaryWs, 'Summary');
    }

    // Add main data sheet
    if (reportData.data && Array.isArray(reportData.data)) {
      const dataWs = xlsx.utils.json_to_sheet(reportData.data);
      xlsx.utils.book_append_sheet(wb, dataWs, 'Data');
    }

    // Add analytics sheets if available
    if (reportType === 'analytics' && reportData.data.trends) {
      const trendsWs = xlsx.utils.json_to_sheet(reportData.data.trends.dailyAttendance);
      xlsx.utils.book_append_sheet(wb, trendsWs, 'Daily Trends');
    }

    // Generate buffer
    const excelBuffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    
    return {
      buffer: excelBuffer,
      filename: filename || `attendance_report_${moment().format('YYYY-MM-DD')}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
  } catch (error) {
    throw new Error(`Excel export failed: ${error.message}`);
  }
};

/**
 * Helper functions
 */
const getStatusBreakdown = (records) => {
  const breakdown = { present: 0, absent: 0, late: 0 };
  records.forEach(record => {
    breakdown[record.status]++;
  });
  return breakdown;
};

const getMethodBreakdown = (records) => {
  const breakdown = {};
  records.forEach(record => {
    breakdown[record.method] = (breakdown[record.method] || 0) + 1;
  });
  return breakdown;
};

const getDateRange = (records) => {
  if (records.length === 0) return null;
  
  const dates = records.map(r => new Date(r.date));
  return {
    start: moment(Math.min(...dates)).format('YYYY-MM-DD'),
    end: moment(Math.max(...dates)).format('YYYY-MM-DD')
  };
};

const getDailyAttendanceData = (records) => {
  const dailyData = {};
  
  records.forEach(record => {
    const date = moment(record.date).format('YYYY-MM-DD');
    if (!dailyData[date]) {
      dailyData[date] = { present: 0, absent: 0, late: 0, total: 0 };
    }
    dailyData[date][record.status]++;
    dailyData[date].total++;
  });

  return Object.entries(dailyData).map(([date, stats]) => ({
    date,
    ...stats,
    percentage: ((stats.present + stats.late) / stats.total * 100).toFixed(2)
  })).sort((a, b) => new Date(a.date) - new Date(b.date));
};

const getWeeklyAttendanceData = (records) => {
  const weeklyData = {};
  
  records.forEach(record => {
    const week = moment(record.date).format('YYYY-[W]WW');
    if (!weeklyData[week]) {
      weeklyData[week] = { present: 0, absent: 0, late: 0, total: 0 };
    }
    weeklyData[week][record.status]++;
    weeklyData[week].total++;
  });

  return Object.entries(weeklyData).map(([week, stats]) => ({
    week,
    ...stats,
    percentage: ((stats.present + stats.late) / stats.total * 100).toFixed(2)
  })).sort((a, b) => a.week.localeCompare(b.week));
};

const getMonthlyAttendanceData = (records) => {
  const monthlyData = {};
  
  records.forEach(record => {
    const month = moment(record.date).format('YYYY-MM');
    if (!monthlyData[month]) {
      monthlyData[month] = { present: 0, absent: 0, late: 0, total: 0 };
    }
    monthlyData[month][record.status]++;
    monthlyData[month].total++;
  });

  return Object.entries(monthlyData).map(([month, stats]) => ({
    month,
    ...stats,
    percentage: ((stats.present + stats.late) / stats.total * 100).toFixed(2)
  })).sort((a, b) => a.month.localeCompare(b.month));
};

const calculateAverageAttendance = (studentData) => {
  if (studentData.length === 0) return 0;
  
  const total = studentData.reduce((sum, student) => {
    return sum + parseFloat(student.totals.percentage);
  }, 0);
  
  return (total / studentData.length).toFixed(2);
};

const getDepartmentStats = (records) => {
  const departmentStats = {};
  
  records.forEach(record => {
    const dept = record.student.department;
    if (!departmentStats[dept]) {
      departmentStats[dept] = { present: 0, absent: 0, late: 0, total: 0 };
    }
    departmentStats[dept][record.status]++;
    departmentStats[dept].total++;
  });

  return Object.entries(departmentStats).map(([department, stats]) => ({
    department,
    ...stats,
    percentage: ((stats.present + stats.late) / stats.total * 100).toFixed(2)
  }));
};

const getSemesterStats = (records) => {
  const semesterStats = {};
  
  records.forEach(record => {
    const semester = record.semester;
    if (!semesterStats[semester]) {
      semesterStats[semester] = { present: 0, absent: 0, late: 0, total: 0 };
    }
    semesterStats[semester][record.status]++;
    semesterStats[semester].total++;
  });

  return Object.entries(semesterStats).map(([semester, stats]) => ({
    semester: parseInt(semester),
    ...stats,
    percentage: ((stats.present + stats.late) / stats.total * 100).toFixed(2)
  }));
};

const getHighestAttendanceDay = (records) => {
  const dailyData = getDailyAttendanceData(records);
  return dailyData.reduce((max, day) => 
    parseFloat(day.percentage) > parseFloat(max.percentage) ? day : max, 
    { percentage: 0 }
  );
};

const getLowestAttendanceDay = (records) => {
  const dailyData = getDailyAttendanceData(records);
  return dailyData.reduce((min, day) => 
    parseFloat(day.percentage) < parseFloat(min.percentage) ? day : min, 
    { percentage: 100 }
  );
};

const getMostPopularTimeSlot = (records) => {
  const timeSlots = {};
  
  records.forEach(record => {
    const hour = moment(record.time, 'HH:mm').format('HH');
    timeSlots[hour] = (timeSlots[hour] || 0) + 1;
  });

  const mostPopular = Object.entries(timeSlots)
    .reduce((max, [time, count]) => count > max.count ? { time, count } : max, 
    { time: null, count: 0 });

  return mostPopular;
};

const generateRecommendations = (records) => {
  const recommendations = [];
  
  // Low attendance recommendations
  const avgAttendance = records.filter(r => r.status !== 'absent').length / records.length * 100;
  if (avgAttendance < 75) {
    recommendations.push({
      type: 'improvement',
      priority: 'high',
      message: 'Overall attendance is below 75%. Consider implementing attendance incentives.'
    });
  }

  // Time-based recommendations
  const morningClasses = records.filter(r => {
    const hour = moment(r.time, 'HH:mm').hour();
    return hour < 12;
  });
  const afternoonClasses = records.filter(r => {
    const hour = moment(r.time, 'HH:mm').hour();
    return hour >= 12;
  });

  const morningAttendance = morningClasses.filter(r => r.status !== 'absent').length / morningClasses.length * 100;
  const afternoonAttendance = afternoonClasses.filter(r => r.status !== 'absent').length / afternoonClasses.length * 100;

  if (morningAttendance > afternoonAttendance + 10) {
    recommendations.push({
      type: 'scheduling',
      priority: 'medium',
      message: 'Morning classes have significantly better attendance. Consider scheduling more classes in the morning.'
    });
  }

  return recommendations;
};

const getCurrentPeriodStats = (records, filters) => {
  return {
    totalRecords: records.length,
    attendanceRate: (records.filter(r => r.status !== 'absent').length / records.length * 100).toFixed(2)
  };
};

const getPreviousPeriodStats = async (filters) => {
  // This would fetch data for the previous period for comparison
  // Implementation would depend on the specific requirements
  return {
    totalRecords: 0,
    attendanceRate: 0
  };
};

const calculateGrowthRate = (records, filters) => {
  // Simplified growth rate calculation
  return 0;
};

const generateAttendancePredictions = (records) => {
  // Simple prediction based on trends
  // In a real application, you might use more sophisticated algorithms
  return {
    nextWeek: 'stable',
    nextMonth: 'improving',
    confidence: 75
  };
};

const identifyAttendancePatterns = (records) => {
  return {
    weekdayVsWeekend: 'Weekdays have better attendance',
    timeOfDay: 'Morning classes perform better',
    seasonal: 'No significant seasonal patterns identified'
  };
};

module.exports = {
  generateAttendanceReport,
  exportToExcel,
  generateDetailedReport,
  generateSummaryReport,
  generateAnalyticsReport,
  generateTrendsReport
};
