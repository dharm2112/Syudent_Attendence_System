const express = require('express');
const Notification = require('../models/Notification');
const { authenticateToken, requireTeacherOrAdmin } = require('../middleware/auth');
const router = express.Router();

// @route   GET /api/notifications
// @desc    Get notifications for current user
// @access  Private
router.get('/', authenticateToken, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      unreadOnly = false,
      type,
      priority
    } = req.query;

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      unreadOnly: unreadOnly === 'true',
      type,
      priority
    };

    // Get notifications for user
    const notifications = await Notification.getForUser(req.user._id, options);

    // Get total count
    const totalQuery = { recipient: req.user._id };
    if (options.unreadOnly) totalQuery.isRead = false;
    if (options.type) totalQuery.type = options.type;
    if (options.priority) totalQuery.priority = options.priority;

    const totalNotifications = await Notification.countDocuments(totalQuery);

    // Get unread count
    const unreadCount = await Notification.getUnreadCount(req.user._id);

    res.json({
      success: true,
      data: {
        notifications,
        unreadCount,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(totalNotifications / limit),
          totalNotifications,
          hasNextPage: page < Math.ceil(totalNotifications / limit),
          hasPrevPage: page > 1
        }
      }
    });

  } catch (error) {
    console.error('Get Notifications Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching notifications'
    });
  }
});

// @route   GET /api/notifications/unread-count
// @desc    Get unread notification count
// @access  Private
router.get('/unread-count', authenticateToken, async (req, res) => {
  try {
    const unreadCount = await Notification.getUnreadCount(req.user._id);

    res.json({
      success: true,
      data: { unreadCount }
    });

  } catch (error) {
    console.error('Get Unread Count Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching unread count'
    });
  }
});

// @route   GET /api/notifications/:id
// @desc    Get specific notification
// @access  Private
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id)
      .populate('sender', 'name email role');

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if user is the recipient
    if (notification.recipient.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only view your own notifications.'
      });
    }

    // Mark as read if not already read
    if (!notification.isRead) {
      await notification.markAsRead();
    }

    res.json({
      success: true,
      data: { notification }
    });

  } catch (error) {
    console.error('Get Notification Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching notification'
    });
  }
});

// @route   POST /api/notifications
// @desc    Create new notification (Admin/Teacher only)
// @access  Private (Teacher, Admin)
router.post('/', authenticateToken, requireTeacherOrAdmin, async (req, res) => {
  try {
    const {
      recipientIds,
      type,
      title,
      message,
      priority = 'medium',
      actionRequired = false,
      actionUrl,
      expiresAt,
      channels = ['in_app'],
      data = {}
    } = req.body;

    // Input validation
    if (!recipientIds || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Recipient IDs array is required'
      });
    }

    if (!type || !title || !message) {
      return res.status(400).json({
        success: false,
        message: 'Type, title, and message are required'
      });
    }

    // Create notifications for each recipient
    const notifications = recipientIds.map(recipientId => ({
      recipient: recipientId,
      sender: req.user._id,
      type,
      title: title.trim(),
      message: message.trim(),
      priority,
      actionRequired,
      actionUrl,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      channels,
      data
    }));

    const createdNotifications = await Notification.createBulk(notifications);

    res.status(201).json({
      success: true,
      message: `${createdNotifications.length} notification(s) created successfully`,
      data: { 
        count: createdNotifications.length,
        notifications: createdNotifications 
      }
    });

  } catch (error) {
    console.error('Create Notification Error:', error);
    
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
      message: 'Server error while creating notification'
    });
  }
});

// @route   PUT /api/notifications/:id/read
// @desc    Mark notification as read
// @access  Private
router.put('/:id/read', authenticateToken, async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if user is the recipient
    if (notification.recipient.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only mark your own notifications as read.'
      });
    }

    await notification.markAsRead();

    res.json({
      success: true,
      message: 'Notification marked as read'
    });

  } catch (error) {
    console.error('Mark Notification Read Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while marking notification as read'
    });
  }
});

// @route   PUT /api/notifications/mark-all-read
// @desc    Mark all notifications as read
// @access  Private
router.put('/mark-all-read', authenticateToken, async (req, res) => {
  try {
    const result = await Notification.markAsRead(req.user._id);

    res.json({
      success: true,
      message: 'All notifications marked as read',
      data: { 
        modifiedCount: result.modifiedCount 
      }
    });

  } catch (error) {
    console.error('Mark All Read Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while marking all notifications as read'
    });
  }
});

// @route   PUT /api/notifications/mark-selected-read
// @desc    Mark selected notifications as read
// @access  Private
router.put('/mark-selected-read', authenticateToken, async (req, res) => {
  try {
    const { notificationIds } = req.body;

    if (!notificationIds || !Array.isArray(notificationIds)) {
      return res.status(400).json({
        success: false,
        message: 'Notification IDs array is required'
      });
    }

    const result = await Notification.markAsRead(req.user._id, notificationIds);

    res.json({
      success: true,
      message: 'Selected notifications marked as read',
      data: { 
        modifiedCount: result.modifiedCount 
      }
    });

  } catch (error) {
    console.error('Mark Selected Read Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while marking selected notifications as read'
    });
  }
});

// @route   DELETE /api/notifications/:id
// @desc    Delete notification
// @access  Private
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found'
      });
    }

    // Check if user is the recipient or sender
    const canDelete = notification.recipient.toString() === req.user._id.toString() ||
                     (notification.sender && notification.sender.toString() === req.user._id.toString()) ||
                     req.user.role === 'admin';

    if (!canDelete) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only delete your own notifications.'
      });
    }

    await Notification.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: 'Notification deleted successfully'
    });

  } catch (error) {
    console.error('Delete Notification Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting notification'
    });
  }
});

// @route   DELETE /api/notifications/bulk-delete
// @desc    Delete multiple notifications
// @access  Private
router.delete('/bulk-delete', authenticateToken, async (req, res) => {
  try {
    const { notificationIds } = req.body;

    if (!notificationIds || !Array.isArray(notificationIds)) {
      return res.status(400).json({
        success: false,
        message: 'Notification IDs array is required'
      });
    }

    // Find notifications and verify ownership
    const notifications = await Notification.find({
      _id: { $in: notificationIds }
    });

    const ownedNotifications = notifications.filter(notification => {
      return notification.recipient.toString() === req.user._id.toString() ||
             (notification.sender && notification.sender.toString() === req.user._id.toString()) ||
             req.user.role === 'admin';
    });

    if (ownedNotifications.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No notifications found or access denied'
      });
    }

    const ownedIds = ownedNotifications.map(n => n._id);
    const result = await Notification.deleteMany({
      _id: { $in: ownedIds }
    });

    res.json({
      success: true,
      message: `${result.deletedCount} notification(s) deleted successfully`,
      data: { 
        deletedCount: result.deletedCount 
      }
    });

  } catch (error) {
    console.error('Bulk Delete Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while deleting notifications'
    });
  }
});

// @route   GET /api/notifications/types
// @desc    Get notification types and their descriptions
// @access  Private
router.get('/meta/types', authenticateToken, async (req, res) => {
  try {
    const notificationTypes = {
      attendance_marked: {
        description: 'Attendance has been marked',
        icon: 'check',
        color: 'green'
      },
      attendance_reminder: {
        description: 'Reminder to mark attendance',
        icon: 'bell',
        color: 'blue'
      },
      low_attendance_warning: {
        description: 'Low attendance warning',
        icon: 'warning',
        color: 'red'
      },
      class_cancelled: {
        description: 'Class has been cancelled',
        icon: 'x',
        color: 'red'
      },
      schedule_change: {
        description: 'Schedule has been changed',
        icon: 'calendar',
        color: 'orange'
      },
      system_announcement: {
        description: 'System announcement',
        icon: 'megaphone',
        color: 'purple'
      },
      profile_updated: {
        description: 'Profile has been updated',
        icon: 'user',
        color: 'blue'
      },
      password_changed: {
        description: 'Password has been changed',
        icon: 'key',
        color: 'green'
      }
    };

    res.json({
      success: true,
      data: { notificationTypes }
    });

  } catch (error) {
    console.error('Get Notification Types Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching notification types'
    });
  }
});

// @route   POST /api/notifications/broadcast
// @desc    Broadcast notification to all users or specific role
// @access  Private (Admin only)
router.post('/broadcast', authenticateToken, async (req, res) => {
  try {
    // Only admin can broadcast
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required'
      });
    }

    const {
      targetRole, // 'all', 'student', 'teacher'
      type = 'system_announcement',
      title,
      message,
      priority = 'medium',
      channels = ['in_app'],
      expiresAt,
      data = {}
    } = req.body;

    if (!title || !message) {
      return res.status(400).json({
        success: false,
        message: 'Title and message are required'
      });
    }

    // Get target users
    let userQuery = { isActive: true };
    if (targetRole && targetRole !== 'all') {
      userQuery.role = targetRole;
    }

    const targetUsers = await Notification.collection.db
      .collection('users')
      .find(userQuery, { projection: { _id: 1 } })
      .toArray();

    if (targetUsers.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No target users found'
      });
    }

    // Create notifications
    const notifications = targetUsers.map(user => ({
      recipient: user._id,
      sender: req.user._id,
      type,
      title: title.trim(),
      message: message.trim(),
      priority,
      channels,
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      data: {
        ...data,
        broadcast: true,
        targetRole: targetRole || 'all'
      }
    }));

    const createdNotifications = await Notification.createBulk(notifications);

    res.status(201).json({
      success: true,
      message: `Broadcast sent to ${createdNotifications.length} user(s)`,
      data: { 
        count: createdNotifications.length,
        targetRole: targetRole || 'all'
      }
    });

  } catch (error) {
    console.error('Broadcast Notification Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while broadcasting notification'
    });
  }
});

// @route   GET /api/notifications/stats
// @desc    Get notification statistics (Admin only)
// @access  Private (Admin only)
router.get('/admin/stats', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Admin access required'
      });
    }

    const { timeframe = '30d' } = req.query;

    // Calculate date range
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
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get statistics
    const totalNotifications = await Notification.countDocuments({
      createdAt: { $gte: startDate }
    });

    const readNotifications = await Notification.countDocuments({
      createdAt: { $gte: startDate },
      isRead: true
    });

    const typeStats = await Notification.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    const priorityStats = await Notification.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: '$priority',
          count: { $sum: 1 }
        }
      }
    ]);

    const dailyStats = await Notification.aggregate([
      { $match: { createdAt: { $gte: startDate } } },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }
          },
          total: { $sum: 1 },
          read: { $sum: { $cond: ['$isRead', 1, 0] } }
        }
      },
      { $sort: { '_id.date': 1 } }
    ]);

    const stats = {
      timeframe,
      overview: {
        total: totalNotifications,
        read: readNotifications,
        unread: totalNotifications - readNotifications,
        readRate: totalNotifications > 0 ? 
          ((readNotifications / totalNotifications) * 100).toFixed(2) + '%' : '0%'
      },
      byType: typeStats.reduce((acc, stat) => {
        acc[stat._id] = stat.count;
        return acc;
      }, {}),
      byPriority: priorityStats.reduce((acc, stat) => {
        acc[stat._id] = stat.count;
        return acc;
      }, {}),
      daily: dailyStats.map(day => ({
        date: day._id.date,
        total: day.total,
        read: day.read,
        unread: day.total - day.read
      }))
    };

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Get Notification Stats Error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching notification statistics'
    });
  }
});

module.exports = router;
