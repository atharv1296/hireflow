# HireFlow — Full-Stack Applicant Tracking System (ATS)

HireFlow is an internal Applicant Tracking System (ATS) built with the MERN stack (MongoDB, Express.js, React.js, Node.js) to manage an organization's end-to-end recruitment lifecycle—from job requisition approvals and a public careers portal to Kanban pipeline tracking, conflict-checked interview scheduling, structured interview scorecards, offer management, notifications, and role-scoped recruitment analytics.

Developed as part of the technical assessment for **Frigga Cloud Labs – Software Developer Intern**.

---

## Features & Functionality

### 1. Role-Based Access Control (RBAC)
- **Admin**: Full access to user accounts (including creating/modifying other admins), jobs, approvals, candidate pipelines, interviews, feedback, offers, CSV export, and organization-wide analytics.
- **HR**: Manages daily recruitment operations—jobs, approvals, non-admin users, candidates, pipeline stages, interview scheduling, offers, CSV exports, and recruitment analytics.
- **Hiring Manager**: Requests new job openings (created in `Draft` status pending HR/Admin approval), edits their own jobs, reviews candidates, schedules, and feedback for their jobs, and views scoped recruitment analytics.
- **Interviewer**: Restricted backend-enforced access to their assigned interviews, linked candidate summaries (with salary fields redacted), and interview scorecard submission/history.

### 2. Three Connected Platform Experiences
- **Public Company Website (`/`, `/about`, `/services`, `/contact`, `/privacy`, `/terms`)**: Corporate web presence introducing HireFlow's mission, capabilities, values, and MongoDB-backed contact inquiry intake (`POST /api/public/contact`), reviewed internally by Admin/HR under `/inquiries`.
- **Public Careers Portal (`/careers`, `/careers/jobs/:id`, `/careers/apply/:id`, `/careers/success`)**: Unauthenticated recruitment portal displaying only `open` roles with search, department/location/type filters, pagination, PDF resume autofill, optional confidential `currentSalary`, `noticePeriod`, and duplicate-safe submission confirmation.
- **Employee Portal & Integrated ATS (`/employee`, `/employee/login`, `/employee/dashboard`, plus `/dashboard`, `/inquiries`, etc.)**: Dedicated employee entry and login portal (with legacy `/login` and `/dashboard` aliases preserved) routing authenticated staff by role into their ATS workspace.

### 3. Core Recruitment Modules
- **Authentication & User Management**: JWT authentication, `bcryptjs` password hashing, active/inactive user enforcement, profile editing, password change, and user activation/deactivation (with self-deactivation guard).
- **Job Management**: Create, edit, approve/reopen/hold/close/delete jobs, salary & experience range validation, openings vs. filled tracking, and protection against deleting jobs with existing candidates.
- **Candidate Management & Resume Uploads**: Add/edit candidates, Multer memory-buffered PDF resume uploads stored directly in MongoDB GridFS (`resumes.files` / `resumes.chunks`) with extension, MIME, size (5 MB), and `%PDF-` magic-byte verification, secure authenticated resume streaming, duplicate prevention per job (by email or normalized phone), tags, talent pool, bulk rejection, and formula-safe CSV export.
- **Public Careers Portal**: Unauthenticated portal displaying only `open` roles with search, department/type filters, job detail pages, and PDF application forms.
- **Interactive Kanban Pipeline**: Drag-and-drop board built with `@hello-pangea/dnd` persisted in MongoDB. Enforces feedback requirement before moving to `Offer`, required rejection reason when moving to `Rejected`, and accepted offer requirement before moving to `Hired`.
- **Interview Scheduling & Conflict Detection**: List & monthly calendar views, round/mode management, and overlap conflict checking (`newStart < existingEnd && newEnd > existingStart` excluding cancelled interviews) on both creation and rescheduling.
- **Interview Feedback & Evaluation**: Assigned-interviewer-only feedback on completed interviews, 1–5 ratings across 4 criteria, `Hire` / `No Hire` / `Hold` recommendation, automatic `Candidate.avgScore` calculation, and side-by-side candidate evaluation comparison.
- **Offer Management**: Pending/Accepted/Declined/Withdrawn lifecycle. Accepting an offer atomically transitions the candidate to `Hired`, increments `Job.filled` exactly once, and auto-closes the job when `filled >= openings`.
- **Notes, Activity Timeline & Notifications**: Internal candidate notes, chronological audit timeline, and user-scoped in-app notifications with unread counts.
- **Email Verification & Automated Notification System**: Configurable SMTP (`nodemailer`) or Resend delivery, 14 branded HTML/text email templates, SHA-256 expiring candidate email verification (with rate-limited resend), employee account invitations & password resets, tokenized offer letters, internal HR/hiring-manager alerts sourced from MongoDB, idempotency keys, background retry queue, and Admin Email Logs management (`/emails`).
- **Dashboard & Analytics**: Recharts visualizations (recruitment funnel, applicants per job, application sources, interviewer workload), average time-to-hire, hiring conversion rate, and real-time recruitment bottleneck detection (stalled stages, awaiting feedback, expiring offers).

### 4. Advanced Recruitment Capabilities
- **PDF Resume Parsing**: Extracts name, email, phone, skills, education, and experience from uploaded PDFs via `pdf-parse` to auto-populate internal & public application forms for human review before validated persistence.
- **Explainable Candidate-Job Matching**: Calculates a transparent `0–100%` skill & experience match score, highlights matched and missing skills, and ranks applicants per job opening without conflating with interviewer evaluation scores or auto-rejecting candidates.
- **Side-by-Side Candidate Comparison**: Multi-select comparison matrix (`/candidates/compare`) comparing match %, matched/missing skills, experience, education, expected salary, interview ratings, and hiring recommendations.
- **Smart Interview Availability**: Displays interviewer busy slots and recommends conflict-free slots (`09:00–18:00`) during scheduling and rescheduling.
- **Immutable Audit Logs**: Admin-only read-only audit trail (`/audit-logs`) recording actors, actions, entity types, timestamps, and before/after value diffs across auth, user, job, candidate, interview, feedback, and offer operations.

---

## Technologies Used

- **Backend**: Node.js, Express.js, MongoDB, Mongoose, JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `express-validator`, `multer`, `nodemailer`, `pdf-parse`, `cors`, `dotenv`, `morgan`
- **Frontend**: React 18, Vite, React Router DOM, Axios, Tailwind CSS, Lucide React, `@hello-pangea/dnd`, Recharts
- **Testing**: Jest, Supertest, `mongodb-memory-server`

---

## Application Architecture

```text
HireFlow/
├── client/                     # React + Vite + Tailwind frontend
│   ├── src/
│   │   ├── api/                # Axios client, auth/jobs/applications API modules, secure blob resume helper
│   │   ├── components/         # Layout, company/*, careers/*, employee/*, common/*, UI primitives
│   │   ├── config/             # Configurable company profile & content (company.js)
│   │   ├── context/            # AuthContext & ToastContext
│   │   ├── layouts/            # PublicLayout, CareersLayout, EmployeeLayout
│   │   ├── pages/              # Company website, Careers portal, Employee portal, & internal ATS pages (including Enquiries & Audit Logs)
│   │   └── utils/              # Formatters & domain constants
├── server/                     # Express + Mongoose MVC API
│   ├── src/
│   │   ├── config/             # MongoDB connection
│   │   ├── controllers/        # Route handlers per module (including inquiry.controller.js)
│   │   ├── middleware/         # JWT protect, RBAC authorize, validate, Multer upload, errorHandler
│   │   ├── models/             # User, Job, Candidate, Interview, Feedback, Offer, Activity, Notification, AuditLog, ContactInquiry
│   │   ├── routes/             # Express routers mounted under /api (including /api/inquiries)
│   │   ├── services/           # MongoDB GridFS fileStorage and emailService + HTML templates
│   │   ├── utils/              # ApiError, asyncHandler, candidateHelper, resumeParser, matchingEngine, auditLog, logActivity, notify, helpers
│   │   ├── app.js              # Express app setup
│   │   ├── server.js           # HTTP server bootstrap
│   │   └── seed.js             # Initial admin user seed script
│   └── tests/                  # Jest + Supertest integration suites
└── docs/                       # Architecture, API reference, and Code0 log template
```

For detailed diagrams and data model notes, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).  
For complete endpoint specifications, see [docs/API.md](docs/API.md).

---

## Setup & Installation

### Prerequisites
- Node.js 18+ and npm
- MongoDB Atlas cluster URI (recommended) or local MongoDB Community Server running on `127.0.0.1:27017`

### 1. Configure Backend Environment
```bash
cd server
cp .env.example .env
```
Update `server/.env` with your MongoDB connection string and a strong `JWT_SECRET`:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/hireflow?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
# Email Provider Configuration ('smtp', 'resend', or 'disabled')
EMAIL_PROVIDER=smtp
EMAIL_FROM_NAME=HireFlow Recruitment
EMAIL_FROM_ADDRESS=no-reply@hireflow.company
EMAIL_REPLY_TO=hr@hireflow.company
SMTP_HOST=smtp.ethereal.email
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_smtp_user
SMTP_PASS=your_smtp_password
# RESEND_API_KEY=re_xxxxxxxxx
EMAIL_VERIFICATION_TTL_MINUTES=1440

SEED_ADMIN_NAME=Admin
SEED_ADMIN_EMAIL=admin@hireflow.com
SEED_ADMIN_PASSWORD=Admin@123
```

> **MongoDB Note**: Configure your online MongoDB Atlas URI (`mongodb+srv://...`) in `server/.env` and whitelist your IP in Atlas Network Access (or use `mongodb://127.0.0.1:27017/hireflow` for local development) before running `npm run seed` or `npm run dev`.

### 2. Install Dependencies
```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 3. Seed Initial Admin Account
```bash
cd server
npm run seed
```

---

## Running the Application

Run backend and frontend in separate terminals:

```bash
# Terminal 1 — Start API server (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Start React dev server (http://localhost:5173)
cd client
npm run dev
```

- **Company Website**: `http://localhost:5173/`
- **Public Careers Portal**: `http://localhost:5173/careers`
- **Employee Portal & Login**: `http://localhost:5173/employee` & `http://localhost:5173/employee/login`
- **Internal ATS Dashboard**: `http://localhost:5173/employee/dashboard` (or `/dashboard`)

---

## Running Tests & Production Build

Backend automated tests use `mongodb-memory-server` (isolated in-memory MongoDB; no running `mongod` service required):

```bash
cd server
npm test
```

Build the frontend for production:

```bash
cd client
npm run build
```

---

## Screenshots / Demonstration

> Add screenshots of the running application here before final GitHub submission:
> - Dashboard & Analytics (`docs/screenshots/dashboard.png`)
> - Candidate Kanban Pipeline (`docs/screenshots/pipeline.png`)
> - Interview Calendar & Feedback Scorecard (`docs/screenshots/interviews.png`)
> - Public Careers Portal (`docs/screenshots/careers.png`)

---

## Code0 Development Experience & Documented Activities

See [docs/CODE0_ACTIVITIES.md](docs/CODE0_ACTIVITIES.md) for the Code0 VS Code Extension development workflow log template (3–5 documented activities detailing prompt/goal, Code0 suggestions, independent verification, and final outcome).
