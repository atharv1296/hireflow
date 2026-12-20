# HireFlow Architecture

## High-Level System Overview

HireFlow follows a decoupled client-server MERN architecture:

```text
React SPA (Vite + Tailwind + Axios)
        │  HTTP / JSON + Multipart FormData + Bearer JWT
        ▼
Express API (/api/*)
  ├── Public Routes (/api/public/*)
  ├── Auth Middleware (JWT verify + active user check)
  ├── Role Middleware (admin | hr | manager | interviewer)
  ├── Input Validation (express-validator + Multer PDF checks)
  └── Controllers & Helpers ──▶ Mongoose ODM ──▶ MongoDB
```

## Database Collections & Key Constraints

1. **Users (`User`)**: `name`, `email` (unique lowercase), `password` (`select: false`, bcrypt hashed), `role`, `department`, `phone`, `profileImage`, `isActive`.
2. **Jobs (`Job`)**: `title`, `department`, `location`, `type`, `description`, `skills[]`, `experienceMin`, `experienceMax`, `salaryMin`, `salaryMax`, `openings`, `filled`, `status`, `createdBy`, `approvedBy`. Pre-validate hooks enforce `salaryMax >= salaryMin`, `experienceMax >= experienceMin`, and `openings >= filled`.
3. **Candidates (`Candidate`)**: `name`, `email`, `phone`, `phoneNormalized`, `job`, `resumeUrl`, `resumeFile` (`gridFsId` & `filename` `select: false`), `skills[]`, `education`, `experience`, `currentCompany`, `currentSalary`, `expectedSalary`, `noticePeriod`, `coverNote`, `source`, `stage`, `rejectionReason`, `tags[]`, `inTalentPool`, `avgScore`, `notes[]`. Uploaded PDF binaries are persisted in MongoDB GridFS (`resumes.files` and `resumes.chunks`). Compound unique indexes on `(job, email)` and `(job, phoneNormalized)` prevent duplicate applications per job while permitting applications to other jobs.
4. **Interviews (`Interview`)**: `candidate`, `job`, `interviewer`, `round`, `mode`, `meetingLink`, `location`, `startTime`, `endTime`, `status`, `notes`. Indexed on `(interviewer, status, startTime, endTime)` for conflict detection (`newStart < existingEnd && newEnd > existingStart`).
5. **Feedback (`Feedback`)**: `interview` (unique), `candidate`, `interviewer`, `ratings` (1–5 across 4 categories), `overallScore`, `strengths`, `weaknesses`, `comments`, `recommendation`. Triggers `Candidate.avgScore` recalculation.
6. **Offers (`Offer`)**: `candidate`, `job`, `salary`, `joiningDate`, `expiryDate`, `status`, `notes`, `createdBy`. Partial unique index on `(candidate, job)` where `status = 'Accepted'` plus atomic conditional updates prevent double-counting `Job.filled`.
7. **Activities (`Activity`)**: Immutable chronological audit entries linked to `candidate` and optional `user`.
8. **Notifications (`Notification`)**: User-scoped alerts with `isRead` flag and `relatedEntity` / `relatedEntityId` deep-linking.
9. **AuditLogs (`AuditLog`)**: Immutable, system-wide audit trail across `Auth`, `User`, `Job`, `Candidate`, `Interview`, `Feedback`, and `Offer` recording `actor`, `action`, `previousValues`, `updatedValues`, and timestamps. Mongoose `pre` hooks reject update/delete operations.

## Advanced Features & Architectural Decisions

- **PDF Resume Parsing (`server/src/utils/resumeParser.js`)**: Uses `pdf-parse` (`new Uint8Array(buffer)` to avoid Mongoose `Buffer` prototype interaction) directly from Multer's in-memory buffer with `.pdf` MIME, 5 MB limit, and `%PDF-` magic-byte validation without writing temporary files to disk. Extracted fields (`name`, `email`, `phone`, `skills`, `education`, `experience`) only populate client forms for manual review—never persisted without user validation and explicit submission.
- **Explainable Matching Engine (`server/src/utils/matchingEngine.js`)**: Computes a deterministic `0–100` match score (`Skills 70% + Experience 30%`, adjusting weights when one criterion is absent) with normalized skill aliases, returning `matchedSkills`, `missingSkills`, and a human-readable `explanation`. Matching scores remain strictly separated from interviewer `avgScore` and never trigger automatic rejections.
- **Smart Interview Availability**: `GET /api/interviews/availability` computes `09:00–18:00` open slots in 30-minute increments for a given interviewer/date/duration/timezone offset, excluding busy interviews and ranking buffer-friendly recommendations.
- **Recruitment Bottleneck Detection**: `GET /api/dashboard/bottlenecks` computes stage dwell time and stalled counts (`7+` days in active stages from `Activity` timestamps), completed interviews awaiting feedback, expiring pending offers, and aging open jobs directly from MongoDB.
- **Notifications Delivery (HTTP Polling vs. Socket.IO)**: Notifications use authenticated HTTP polling (20 s interval + window focus & route-change revalidation) rather than adding Socket.IO, keeping the single-company internal deployment stateless, proxy-simple, and cleanly testable while preserving a straightforward upgrade path if sub-second multi-tab push becomes necessary.

## Known Limitations

- **Scanned / Image-Only PDFs**: `pdf-parse` extracts embedded text layers; image-only scanned PDFs without OCR yield no text and surface a warning prompting manual entry.
- **Deterministic Skill Matching**: Matching uses normalized aliases and keyword comparison rather than an external LLM or vector embeddings, keeping scores reproducible and explainable without external API keys.
- **Standard Working Hours Assumption**: Interview availability defaults to `09:00–18:00` in the caller's timezone rather than per-interviewer custom shift calendars.

## Security & Authorization Design

- **Backend-Enforced RBAC**: Every internal route uses `protect` and role/ownership checks. Interviewers can only read interviews assigned to them, linked candidate profiles (with salary fields stripped), and their own feedback.
- **Immutable Audit Access**: `/api/audit-logs` is strictly read-only and restricted to `admin` (`403` for `hr`, `manager`, `interviewer`), with Mongoose hooks blocking updates and deletions.
- **Secure Resume Handling**: Uploaded PDF resumes are buffered in memory via Multer, checked for `.pdf` extension, `application/pdf` MIME type, 5 MB limit, and `%PDF-` magic bytes, and stored directly inside MongoDB GridFS (`resumes.files` and `resumes.chunks` via `server/src/services/fileStorage.js`) rather than static disk directories. Resumes are streamed directly from MongoDB only after `protect` + candidate access verification via `GET /api/candidates/:id/resume`.
- **CSV Export Protection**: Restricted to `admin` and `hr`, with formula-injection prefix escaping (`=`, `+`, `-`, `@`, `\t`, `\r`).
