const nodemailer = require('nodemailer');
const { pool } = require('./db');

const SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '465', 10);
const SMTP_SECURE = String(process.env.SMTP_SECURE || (SMTP_PORT === 465 ? 'true' : 'false')).toLowerCase() === 'true';
const SMTP_REQUIRE_TLS = String(process.env.SMTP_REQUIRE_TLS || (SMTP_SECURE ? 'false' : 'true')).toLowerCase() === 'true';
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const SMTP_FROM = process.env.SMTP_FROM || 'DigiReg <no-reply@example.com>';

const createSmtpTransporter = (overrides = {}) => {
  const auth = SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined;

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    requireTLS: SMTP_REQUIRE_TLS,
    pool: true,
    maxConnections: 2,
    maxMessages: 100,
    // Prefer IPv4 to avoid occasional IPv6 DNS/route delays in local networks.
    family: 4,
    auth,
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 9000,
    tls: { rejectUnauthorized: false, minVersion: 'TLSv1.2' },
    ...overrides,
  });
};

// Persistent pooled transporter — one TCP+TLS connection is reused across all
// sends instead of paying the full STARTTLS handshake cost every time.
// This makes emails go out in ~1s rather than 5–30s.
const transporter = createSmtpTransporter({
  maxConnections: 2, // Shared lane for non-critical emails
});

// Dedicated lane for critical security emails (PINs) so they don't queue behind
// high-volume status updates.
const criticalTransporter = createSmtpTransporter({
  maxConnections: 3,
  connectionTimeout: 4000,
  greetingTimeout: 4000,
  socketTimeout: 7000,
});

const createFreshCriticalTransporter = () => createSmtpTransporter({
  pool: false,
  connectionTimeout: 4000,
  greetingTimeout: 4000,
  socketTimeout: 7000,
});

// Smoke-test credentials once on startup
transporter.verify()
  .then(() => console.log('SMTP ready (pooled connection established)'))
  .catch(err => {
    const detail = err.errors ? err.errors.map(e => e.message).join('; ') : err.message;
    console.error('SMTP credential check failed:', detail || err.code || err);
  });

criticalTransporter.verify()
  .then(() => console.log('SMTP critical lane ready'))
  .catch(err => {
    const detail = err.errors ? err.errors.map(e => e.message).join('; ') : err.message;
    console.error('SMTP critical lane check failed:', detail || err.code || err);
  });


// Retry wrapper: tries up to 3 times with 2s delay between attempts
const sendWithRetry = async (mailOptions, label = 'email', options = {}) => {
  const {
    maxAttempts = 3,
    retryDelayMs = 2000,
    transport = transporter,
  } = options;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const info = await transport.sendMail(mailOptions);
      console.log(`[email] ${label} sent (attempt ${attempt}):`, info.messageId);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      console.error(`[email] ${label} attempt ${attempt} failed: ${err.message}`);
      if (attempt < maxAttempts) await new Promise(r => setTimeout(r, retryDelayMs));
      else throw err;
    }
  }
};

// Critical security/identity emails (PIN, verification) must never depend on
// user notification preferences. These are always sent when requested.
const sendCriticalEmail = async (mailOptions, label = 'critical-email') => {
  const startedAt = Date.now();
  const criticalMail = {
    ...mailOptions,
    priority: 'high',
    headers: {
      ...(mailOptions.headers || {}),
      'X-Priority': '1',
      'Importance': 'High',
      'X-MSMail-Priority': 'High',
    },
  };

  try {
    const result = await sendWithRetry(criticalMail, label, {
      transport: criticalTransporter,
      maxAttempts: 1,
      retryDelayMs: 0,
    });
    console.log(`[email] ${label} handoff_ms=${Date.now() - startedAt}`);
    return result;
  } catch (firstErr) {
    console.warn(`[email] ${label} pooled-critical failed, trying fresh SMTP connection: ${firstErr.message}`);

    const freshTransport = createFreshCriticalTransporter();
    try {
      const result = await sendWithRetry(criticalMail, label, {
        transport: freshTransport,
        maxAttempts: 1,
        retryDelayMs: 0,
      });
      console.log(`[email] ${label} handoff_ms=${Date.now() - startedAt} (fresh-connection)`);
      return result;
    } finally {
      try { await freshTransport.close(); } catch (_) {}
    }
  }
};

const shouldSendAppointmentEmail = async (to, status) => {
  const isEnabled = (value, fallback = true) => {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      const v = value.trim().toLowerCase();
      if (['false', 'f', '0', 'no', 'off'].includes(v)) return false;
      if (['true', 't', '1', 'yes', 'on'].includes(v)) return true;
    }
    return Boolean(value);
  };

  try {
    if (!to) return true;
    const client = await pool.connect();
    try {
      const result = await client.query(
        `SELECT u.id,
                COALESCE(unp.status_updates, TRUE) AS status_updates,
                COALESCE(unp.ready_pickup, TRUE) AS ready_pickup
           FROM users u
           LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
          WHERE LOWER(u.email) = LOWER($1)
             OR LOWER(COALESCE(u.personal_email, '')) = LOWER($1)
          ORDER BY CASE WHEN LOWER(u.email) = LOWER($1) THEN 0 ELSE 1 END, u.id ASC
          LIMIT 1`,
        [to]
      );

      if (result.rows.length === 0) return true;

      const prefs = result.rows[0];
      const normalizedStatus = String(status || '').toLowerCase();
      const isReadyPickupType = ['for_claiming', 'ready', 'for pickup'].includes(normalizedStatus);
      const statusUpdatesEnabled = isEnabled(prefs.status_updates, true);
      const readyPickupEnabled = isEnabled(prefs.ready_pickup, true);

      if (isReadyPickupType) return readyPickupEnabled;
      return statusUpdatesEnabled;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('[EMAIL PREF] Preference check failed, defaulting to send:', err.message);
    return true;
  }
};

/**
 * Send PIN email for password reset
 * @param {string} to - Recipient email address
 * @param {string} pin - 6-digit PIN code
 * @param {string} firstName - User's first name
 */
const sendPinEmail = async (to, pin, firstName) => {
  console.log(`[PIN-TERMINAL] password-reset to ${to}: ${pin}`);
  const mailOptions = {
    from: '"DigiReg" <jdmangibin@gmail.com>',

    to,
    subject: 'Password Reset PIN - DigiReg',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #333; text-align: center;">Password Reset Request</h2>
        <p>Hi <strong>${firstName}</strong>,</p>
        <p>We received a request to reset your password for the DigiReg system.</p>
        <p>Your verification PIN is:</p>
        <div style="background-color: #f5f5f5; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0;">
          <h1 style="color: #1976d2; font-size: 36px; margin: 0; letter-spacing: 8px;">${pin}</h1>
        </div>
        <p style="color: #666; font-size: 14px;">This PIN will expire in <strong>15 minutes</strong>.</p>
        <p style="color: #666; font-size: 14px;">If you didn't request this password reset, please ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">DigiReg - Automated Email</p>
      </div>
    `
  };

  try {
    return await sendCriticalEmail(mailOptions, 'password-reset-PIN');
  } catch (error) {
    console.error('Error sending PIN email:', error.message);
    console.log(`[PIN-FALLBACK] password-reset to ${to}: ${pin}`);
    throw error;
  }
};

/**
 * Send PIN email for email verification during registration
 * @param {string} to - Recipient email address
 * @param {string} pin - 6-digit PIN code
 * @param {string} firstName - User's first name
 */
const sendEmailVerificationPin = async (to, pin, firstName) => {
  console.log(`[PIN-TERMINAL] email-verification to ${to}: ${pin}`);
  const mailOptions = {
    from: '"DigiReg" <jdmangibin@gmail.com>',

    to,
    subject: 'Email Verification PIN - DigiReg',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #333; text-align: center;">Email Verification</h2>
        <p>Hi <strong>${firstName}</strong>,</p>
        <p>Thank you for registering with DigiReg. Please verify your email address to complete your registration.</p>
        <p>Your verification PIN is:</p>
        <div style="background-color: #e3f2fd; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0; border: 2px solid #1976d2;">
          <h1 style="color: #1976d2; font-size: 36px; margin: 0; letter-spacing: 8px;">${pin}</h1>
        </div>
        <p style="color: #666; font-size: 14px;">This PIN will expire in <strong>15 minutes</strong>.</p>
        <p style="color: #666; font-size: 14px;">If you didn't create an account with DigiReg, please ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">DigiReg - Automated Email</p>
      </div>
    `
  };

  try {
    return await sendCriticalEmail(mailOptions, 'email-verification-PIN');
  } catch (error) {
    console.error('Error sending email verification PIN:', error.message);
    console.log(`[PIN-FALLBACK] email-verification to ${to}: ${pin}`);
    throw error;
  }
};



/**
 * Send password reset confirmation email
 * @param {string} to - Recipient email address
 * @param {string} firstName - User's first name
 */
const sendPasswordResetConfirmation = async (to, firstName) => {
  const mailOptions = {
    from: '"DigiReg" <jdmangibin@gmail.com>',

    to,
    subject: 'Password Reset Successful - DigiReg',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #4caf50; text-align: center;">Password Reset Successful</h2>
        <p>Hi <strong>${firstName}</strong>,</p>
        <p>Your password has been successfully reset.</p>
        <p>You can now log in to the DigiReg System with your new password.</p>
        <div style="background-color: #e8f5e9; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p style="margin: 0; color: #2e7d32;"><strong>✓</strong> Password updated successfully</p>
        </div>
        <p style="color: #666; font-size: 14px;">If you didn't make this change, please contact the system administrator immediately.</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">DigiReg - Automated Email</p>
      </div>
    `
  };

  try {
    return await sendWithRetry(mailOptions, 'password-reset-confirmation');
  } catch (error) {
    console.error('Error sending confirmation email:', error.message);
    throw error;
  }
};

/**
 * Send PIN email for guest account deletion confirmation.
 * @param {string} to
 * @param {string} pin
 * @param {string} firstName
 */
const sendAccountDeletionPinEmail = async (to, pin, firstName) => {
  console.log(`[PIN-TERMINAL] account-deletion to ${to}: ${pin}`);
  const mailOptions = {
    from: '"DigiReg" <jdmangibin@gmail.com>',
    to,
    subject: 'Account Deletion PIN - DigiReg',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #991b1b; text-align: center;">Guest Account Deletion Verification</h2>
        <p>Hi <strong>${firstName}</strong>,</p>
        <p>You requested to delete your DigiReg guest account. To continue, use this PIN:</p>
        <div style="background-color: #fee2e2; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0; border: 2px solid #ef4444;">
          <h1 style="color: #b91c1c; font-size: 36px; margin: 0; letter-spacing: 8px;">${pin}</h1>
        </div>
        <p style="color: #666; font-size: 14px;">This PIN expires in <strong>10 minutes</strong>.</p>
        <p style="color: #666; font-size: 14px;">If this wasn't you, please ignore this email and do not share this PIN.</p>
        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
        <p style="color: #999; font-size: 12px; text-align: center;">DigiReg - Automated Email</p>
      </div>
    `
  };

  try {
    return await sendCriticalEmail(mailOptions, 'guest-account-deletion-PIN');
  } catch (error) {
    console.error('Error sending guest account deletion PIN email:', error.message);
    console.log(`[PIN-FALLBACK] account-deletion to ${to}: ${pin}`);
    throw error;
  }
};

/**
 * Send account approval email with next-step instructions.
 * @param {string} to
 * @param {string} firstName
 * @param {string} role
 */
const sendAccountApprovalEmail = async (to, firstName, role = 'guest') => {
  const normalizedRole = String(role || 'guest').toLowerCase();
  const roleLabel = normalizedRole === 'student' ? 'Student' : normalizedRole === 'guest' ? 'Guest' : 'User';

  const mailOptions = {
    from: '"DigiReg" <jdmangibin@gmail.com>',
    to,
    subject: 'Account Approved - DigiReg',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #166534; padding: 20px; text-align: center;">
          <h2 style="color: #fff; margin: 0; font-size: 22px;">DigiReg Registrar System</h2>
          <p style="color: #bbf7d0; margin: 4px 0 0; font-size: 13px;">Account Approval Notice</p>
        </div>
        <div style="padding: 28px 24px; background: #fff;">
          <h3 style="color: #166534; margin-top: 0;">✅ Your ${roleLabel} Account Is Approved</h3>
          <p>Hi <strong>${firstName}</strong>,</p>
          <p>Your DigiReg account has been approved by the administrator. You can now log in.</p>

          <div style="background-color: #ecfdf3; padding: 16px 20px; border-radius: 8px; margin: 16px 0; border-left: 4px solid #16a34a;">
            <p style="margin: 0; color: #14532d;"><strong>Important:</strong> Before requesting credentials, please complete your profile information first (contact number, gender, birthday, and address).</p>
          </div>

          <p style="color: #555;">Once your information is complete, you may proceed with credential requests in the app/portal.</p>
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
          <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">DigiReg - Do not reply to this automated message</p>
        </div>
      </div>
    `
  };

  try {
    return await sendWithRetry(mailOptions, 'account-approved');
  } catch (error) {
    console.error('Error sending account approval email:', error.message);
    throw error;
  }
};

/**
 * Send appointment status update email
 * @param {string} to - Recipient email
 * @param {string} firstName - User's first name
 * @param {string} docType - Document type (appointment purpose)
 * @param {string} status - New status
 * @param {string} [adminComment] - Optional admin comment/reason
 * @param {string|number} [paymentAmount] - Payment amount (used for payment_pending status)
 */
const sendAppointmentStatusEmail = async (to, firstName, docType, status, adminComment, paymentAmount, claimingDeadline = null) => {
  const allowed = await shouldSendAppointmentEmail(to, status);
  if (!allowed) {
    console.log(`[EMAIL PREF] Blocked appointment email for ${to} (status=${status})`);
    return { success: false, skipped: true, reason: 'preference-disabled' };
  }

  const formattedAmount = paymentAmount ? `₱${parseFloat(paymentAmount).toFixed(2)}` : '(see app)';
  const statusConfig = {
    pending: {
      subject: 'Request Received – DigiReg',
      color: '#1565c0',
      bgColor: '#e3f2fd',
      icon: '📋',
      title: 'We Received Your Credential Request',
      message: `Your credential request for <strong>${docType}</strong> has been <strong>successfully submitted</strong> and is now <strong>pending review</strong> by the Registrar's Office.`,
      extra: 'You will be notified by email once your request has been reviewed. Processing typically takes 3–5 working days.'
    },
    approved: {
      subject: 'Request Approved – DigiReg',
      color: '#2e7d32',
      bgColor: '#e8f5e9',
      icon: '✅',
      title: 'Your Request Has Been Approved!',
      message: `Your credential request for <strong>${docType}</strong> has been <strong>approved</strong> by the Registrar's Office.`,
      extra: 'The registrar will prepare your documents. You will receive another email once they are ready for pickup.'
    },
    rejected: {
      subject: 'Credential Request Update – DigiReg',
      color: '#c62828',
      bgColor: '#ffebee',
      icon: '❌',
      title: 'Request Declined',
      message: `Your credential request for <strong>${docType}</strong> has been <strong>declined</strong>.`,
      extra: adminComment ? `<strong>Reason:</strong> ${adminComment}` : "Please contact the Registrar's Office for more information."
    },
    completed: {
      subject: 'Request Completed – DigiReg',
      color: '#1565c0',
      bgColor: '#e3f2fd',
      icon: '🎉',
      title: 'Request Completed',
      message: `Your credential request for <strong>${docType}</strong> has been marked as <strong>completed</strong>.`,
      extra: 'Thank you for using DigiReg! We hope you received your document successfully.'
    },
    cancelled: {
      subject: 'Request Cancelled – DigiReg',
      color: '#e65100',
      bgColor: '#fff3e0',
      icon: '⚠️',
      title: 'Request Cancelled',
      message: `Your credential request for <strong>${docType}</strong> has been <strong>cancelled</strong>.`,
      extra: adminComment ? `<strong>Reason:</strong> ${adminComment}` : "Please contact the Registrar's Office for more information."
    },
    processing: {
      subject: 'Request Now Being Processed – DigiReg',
      color: '#f57f17',
      bgColor: '#fffde7',
      icon: '🔄',
      title: 'Request in Progress',
      message: `Your credential request for <strong>${docType}</strong> is now being <strong>processed</strong>.`,
      extra: 'You will receive another email once your document is ready for pickup.'
    },
    incomplete: {
      subject: 'Incomplete Requirements – Action Required | DigiReg',
      color: '#b45309',
      bgColor: '#fef3c7',
      icon: '⚠️',
      title: 'Incomplete Requirements',
      message: `Your credential request for <strong>${docType}</strong> could not be processed today due to <strong>incomplete requirements</strong>.`,
      extra: adminComment
        ? `<strong>Missing / Incomplete:</strong><br>${adminComment.replace(/\n/g, '<br>')}` +
          '<br><br>Please return to the Registrar\'s Office with the complete requirements during office hours (Mon–Fri, 8:00 AM – 5:00 PM). Your request is still on file — no need to rebook.'
        : 'Please return with the complete requirements. Your request is still on file — no need to rebook.'
    },
    for_claiming: {
      subject: 'Your Documents Are Ready for Pickup – DigiReg',
      color: '#e65100',
      bgColor: '#fff3e0',
      icon: '🏫',
      title: 'Your Documents Are Ready for Pickup!',
      message: `Your credential request for <strong>${docType}</strong> is ready and waiting for you at the <strong>Registrar\'s Office</strong>.`,
      extra: 'Please visit during office hours (<strong>Mon–Fri, 8:00 AM – 5:00 PM</strong>) and bring a <strong>valid ID</strong> to claim your documents.<br><br>' +
        (claimingDeadline
          ? `⏰ <strong style="color:#b45309">Claim by: <u>${claimingDeadline}</u></strong> — your request will be <strong>automatically cancelled</strong> if documents are not claimed by this date.`
          : 'Documents not claimed within 7 days may be automatically cancelled.')
    },
    no_show: {
      subject: 'Missed Pickup – Waiting for Claiming Mark – DigiReg',
      color: '#b45309',
      bgColor: '#fff7ed',
      icon: '🏫',
      title: 'Missed Pickup — Await Registrar Action',
      message: `You were marked as <strong>no-show</strong> for your credential request: <strong>${docType}</strong>. Your previously scheduled pickup has been cleared.`,
      extra: (adminComment
        ? `<strong>Note from Registrar:</strong> ${adminComment}<br><br>`
        : '') +
        `The 7-day auto-cancel countdown starts only after the registrar marks your request as <strong>for claiming</strong>.<br><br>` +
        `Please wait for the next status update and prepare a valid ID for walk-in claiming.<br><br>` +
        `Office hours: <strong>Mon–Fri, 8:00 AM – 5:00 PM</strong>.`
    },
    payment_pending: {
      subject: 'Payment Required (24-Hour Deadline) – DigiReg',
      color: '#92400e',
      bgColor: '#fef3c7',
      icon: '💳',
      title: 'Payment Required — 24-Hour Deadline',
      message: `Your request for <strong>${docType}</strong> requires a payment of <strong>${formattedAmount}</strong> before your documents can be processed.`,
      extra: `<strong style="color:#dc2626">⏰ You have 24 hours to submit your payment proof.</strong> If payment is not received within 24 hours, your request will be <strong>automatically cancelled</strong>.<br><br>Please open the <strong>DigiReg app</strong> or web portal, find your appointment, and tap the <strong>Payment</strong> button to submit your Payment Reference number and Proof of Payment. Processing will begin once the Registrar confirms your payment.`
    },
    payment_verified: {
      subject: 'Payment Confirmed – Request Approved | DigiReg',
      color: '#166534',
      bgColor: '#dcfce7',
      icon: '✅',
      title: 'Payment Confirmed — Request Approved',
      message: `Your payment for <strong>${docType}</strong> has been <strong>verified</strong> by the Registrar's Office.`,
      extra: 'Your request is now officially approved and your documents are now being prepared. You will receive another update once they are ready for pickup.'
    },
    payment_waived: {
      subject: 'Credentials Now Free – DigiReg',
      color: '#166534',
      bgColor: '#dcfce7',
      icon: '🎉',
      title: 'Your Credentials Are Now Free',
      message: `Great news! Your request for <strong>${docType}</strong> is now marked as <strong>FREE</strong>.`,
      extra: `You no longer need to submit payment. You can now open DigiReg and <strong>book your date and time</strong> for processing/pickup.`
    },
    availability_rescheduled: {
      subject: 'Availability Date Updated – DigiReg',
      color: '#1d4ed8',
      bgColor: '#dbeafe',
      icon: '📅',
      title: 'Availability Date Updated',
      message: `The Registrar has updated the availability date for your request: <strong>${docType}</strong>.`,
      extra: `${adminComment ? `<strong>Update:</strong> ${adminComment}<br><br>` : ''}Please review the updated availability in DigiReg and schedule your pickup again if needed.`
    }
  };

  const cfg = statusConfig[status ? status.toLowerCase() : ''];
  if (!cfg) return; // No email for statuses not in the list (e.g. "pending")

  const mailOptions = {
    from: '"DigiReg" <jdmangibin@gmail.com>',
    to,
    subject: cfg.subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #1b5e20; padding: 20px; text-align: center;">
          <h2 style="color: #fff; margin: 0; font-size: 22px;">DigiReg Registrar System</h2>
          <p style="color: #a5d6a7; margin: 4px 0 0; font-size: 13px;">Automated Notification</p>
        </div>
        <div style="padding: 28px 24px; background: #fff;">
          <h3 style="color: ${cfg.color}; margin-top: 0;">${cfg.icon} ${cfg.title}</h3>
          <p>Hi <strong>${firstName}</strong>,</p>
          <div style="background-color: ${cfg.bgColor}; padding: 16px 20px; border-radius: 8px; margin: 16px 0; border-left: 4px solid ${cfg.color};">
            <p style="margin: 0; color: #333;">${cfg.message}</p>
          </div>
          <p style="color: #555;">${cfg.extra}</p>
          <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 20px 0;">
          <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">DigiReg – Do not reply to this automated message</p>
        </div>
      </div>
    `
  };

  try {
    return await sendWithRetry(mailOptions, `appointment-status-${status}`);
  } catch (error) {
    console.error('Error sending appointment status email:', error.message);
    // Non-fatal — don't throw so the status update still succeeds
  }
};

module.exports = {
  sendPinEmail,
  sendEmailVerificationPin,
  sendPasswordResetConfirmation,
  sendAccountDeletionPinEmail,
  sendAccountApprovalEmail,
  sendAppointmentStatusEmail,
  SMTP_FROM
};
