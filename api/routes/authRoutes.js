const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const requireAdmin = require('../middleware/requireAdmin');
const requireAdminOrRegistrar = require('../middleware/requireAdminOrRegistrar');
const requireRegistrar = require('../middleware/requireRegistrar');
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


router.post("/login", authController.login);
router.post("/register", authController.register);
router.get('/check-email', authController.checkEmailAvailability);
router.get("/next-id/:role", requireAdmin, authController.getNextEmployeeId);
router.get("/pending", requireAdmin, authController.getPendingUsers);
router.put("/approve/:id", requireAdmin, authController.approveUser);
router.delete("/decline/:id", requireAdmin, authController.declineUser);
router.get("/profile/:id", authController.getProfile);
router.put("/profile/:id", authController.updateProfile);
router.get("/profile/:id/notification-preferences", authController.getNotificationPreferences);
router.put("/profile/:id/notification-preferences", authController.updateNotificationPreferences);
router.post("/change-password", authController.changePassword);

// Password Reset Routes (Legacy - Admin Approval)
router.post("/request-reset", authController.requestPasswordReset);
router.get("/reset-requests", requireAdmin, authController.getPasswordResetRequests);
router.put("/approve-reset/:id", requireAdmin, authController.approvePasswordReset);
router.put("/deny-reset/:id", requireAdmin, authController.denyPasswordReset);
router.post("/check-reset-status", authController.checkPasswordResetStatus);
router.post("/reset-password", authController.resetPassword);

// Password Reset Routes (New - PIN Based)
router.post("/request-reset-pin", authController.requestPasswordResetPin);
router.post("/verify-pin", authController.verifyPin);

// Guest self-account deletion (PIN-protected)
router.post('/account-deletion/request-pin', authController.requestGuestAccountDeletionPin);
router.post('/account-deletion/verify-pin', authController.verifyGuestAccountDeletionPin);
router.delete('/account-deletion/:id', authController.deleteOwnGuestAccount);

// Email Verification Routes (for Guest Registration)
router.post("/request-email-verification-pin", authController.requestEmailVerificationPin);
router.post("/verify-email-pin", authController.verifyEmailPin);



router.get('/users', requireAdminOrRegistrar, async (req, res) => {
    let client;
    try {
        client = await getConnection();
        
        // Check if email query parameter is provided
        const { email } = req.query;
        
        let query;
        let params = [];
        
        if (email) {
            // Filter by email (case-insensitive)
            query = `SELECT id, first_name, middle_name, last_name, extension_name, email, 
                    personal_email, id_number, employee_number, contact_number, gender, birthday, address,
                    role, is_active, is_approved, created_at 
             FROM users WHERE LOWER(email) = LOWER($1)`;
            params = [email];
        } else {
            // Return all users
            query = `SELECT id, first_name, middle_name, last_name, extension_name, email, 
                    personal_email, id_number, employee_number, contact_number, gender, birthday, address,
                    role, is_active, is_approved, created_at 
             FROM users ORDER BY id ASC`;
        }
        
        const result = await client.query(query, params);
        res.json(result.rows);
    } catch (err) {
        console.error("Fetch users error:", err);
        res.status(500).json({ error: "Database error" });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});




router.get('/students', requireAdminOrRegistrar, async (req, res) => {
    let client;
    try {
        client = await getConnection();
        const result = await client.query(
            `SELECT id, first_name, middle_name, last_name, extension_name, email, 
                    personal_email, id_number, contact_number, gender, birthday, address,
                    is_active, is_approved, status 
             FROM users WHERE role = 'student' ORDER BY id ASC`
        );
        
        // Debug logging
        console.log(`Fetched ${result.rows.length} students`);
        if (result.rows.length > 0) {
            console.log('First student sample:', {
                id: result.rows[0].id,
                name: `${result.rows[0].first_name} ${result.rows[0].last_name}`,
                role: result.rows[0].role,
                id_number: result.rows[0].id_number
            });
        }
        
        res.json(result.rows);
    } catch (err) {
        console.error("Fetch students error:", err);
        res.status(500).json({ error: "Database error" });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});


router.get('/logs', requireAdmin, async (req, res) => {
    let client;
    try {
        client = await getConnection();
        const rawLimit = parseInt(req.query.limit, 10);
        const rawOffset = parseInt(req.query.offset, 10);
        const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 1000) : 500;
        const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

        const [logsResult, totalResult] = await Promise.all([
            client.query(
                                `SELECT l.id, l.action, l.target, l.created_at, l.performed_by, l.performed_by_role,
                                                actor.employee_number AS performed_by_employee_number
                                     FROM audit_logs l
                            LEFT JOIN LATERAL (
                                                 SELECT u.employee_number
                                                     FROM users u
                                                    WHERE LOWER(REGEXP_REPLACE(TRIM(COALESCE(l.performed_by, '')), '\\s+', ' ', 'g')) IN (
                                                                        LOWER(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name, u.extension_name)), '\\s+', ' ', 'g')),
                                                                        LOWER(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.first_name, u.last_name, u.extension_name)), '\\s+', ' ', 'g')),
                                                                        LOWER(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), '\\s+', ' ', 'g'))
                                                                )
                                                        AND LOWER(COALESCE(u.role, '')) = LOWER(COALESCE(l.performed_by_role, ''))
                                                    ORDER BY u.id DESC
                                                    LIMIT 1
                                     ) actor ON TRUE
                  ORDER BY created_at DESC
                  LIMIT $1 OFFSET $2`,
                [limit, offset]
            ),
            client.query('SELECT COUNT(*)::int AS total FROM audit_logs')
        ]);

        res.json({
            logs: logsResult.rows,
            total: totalResult.rows[0]?.total || 0,
            limit,
            offset,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});


router.get('/logs/registrar', requireRegistrar, async (req, res) => {
    let client;
    try {
        client = await getConnection();
        const rawLimit = parseInt(req.query.limit, 10);
        const rawOffset = parseInt(req.query.offset, 10);
        const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 1000) : 500;
        const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

        const [logsResult, totalResult] = await Promise.all([
            client.query(
                `SELECT l.id, l.action, l.target, l.created_at, l.performed_by, l.performed_by_role,
                        actor.employee_number AS performed_by_employee_number
                   FROM audit_logs l
              LEFT JOIN LATERAL (
                         SELECT u.employee_number
                           FROM users u
                                                    WHERE LOWER(REGEXP_REPLACE(TRIM(COALESCE(l.performed_by, '')), '\\s+', ' ', 'g')) IN (
                                                                        LOWER(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.first_name, u.middle_name, u.last_name, u.extension_name)), '\\s+', ' ', 'g')),
                                                                        LOWER(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.first_name, u.last_name, u.extension_name)), '\\s+', ' ', 'g')),
                                                                        LOWER(REGEXP_REPLACE(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), '\\s+', ' ', 'g'))
                                                                )
                            AND LOWER(COALESCE(u.role, '')) = LOWER(COALESCE(l.performed_by_role, ''))
                          ORDER BY u.id DESC
                          LIMIT 1
                   ) actor ON TRUE
                  WHERE LOWER(COALESCE(l.performed_by_role, '')) = 'registrar'
                  ORDER BY l.created_at DESC
                  LIMIT $1 OFFSET $2`,
                [limit, offset]
            ),
            client.query(
                `SELECT COUNT(*)::int AS total
                   FROM audit_logs
                  WHERE LOWER(COALESCE(performed_by_role, '')) = 'registrar'`
            )
        ]);

        res.json({
            logs: logsResult.rows,
            total: totalResult.rows[0]?.total || 0,
            limit,
            offset,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});


router.put('/toggle-status/:id', requireAdmin, async (req, res) => {
    let client;
    try {
        const { id } = req.params;
        const { is_active } = req.body;
        
        client = await getConnection();
        
        // Update user status
        await client.query(
            'UPDATE users SET is_active = $1 WHERE id = $2',
            [is_active, id]
        );
        
        // Add audit log
        await client.query(
            'INSERT INTO audit_logs (action, target) VALUES ($1, $2)',
            [is_active ? 'User Activated' : 'User Suspended', `User ID: ${id}`]
        );

        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});

// Delete user endpoint
router.delete('/delete-user/:id', requireAdmin, async (req, res) => {
    let client;
    try {
        const { id } = req.params;
        
        client = await getConnection();
        await client.query('BEGIN');

        // Get user info for audit log before deleting
        const userResult = await client.query(
            'SELECT first_name, last_name FROM users WHERE id = $1',
            [id]
        );

        if (userResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Detach appointments from this user (preserve history, remove FK reference)
        await client.query('UPDATE appointments SET user_id = NULL WHERE user_id = $1', [id]);

        // Remove password reset requests (no CASCADE defined)
        await client.query('DELETE FROM password_reset_requests WHERE user_id = $1', [id]);

        // Now safe to delete the user
        await client.query('DELETE FROM users WHERE id = $1', [id]);

        // Audit log
        const { first_name, last_name } = userResult.rows[0];
        await client.query(
            'INSERT INTO audit_logs (action, target) VALUES ($1, $2)',
            ['User Deleted', `${first_name} ${last_name}`]
        );

        await client.query('COMMIT');
        res.json({ success: true, message: 'User deleted successfully' });
    } catch (err) {
        if (client) await client.query('ROLLBACK').catch(() => {});
        console.error('Delete user error:', err);
        res.status(500).json({ success: false, message: err.message });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});

// User statistics endpoint
router.get('/stats', requireAdmin, async (req, res) => {
    let client;
    try {
        client = await getConnection();
        
        // Get active users by role
        const roleStatsResult = await client.query(`
            SELECT role, COUNT(*) as count 
            FROM users 
            WHERE is_active = true 
            GROUP BY role
        `);
        
        // Get total active users
        const totalActiveResult = await client.query(`
            SELECT COUNT(*) as total 
            FROM users 
            WHERE is_active = true
        `);
        
        // Get total users (including inactive)
        const totalUsersResult = await client.query(`
            SELECT COUNT(*) as total 
            FROM users
        `);
        
        // Format the response
        const stats = {
            byRole: {},
            totalActive: parseInt(totalActiveResult.rows[0].total),
            totalUsers: parseInt(totalUsersResult.rows[0].total)
        };
        
        roleStatsResult.rows.forEach(row => {
            stats.byRole[row.role] = parseInt(row.count);
        });
        
        res.json(stats);
    } catch (err) {
        console.error("Stats error:", err);
        res.status(500).json({ error: err.message });
    } finally {
        if (client) await client.end().catch(e => console.error('Disconnect error:', e.message));
    }
});


module.exports = router;
