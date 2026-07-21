const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');

// Get all notifications for a user
router.get('/user/:userId', notificationController.getNotifications);

// Get unread notification count
router.get('/user/:userId/unread-count', notificationController.getUnreadCount);

// Mark notification as read
router.put('/:notificationId/mark-read', notificationController.markAsRead);

// Mark all notifications as read
router.put('/user/:userId/mark-all-read', notificationController.markAllAsRead);

// Create a new notification
router.post('/', notificationController.createNotification);

// Delete a notification
router.delete('/:notificationId', notificationController.deleteNotification);

// Clear all notifications for a user
router.delete('/user/:userId/clear-all', notificationController.clearAllNotifications);

module.exports = router;
