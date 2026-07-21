const { Client } = require('pg');

// Direct database connection helper
const getConnection = async () => {
  const client = new Client({
    host: process.env.PG_HOST || '127.0.0.1',
    port: process.env.PG_PORT || 5432,
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || 'postgres',
    database: process.env.PG_DATABASE || 'registrar_system_pg',
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  return client;
};

// Get all notifications for a user
const getNotifications = async (req, res) => {
  const { userId } = req.params;
  
  if (!userId) {
    return res.status(400).json({ error: "User ID is required" });
  }
  
  let client;
  try {
    client = await getConnection();
    const result = await client.query(
      `SELECT id, user_id, title, message, type, is_read, action_url, created_at, updated_at 
       FROM notifications 
       WHERE user_id = $1 
       ORDER BY created_at DESC 
       LIMIT 50`,
      [userId]
    );
    
    res.json({ success: true, notifications: result.rows });
  } catch (err) {
    console.error("Error fetching notifications:", err);
    res.status(500).json({ error: err.message || "Failed to fetch notifications" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Get unread notification count
const getUnreadCount = async (req, res) => {
  const { userId } = req.params;
  
  if (!userId) {
    return res.status(400).json({ error: "User ID is required" });
  }
  
  let client;
  try {
    client = await getConnection();
    const result = await client.query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = $1 AND is_read = false',
      [userId]
    );
    
    res.json({ success: true, unreadCount: parseInt(result.rows[0].count) });
  } catch (err) {
    console.error("Error fetching unread count:", err);
    res.status(500).json({ error: err.message || "Failed to fetch unread count" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Mark notification as read
const markAsRead = async (req, res) => {
  const { notificationId } = req.params;
  
  if (!notificationId) {
    return res.status(400).json({ error: "Notification ID is required" });
  }
  
  let client;
  try {
    client = await getConnection();
    await client.query(
      'UPDATE notifications SET is_read = true, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [notificationId]
    );
    
    res.json({ success: true, message: "Notification marked as read" });
  } catch (err) {
    console.error("Error marking notification as read:", err);
    res.status(500).json({ error: err.message || "Failed to mark notification as read" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Mark all notifications as read
const markAllAsRead = async (req, res) => {
  const { userId } = req.params;
  
  if (!userId) {
    return res.status(400).json({ error: "User ID is required" });
  }
  
  let client;
  try {
    client = await getConnection();
    await client.query(
      'UPDATE notifications SET is_read = true, updated_at = CURRENT_TIMESTAMP WHERE user_id = $1 AND is_read = false',
      [userId]
    );
    
    res.json({ success: true, message: "All notifications marked as read" });
  } catch (err) {
    console.error("Error marking all notifications as read:", err);
    res.status(500).json({ error: err.message || "Failed to mark all notifications as read" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Create a notification
const createNotification = async (req, res) => {
  const { user_id, title, message, type, action_url } = req.body;
  
  if (!user_id || !title || !message) {
    return res.status(400).json({ error: "User ID, title, and message are required" });
  }
  
  let client;
  try {
    client = await getConnection();
    const result = await client.query(
      `INSERT INTO notifications (user_id, title, message, type, action_url, is_read) 
       VALUES ($1, $2, $3, $4, $5, false)
       RETURNING id, user_id, title, message, type, is_read, action_url, created_at`,
      [user_id, title, message, type || 'info', action_url || null]
    );
    
    res.json({ success: true, notification: result.rows[0] });
  } catch (err) {
    console.error("Error creating notification:", err);
    res.status(500).json({ error: err.message || "Failed to create notification" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Delete notification
const deleteNotification = async (req, res) => {
  const { notificationId } = req.params;
  
  if (!notificationId) {
    return res.status(400).json({ error: "Notification ID is required" });
  }
  
  let client;
  try {
    client = await getConnection();
    await client.query(
      'DELETE FROM notifications WHERE id = $1',
      [notificationId]
    );
    
    res.json({ success: true, message: "Notification deleted" });
  } catch (err) {
    console.error("Error deleting notification:", err);
    res.status(500).json({ error: err.message || "Failed to delete notification" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Clear all notifications for a user
const clearAllNotifications = async (req, res) => {
  const { userId } = req.params;
  
  if (!userId) {
    return res.status(400).json({ error: "User ID is required" });
  }
  
  let client;
  try {
    client = await getConnection();
    await client.query(
      'DELETE FROM notifications WHERE user_id = $1',
      [userId]
    );
    
    res.json({ success: true, message: "All notifications cleared" });
  } catch (err) {
    console.error("Error clearing notifications:", err);
    res.status(500).json({ error: err.message || "Failed to clear notifications" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  createNotification,
  deleteNotification,
  clearAllNotifications
};
