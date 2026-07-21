# DigiReg  Registrar Online Appointment Scheduling System

A full-stack appointment scheduling and credential-request system built for university registrars and educational institutions. Enables seamless booking, payment processing, document management, and automated status notifications.

##  Features

- **Appointment Scheduling**: Students book credential requests with automatic time-slot management
- **Payment Processing**: 24-hour payment deadline tracking with automatic cancellation  
- **Document Management**: Track credentials, upload ID photos and payment proofs
- **Role-Based Access**: Admin, registrar, student, and guest roles with granular permissions
- **Email Notifications**: Automated status updates and PIN-based password reset/verification
- **Auto-State Transitions**: Auto-cancel expired payments, auto-mark no-shows, auto-claim deadlines
- **Audit Logging**: Complete action history for compliance

##  Quick Start

### prerequisites
- Node.js 16+, npm
- PostgreSQL 12+
- Android Studio (for mobile development)
- Gmail/SMTP account

### 1. Setup Database
\\\ash
cd database
psql -U postgres -f registrar_system_pg.sql
\\\

### 2. Configure & Run API
\\\ash
cd api
npm install
cp .env.example .env
# Edit .env with your PG and SMTP credentials
npm run dev
# API runs on http://localhost:3000
\\\

### 3. Start Web Frontend
\\\ash
cd ../web
npm install
npm run dev
# Frontend runs on http://localhost:5173
\\\

### 4. Android App
Open \ndroid/\ folder in Android Studio and run.

##  Key API Endpoints

- **Appointments**: \GET/POST /api/appointments\, \PUT /:id\, \POST /:id/upload-proof\
- **Auth**: \POST /api/auth/login\, \POST /register\, \POST /request-reset-pin\
- **Notifications**: \GET /api/notifications/user/:userId\, \PUT /:id/mark-read\
- **Settings**: \GET/PUT /api/settings\

##  Security

Routes check headers:
- \x-user-id\  User ID
- \x-user-role\  Role (admin, registrar, student, guest)

##  Environment Variables

\\\
PG_HOST=localhost
PG_PORT=5432
PG_USER=postgres
PG_PASSWORD=yourpassword
PG_DATABASE=registrar_system_pg

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
SMTP_FROM=DigiReg <noreply@example.com>
\\\

##  Database

Core tables:
- \users\  Accounts (admin, registrar, student, guest)
- \ppointments\  Credential requests with payment/status tracking
- \documents\  Document types and requirements
- \
otifications\  User notifications
- \udit_logs\  System action history
- \system_settings\  Configuration

##  Deployment

Production:
\\\ash
# API
npm run start

# Web (build)
npm run build
npm run preview
\\\

##  License

Educational/institutional use. Add a license before public deployment (MIT, Apache 2.0, or custom).

---

**DigiReg**  Making registrar processes digital and transparent.
