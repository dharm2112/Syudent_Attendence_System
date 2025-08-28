const express = require('express');
const Subject = require('../models/Subject');
const User = require('../models/User');
const { 
  authenticateToken, 
  requireTeacherOrAdmin, 
  requireAdmin 
} = require('../middleware/auth');
const router = express.Router();

// @route   GET /api/subjects
// @desc    Get all subjects
// @access  Private
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 10, 
      department, 
      semester, 
      academicYear, 
      teacherId,
      search 
    } = req.query;

    // Build query
    const query = { isActive: true };
    
    if (department) query.department = department;
    if (semester) query.semester = parseInt(semester);
    if (academicYear) query.academicYear = academicYear;
    if (teacherId) query.teacher = teacherId;
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Get subjects with pagination
    const subjects = await Subject.find(query)
      .populate('teacher', 'name email')
      .populate('enrolledStudents', 'name email studentId')
      .sort({ name: 1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Get total count
    const totalSubjects = await Subject.countDocuments(query);

    res.json({
      success: true,
      data: {
        subjects,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalSubjects / limit),
          totalSubjects,
          hasNextPage: page < Math.ceil(totalSubjects / limit),
          hasPrevPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error('Get Subjects Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching subjects'
    });
  }
});

// @route   GET /api/subjects/:id
// @desc    Get subject by ID
// @access  Private
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const subject = await Subject.findById(req.params.id)
      .populate('teacher', 'name email')
      .populate('enrolledStudents', 'name email studentId department semester');

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found'
      });
    }

    res.json({
      success: true,
      data: { subject }
    });

  } catch (error) {
    console.error('Get Subject Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching subject'
    });
  }
});

// @route   POST /api/subjects
// @desc    Create new subject
// @access  Private (Admin only)
router.post('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const {
      name,
      code,
      description,
      teacherId,
      department,
      semester,
      academicYear,
      credits,
      schedule,
      qrCodeSettings
    } = req.body;

    // Input validation
    if (!name || !code || !teacherId || !department || !semester || !academicYear || !credits) {
      return res.status(400).json({
        success: false,
        message: 'Name, code, teacher, department, semester, academic year, and credits are required'
      });
    }

    // Check if teacher exists
    const teacher = await User.findById(teacherId);
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(400).json({
        success: false,
        message: 'Invalid teacher ID'
      });
    }

    // Check if subject code already exists
    const existingSubject = await Subject.findOne({ code: code.toUpperCase() });
    if (existingSubject) {
      return res.status(400).json({
        success: false,
        message: 'Subject code already exists'
      });
    }

    // Create subject
    const subject = new Subject({
      name: name.trim(),
      code: code.toUpperCase().trim(),
      description: description?.trim(),
      teacher: teacherId,
      department: department.trim(),
      semester: parseInt(semester),
      academicYear,
      credits: parseInt(credits),
      schedule: schedule || [],
      qrCodeSettings: qrCodeSettings || {}
    });

    await subject.save();

    // Populate the saved subject
    await subject.populate('teacher', 'name email');

    res.status(201).json({
      success: true,
      message: 'Subject created successfully',
      data: { subject }
    });

  } catch (error) {
    console.error('Create Subject Error:', error);
    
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
      message: 'Server error while creating subject'
    });
  }
});

// @route   PUT /api/subjects/:id
// @desc    Update subject
// @access  Private (Admin or assigned teacher)
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const subject = await Subject.findById(req.params.id);
    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found'
      });
    }

    // Check permission
    if (req.user.role !== 'admin' && req.user._id.toString() !== subject.teacher.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Only admins or assigned teachers can update subjects.'
      });
    }

    const {
      name,
      description,
      teacherId,
      department,
      semester,
      academicYear,
      credits,
      schedule,
      qrCodeSettings,
      isActive
    } = req.body;

    // Update fields
    if (name) subject.name = name.trim();
    if (description !== undefined) subject.description = description?.trim();
    if (teacherId && req.user.role === 'admin') {
      // Verify teacher exists
      const teacher = await User.findById(teacherId);
      if (!teacher || teacher.role !== 'teacher') {
        return res.status(400).json({
          success: false,
          message: 'Invalid teacher ID'
        });
      }
      subject.teacher = teacherId;
    }
    if (department && req.user.role === 'admin') subject.department = department.trim();
    if (semester && req.user.role === 'admin') subject.semester = parseInt(semester);
    if (academicYear && req.user.role === 'admin') subject.academicYear = academicYear;
    if (credits && req.user.role === 'admin') subject.credits = parseInt(credits);
    if (schedule) subject.schedule = schedule;
    if (qrCodeSettings) subject.qrCodeSettings = { ...subject.qrCodeSettings, ...qrCodeSettings };
    if (isActive !== undefined && req.user.role === 'admin') subject.isActive = isActive;

    await subject.save();

    // Populate the updated subject
    await subject.populate('teacher', 'name email');

    res.json({
      success: true,
      message: 'Subject updated successfully',
      data: { subject }
    });

  } catch (error) {
    console.error('Update Subject Error:', error);
    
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
      message: 'Server error while updating subject'
    });
  }
});

// @route   DELETE /api/subjects/:id
// @desc    Delete subject
// @access  Private (Admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const subject = await Subject.findById(req.params.id);
    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found'
      });
    }

    // Soft delete by setting isActive to false
    subject.isActive = false;
    await subject.save();

    res.json({
      success: true,
      message: 'Subject deleted successfully'
    });

  } catch (error) {
    console.error('Delete Subject Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting subject'
    });
  }
});

// @route   POST /api/subjects/:id/enroll
// @desc    Enroll student in subject
// @access  Private (Admin or Teacher)
router.post('/:id/enroll', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { studentIds } = req.body;

    if (!studentIds || !Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Student IDs array is required'
      });
    }

    const subject = await Subject.findById(req.params.id);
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
        message: 'Access denied. You can only enroll students in your assigned subjects.'
      });
    }

    // Verify all student IDs exist and are students
    const students = await User.find({ 
      _id: { $in: studentIds }, 
      role: 'student',
      isActive: true 
    });

    if (students.length !== studentIds.length) {
      return res.status(400).json({
        success: false,
        message: 'Some student IDs are invalid or inactive'
      });
    }

    // Add students to subject (avoid duplicates)
    const newStudents = studentIds.filter(id => 
      !subject.enrolledStudents.includes(id)
    );

    subject.enrolledStudents.push(...newStudents);
    await subject.save();

    // Populate the updated subject
    await subject.populate('enrolledStudents', 'name email studentId');

    res.json({
      success: true,
      message: `${newStudents.length} student(s) enrolled successfully`,
      data: { 
        subject,
        enrolledCount: newStudents.length 
      }
    });

  } catch (error) {
    console.error('Enroll Student Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while enrolling students'
    });
  }
});

// @route   DELETE /api/subjects/:id/enroll/:studentId
// @desc    Remove student from subject
// @access  Private (Admin or Teacher)
router.delete('/:id/enroll/:studentId', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const { id: subjectId, studentId } = req.params;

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
        message: 'Access denied. You can only remove students from your assigned subjects.'
      });
    }

    // Remove student from subject
    const studentIndex = subject.enrolledStudents.findIndex(
      id => id.toString() === studentId
    );

    if (studentIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'Student not found in this subject'
      });
    }

    subject.enrolledStudents.splice(studentIndex, 1);
    await subject.save();

    res.json({
      success: true,
      message: 'Student removed from subject successfully'
    });

  } catch (error) {
    console.error('Remove Student Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing student'
    });
  }
});

// @route   GET /api/subjects/my-subjects
// @desc    Get subjects for current user (teacher or student)
// @access  Private
router.get('/my/subjects', authenticateToken, async (req, res) => {
  try {
    let subjects;

    if (req.user.role === 'teacher') {
      // Get subjects assigned to teacher
      subjects = await Subject.getByTeacher(req.user._id);
    } else if (req.user.role === 'student') {
      // Get subjects student is enrolled in
      subjects = await Subject.find({ 
        enrolledStudents: req.user._id,
        isActive: true 
      })
      .populate('teacher', 'name email')
      .sort({ name: 1 });
    } else if (req.user.role === 'admin') {
      // Admins can see all subjects
      subjects = await Subject.find({ isActive: true })
        .populate('teacher', 'name email')
        .populate('enrolledStudents', 'name email studentId')
        .sort({ name: 1 });
    }

    res.json({
      success: true,
      data: { subjects }
    });

  } catch (error) {
    console.error('Get My Subjects Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching subjects'
    });
  }
});

module.exports = router;
