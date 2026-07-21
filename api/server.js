// Load environment variables FIRST - before any other imports
const path = require('path');
const fs = require('fs');

// Try to find and load .env file
const envPaths = [
  path.join(__dirname, '.env'),           // Same directory
  path.join(__dirname, '..', '.env'),     // Parent directory
  '.env',                                  // Current working directory
  path.join(process.cwd(), '.env')         // Explicit cwd
];

let envLoaded = false;
for (const envPath of envPaths) {
  if (fs.existsSync(envPath)) {
    console.log(`Found .env file at: ${envPath}`);
    require("dotenv").config({ path: envPath });
    envLoaded = true;
    break;
  }
}

if (!envLoaded) {
  console.warn("⚠️  No .env file found! Using default values.");
}

// Debug: Show what env vars are loaded (hide password)
console.log("Environment check:");
console.log("  PG_HOST:", process.env.PG_HOST || "(not set, using default)");
console.log("  PG_PORT:", process.env.PG_PORT || "(not set, using default)");
console.log("  PG_USER:", process.env.PG_USER || "(not set, using default)");
console.log("  PG_PASSWORD:", process.env.PG_PASSWORD ? "**** (set)" : "(not set, using default)");
console.log("  PG_DATABASE:", process.env.PG_DATABASE || "(not set, using default)");

const express = require("express");
const cors = require("cors");
const app = express();
const appointmentRoutes = require("./routes/appointmentRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

// Now load database config (after dotenv is loaded)
require("./config/db");

app.use(cors());
app.use(express.json());

// Request logger middleware
const logsDir = path.join(__dirname, '../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${req.method} ${req.path}\n`;
  fs.appendFileSync(path.join(logsDir, 'server.log'), logMessage);
  console.log(`${timestamp} ${req.method} ${req.path}`);
  next();
});
 
app.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.use('/uploads/id-photos', express.static(path.join(__dirname, '../uploads/id-photos')));
app.use("/api/appointments", appointmentRoutes);
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/notifications", notificationRoutes);
app.use("/api/settings", require("./routes/settingsRoutes"));

// ── Payment deadline auto-cancel scheduler ──
// Runs every 5 minutes. Cancels appointments where payment_deadline has passed
// and payment_status is still 'pending' (no proof uploaded).
const { pool } = require('./config/db');
const { sendAppointmentStatusEmail } = require('./config/email');

const DEFAULT_AUTO_NO_SHOW_GRACE_MINUTES = 20;
const DEFAULT_AUTO_FOR_CLAIMING_DELAY_MINUTES = 10;
const AUTO_NO_SHOW_COMMENT_PREFIX = 'Automatically marked as no-show: pickup window passed by';

const getAutoNoShowGraceMinutes = async (client) => {
  try {
    const result = await client.query(
      `SELECT value
         FROM system_settings
        WHERE key = 'auto_no_show_grace_minutes'
        LIMIT 1`
    );
    const raw = result.rows?.[0]?.value;
    const parsed = Number.parseInt(String(raw ?? ''), 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 24 * 60) {
      return DEFAULT_AUTO_NO_SHOW_GRACE_MINUTES;
    }
    return parsed;
  } catch (err) {
    // system_settings may be unavailable during startup; keep scheduler resilient.
    console.warn('[AUTO-NO-SHOW] Grace setting unavailable, using default:', err.message);
    return DEFAULT_AUTO_NO_SHOW_GRACE_MINUTES;
  }
};

const getAutoForClaimingDelayMinutes = async (client) => {
  try {
    const result = await client.query(
      `SELECT value
         FROM system_settings
        WHERE key = 'auto_for_claiming_delay_minutes'
        LIMIT 1`
    );
    const raw = result.rows?.[0]?.value;
    const parsed = Number.parseInt(String(raw ?? ''), 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 24 * 60) {
      return DEFAULT_AUTO_FOR_CLAIMING_DELAY_MINUTES;
    }
    return parsed;
  } catch (err) {
    console.warn('[AUTO-FOR-CLAIMING] Delay setting unavailable, using default:', err.message);
    return DEFAULT_AUTO_FOR_CLAIMING_DELAY_MINUTES;
  }
};

const formatUsDate = (value) => {
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
    }).format(new Date(value));
  } catch {
    return null;
  }
};

// Detect missed ready-for-pickup appointments after pickup_time + grace period,
// then move in two phases:
// 1) ready -> no_show
// 2) no_show -> for_claiming (starts 7-day claiming countdown)
const autoHandleMissedPickups = async () => {
  let client;
  try {
    client = await pool.connect();
    const graceMinutes = await getAutoNoShowGraceMinutes(client);
    const forClaimingDelayMinutes = await getAutoForClaimingDelayMinutes(client);

    const missedReady = await client.query(
      `SELECT a.id, a.user_id, a.purpose, a.student_pickup_date, a.pickup_time,
              u.email, u.first_name,
              COALESCE(unp.status_updates, TRUE) AS status_updates,
              COALESCE(unp.ready_pickup, TRUE) AS ready_pickup
         FROM appointments a
         JOIN users u ON a.user_id = u.id
         LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
        WHERE a.status = 'ready'
          AND a.student_pickup_date IS NOT NULL
          AND a.pickup_time IS NOT NULL
          AND (a.student_pickup_date::timestamp + a.pickup_time::time + make_interval(mins => $1::int))
              <= (NOW() AT TIME ZONE 'Asia/Manila')`,
      [graceMinutes]
    );

    for (const row of missedReady.rows) {
      const reason = `${AUTO_NO_SHOW_COMMENT_PREFIX} ${graceMinutes} minute(s).`;
      const update = await client.query(
        `UPDATE appointments
            SET status = 'no_show',
                claiming_deadline = NULL,
                admin_comment = CASE
                  WHEN admin_comment IS NULL OR btrim(admin_comment) = '' THEN $1
                  WHEN position($1 in admin_comment) > 0 THEN admin_comment
                  ELSE admin_comment || E'\n' || $1
                END,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
            AND status = 'ready'
        RETURNING id, purpose, user_id`,
        [reason, row.id]
      );

      if (update.rowCount === 0) {
        continue;
      }

      const updated = update.rows[0];
      console.log(`[AUTO-NO-SHOW] Appointment #${updated.id} auto-transitioned to no_show (grace=${graceMinutes}m)`);

      try {
        await client.query(
          `INSERT INTO notifications (user_id, message, type)
           VALUES ($1, $2, $3)`,
          [
            updated.user_id,
            `⏰ You missed your scheduled pickup for "${updated.purpose}". It was marked as no-show automatically.`,
            'no_show'
          ]
        );
      } catch (notifErr) {
        console.error(`[AUTO-NO-SHOW] Notification insert error for #${updated.id}:`, notifErr.message);
      }
    }

    const autoNoShowForClaiming = await client.query(
      `SELECT a.id, a.user_id, a.purpose,
              u.email, u.first_name,
              COALESCE(unp.status_updates, TRUE) AS status_updates,
              COALESCE(unp.ready_pickup, TRUE) AS ready_pickup
         FROM appointments a
         JOIN users u ON a.user_id = u.id
         LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
        WHERE a.status = 'no_show'
          AND a.updated_at + make_interval(mins => $1::int) <= NOW()
          AND a.admin_comment ILIKE $2`,
      [forClaimingDelayMinutes, `${AUTO_NO_SHOW_COMMENT_PREFIX}%`]
    );

    for (const row of autoNoShowForClaiming.rows) {
      const reason = `Automatically moved to for claiming ${forClaimingDelayMinutes} minute(s) after auto no-show.`;
      const update = await client.query(
        `UPDATE appointments
            SET status = 'for_claiming',
                claiming_deadline = NOW() + INTERVAL '7 days',
                admin_comment = CASE
                  WHEN admin_comment IS NULL OR btrim(admin_comment) = '' THEN $1
                  WHEN position($1 in admin_comment) > 0 THEN admin_comment
                  ELSE admin_comment || E'\n' || $1
                END,
                updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
            AND status = 'no_show'
        RETURNING id, purpose, user_id, claiming_deadline`,
        [reason, row.id]
      );

      if (update.rowCount === 0) {
        continue;
      }

      const updated = update.rows[0];
      const claimingDeadlineLabel = formatUsDate(updated.claiming_deadline) || 'the next 7 days';
      console.log(`[AUTO-FOR-CLAIMING] Appointment #${updated.id} auto-transitioned to for_claiming (delay=${forClaimingDelayMinutes}m)`);

      if (row.ready_pickup !== false) {
        sendAppointmentStatusEmail(
          row.email,
          row.first_name,
          updated.purpose,
          'for_claiming',
          reason,
          null,
          claimingDeadlineLabel
        ).catch(e => console.error(`[AUTO-FOR-CLAIMING] Email error for #${updated.id}:`, e.message));
      } else {
        console.log(`[EMAIL PREF] Skipped auto for_claiming email for user ${updated.user_id} (ready_pickup=false)`);
      }

      try {
        await client.query(
          `INSERT INTO notifications (user_id, message, type)
           VALUES ($1, $2, $3)`,
          [
            updated.user_id,
            `📦 Your request for "${updated.purpose}" is now FOR CLAIMING. Claim within 7 days (until ${claimingDeadlineLabel}) to avoid auto-cancellation.`,
            'for_claiming'
          ]
        );
      } catch (notifErr) {
        console.error(`[AUTO-FOR-CLAIMING] Notification insert error for #${updated.id}:`, notifErr.message);
      }
    }

    if (missedReady.rows.length > 0 || autoNoShowForClaiming.rows.length > 0) {
      console.log(
        `[AUTO-NO-SHOW] Processed ready->no_show=${missedReady.rows.length}, no_show->for_claiming=${autoNoShowForClaiming.rows.length}`
      );
    }
  } catch (err) {
    console.error('[AUTO-NO-SHOW] Error:', err.message);
  } finally {
    if (client) client.release();
  }
};

setInterval(autoHandleMissedPickups, 5 * 60 * 1000);
setTimeout(autoHandleMissedPickups, 15000);

const autoCancelExpiredPayments = async () => {
  try {
    const client = await pool.connect();
    // Find appointments past their payment deadline that haven't been paid or cancelled
    const expired = await client.query(
      `SELECT a.id, a.purpose, a.user_id, u.email, u.first_name,
              COALESCE(unp.status_updates, TRUE) AS status_updates
       FROM appointments a
       JOIN users u ON a.user_id = u.id
       LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
       WHERE a.payment_deadline IS NOT NULL
         AND a.payment_deadline < NOW()
         AND a.payment_status = 'pending'
         AND a.status NOT IN ('cancelled', 'completed', 'rejected')`
    );

    for (const row of expired.rows) {
      // Cancel the appointment
      await client.query(
        `UPDATE appointments SET status = 'cancelled', admin_comment = 'Automatically cancelled: payment not submitted within 24-hour deadline.', payment_deadline = NULL WHERE id = $1`,
        [row.id]
      );
      console.log(`[AUTO-CANCEL] Appointment #${row.id} cancelled (payment deadline expired)`);

      // Send cancellation email only when user enabled status update emails.
      if (row.status_updates !== false) {
        sendAppointmentStatusEmail(
          row.email, row.first_name, row.purpose, 'cancelled',
          'Automatically cancelled: payment was not submitted within the 24-hour deadline. You may submit a new request if needed.'
        ).catch(e => console.error(`[AUTO-CANCEL] Email error for #${row.id}:`, e.message));
      } else {
        console.log(`[EMAIL PREF] Skipped auto-cancel email for user ${row.user_id} (status_updates=false)`);
      }

      // Insert in-app notification
      try {
        await client.query(
          `INSERT INTO notifications (user_id, message, type) VALUES ($1, $2, $3)`,
          [row.user_id, `⚠️ Your request for "${row.purpose}" has been automatically cancelled because payment was not submitted within 24 hours.`, 'system']
        );
      } catch {}
    }

    client.release();
    if (expired.rows.length > 0) {
      console.log(`[AUTO-CANCEL] ${expired.rows.length} appointment(s) cancelled due to expired payment deadline`);
    }
  } catch (err) {
    console.error('[AUTO-CANCEL] Error:', err.message);
  }
};

// Run every 5 minutes
setInterval(autoCancelExpiredPayments, 5 * 60 * 1000);
// Also run once shortly after startup
setTimeout(autoCancelExpiredPayments, 10000);

// ── Backfill claiming_deadline for existing for_claiming rows ──
// Runs on startup AND every hour to catch any rows that missed the deadline
// (e.g. if the server was running old code when the status was set).
const backfillClaimingDeadlines = async () => {
  try {
    const client = await pool.connect();
    const result = await client.query(
      `UPDATE appointments
         SET claiming_deadline = NOW() + INTERVAL '7 days'
       WHERE status = 'for_claiming'
         AND claiming_deadline IS NULL`
    );
    if (result.rowCount > 0) {
      console.log(`[BACKFILL] Set claiming_deadline for ${result.rowCount} existing for_claiming appointment(s)`);
    }
    client.release();
  } catch (err) {
    console.error('[BACKFILL] Error:', err.message);
  }
};
setTimeout(backfillClaimingDeadlines, 5000);
setInterval(backfillClaimingDeadlines, 60 * 60 * 1000); // also run every hour

// ── Cleanup stale no_show claiming deadlines ──
// If legacy data has claiming_deadline set while status=no_show, clear it.
const clearNoShowClaimingDeadlines = async () => {
  try {
    const client = await pool.connect();
    const result = await client.query(
      `UPDATE appointments
         SET claiming_deadline = NULL
       WHERE status = 'no_show'
         AND claiming_deadline IS NOT NULL`
    );
    if (result.rowCount > 0) {
      console.log(`[CLEANUP] Cleared claiming_deadline for ${result.rowCount} no_show appointment(s)`);
    }
    client.release();
  } catch (err) {
    console.error('[CLEANUP] Error clearing no_show deadlines:', err.message);
  }
};
setTimeout(clearNoShowClaimingDeadlines, 7000);
setInterval(clearNoShowClaimingDeadlines, 60 * 60 * 1000);

// Cancels for_claiming appointments where the 7-day walk-in claiming_deadline has passed.
const autoCancelExpiredClaims = async () => {
  try {
    const client = await pool.connect();
    const expired = await client.query(
      `SELECT a.id, a.purpose, a.user_id, a.status, u.email, u.first_name,
              COALESCE(unp.status_updates, TRUE) AS status_updates
       FROM appointments a
       JOIN users u ON a.user_id = u.id
       LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
       WHERE a.claiming_deadline IS NOT NULL
         AND a.claiming_deadline < NOW()
         AND a.status = 'for_claiming'`
    );

    for (const row of expired.rows) {
      const reason = 'Automatically cancelled: documents were not claimed by the deadline.';
      await client.query(
        `UPDATE appointments SET status = 'cancelled',
          admin_comment = $1,
          claiming_deadline = NULL
         WHERE id = $2`,
        [reason, row.id]
      );
      console.log(`[AUTO-CANCEL CLAIMS] Appointment #${row.id} cancelled (claiming deadline expired, was ${row.status})`);

      if (row.status_updates !== false) {
        sendAppointmentStatusEmail(
          row.email, row.first_name, row.purpose, 'cancelled', reason
        ).catch(e => console.error(`[AUTO-CANCEL CLAIMS] Email error for #${row.id}:`, e.message));
      } else {
        console.log(`[EMAIL PREF] Skipped claim auto-cancel email for user ${row.user_id} (status_updates=false)`);
      }

      try {
        await client.query(
          `INSERT INTO notifications (user_id, message, type) VALUES ($1, $2, $3)`,
          [row.user_id, `⚠️ Your request for "${row.purpose}" has been automatically cancelled because documents were not claimed by the deadline.`, 'system']
        );
      } catch {}
    }

    client.release();
    if (expired.rows.length > 0) {
      console.log(`[AUTO-CANCEL CLAIMS] ${expired.rows.length} appointment(s) cancelled due to expired claiming deadline`);
    }
  } catch (err) {
    console.error('[AUTO-CANCEL CLAIMS] Error:', err.message);
  }
};

setInterval(autoCancelExpiredClaims, 5 * 60 * 1000);
setTimeout(autoCancelExpiredClaims, 12000);

// Prevent unhandled promise rejections (e.g. SMTP AggregateError) from crashing the process
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection (process kept alive):', reason?.message || reason);
});

app.listen(3000, '0.0.0.0', () => {
  console.log("Server is running on http://0.0.0.0:3000");
  console.log("Accessible from other devices on your network");
});