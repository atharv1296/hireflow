# HireFlow REST API Reference

Base URL: `/api`

## Health
- `GET /api/health` — API health check.

## Public Company Website & Careers (No Auth Required)
- `GET /api/public/jobs?q=&department=&type=&location=&page=&limit=` — List `open` jobs with departments metadata.
- `GET /api/public/jobs/:id` — Get details for an `open` job.
- `POST /api/public/parse-resume` — Parse uploaded PDF (`resume`) to pre-fill application fields without saving.
- `POST /api/public/apply` — Submit job application (`multipart/form-data` with PDF `resume`, optional confidential `currentSalary`, `noticePeriod`, and `coverNote`); issues candidate email verification link + confirmation + HR alert.
- `POST /api/public/verify-email` / `GET /api/public/verify-email?token=` — Verify public applicant email token cleanly (rate-limited).
- `POST /api/public/resend-verification` — Issue a fresh verification link enforcing cooldown & rate limit.
- `GET /api/public/offers/:id?token=` — Authorized candidate offer document view protected by SHA-256 token verification.
- `POST /api/public/contact` — Submit public contact inquiry (`name`, `email`, `subject`, `message`); notifies Admin/HR.
- `POST /api/public/email-webhook` — Authenticated provider delivery/bounce webhook (`x-webhook-secret`).

## Authentication
- `POST /api/auth/login` — Login with email & password; returns JWT and user.
- `POST /api/auth/forgot-password` — Request timed employee password reset email (rate-limited, non-enumerating).
- `POST /api/auth/reset-password` — Complete employee password reset via SHA-256 token.
- `POST /api/auth/accept-invite` — Activate invited employee account and set password via expiring invitation link.
- `POST /api/auth/logout` — Logout confirmation (protected).
- `GET /api/auth/me` — Get current authenticated user.
- `PUT /api/auth/me` — Update current user's profile (`name`, `department`, `phone`).
- `PUT /api/auth/password` — Change current user's password.

## Users (`admin`, `hr`, `manager` read; `admin`, `hr` write)
- `GET /api/users?role=&isActive=&department=&q=&page=&limit=` — List users.
- `POST /api/users` — Create user (only `admin` can create `admin`).
- `POST /api/users/:id/resend-invite` — Resend invitation link to pending invited employee (`admin`, `hr`).
- `PUT /api/users/:id` — Update user details/role.
- `PATCH /api/users/:id/status` — Activate/deactivate user (self-deactivation blocked).

## Jobs
- `GET /api/jobs?status=&department=&type=&location=&q=&page=&limit=` — List jobs (role-scoped).
- `GET /api/jobs/:id` — View job details.
- `POST /api/jobs` — Create job (`admin`, `hr`, `manager`; managers forced to `draft`).
- `PUT /api/jobs/:id` — Update job (`admin`, `hr`, or creator `manager`).
- `PATCH /api/jobs/:id/status` — Approve/open/hold/close job (`admin`, `hr`).
- `GET /api/jobs/:id/candidates/ranked` — Rank candidates for a job by explainable match percentage (`admin`, `hr`, `manager`).
- `DELETE /api/jobs/:id` — Delete job (`admin`, `hr`; blocked if candidates exist).

## Candidates
- `GET /api/candidates?q=&job=&stage=&source=&skills=&minExperience=&minScore=&inTalentPool=&dateFrom=&dateTo=&sortBy=&sortOrder=&page=&limit=` — List candidates (role-scoped, includes job `match` summary).
- `GET /api/candidates/compare?ids=id1,id2` — Side-by-side candidate comparison (`admin`, `hr`, `manager`).
- `POST /api/candidates/parse-resume` — Parse uploaded PDF (`resume`) to pre-fill form without saving (`admin`, `hr`).
- `GET /api/candidates/export` — Export filtered candidates as CSV (`admin`, `hr`).
- `POST /api/candidates/bulk-reject` — Reject multiple candidates with `rejectionReason` (`admin`, `hr`).
- `POST /api/candidates` — Add candidate (`admin`, `hr`, JSON or `multipart/form-data` with PDF `resume`).
- `GET /api/candidates/:id` — Candidate profile & activity timeline (salary redacted for interviewers).
- `GET /api/candidates/:id/resume` — Authorized PDF stream (`?download=1` for attachment).
- `PUT /api/candidates/:id` — Update candidate & optionally replace resume (`admin`, `hr`).
- `PATCH /api/candidates/:id/stage` — Move pipeline stage (`admin`, `hr`).
- `POST /api/candidates/:id/notes` — Add internal note (authorized internal users).
- `DELETE /api/candidates/:id` — Delete non-hired candidate (`admin`, `hr`).

## Interviews
- `GET /api/interviews?date=&dateFrom=&dateTo=&interviewer=&candidate=&job=&status=&round=&mode=&upcoming=&page=&limit=` — List interviews (role-scoped).
- `GET /api/interviews/availability?interviewer=&date=YYYY-MM-DD&duration=60&tzOffsetMinutes=0` — Busy slots & recommended open interview slots (`admin`, `hr`).
- `GET /api/interviews/:id` — Get interview & associated feedback.
- `POST /api/interviews` — Schedule interview with conflict detection (`admin`, `hr`).
- `PUT /api/interviews/:id` — Reschedule interview with conflict detection (`admin`, `hr`).
- `PATCH /api/interviews/:id/cancel` — Cancel scheduled interview (`admin`, `hr`).
- `PATCH /api/interviews/:id/complete` — Mark scheduled interview as completed (`admin`, `hr`, or assigned interviewer).

## Feedback & Evaluations
- `POST /api/interviews/:id/feedback` — Submit scorecard (assigned interviewer only, completed interview only).
- `PUT /api/feedback/:id` — Edit own feedback.
- `GET /api/candidates/:id/feedback` — View candidate feedback & averages (interviewers see only their own).
- `GET /api/feedback/compare?job=` — Compare evaluated candidates (`admin`, `hr`, `manager`).

## Offers (`admin`, `hr` only)
- `GET /api/offers?status=&job=&candidate=&q=&page=&limit=` — List offers.
- `GET /api/offers/:id` — Get offer details.
- `POST /api/offers` — Create offer (requires `Offer` stage & submitted feedback).
- `PUT /api/offers/:id` — Edit `Pending` offer.
- `PATCH /api/offers/:id/status` — Accept/Decline/Withdraw offer; accepting hires candidate, increments `Job.filled`, and closes full jobs.

## Dashboard & Analytics
- `GET /api/dashboard/stats` — Role-scoped KPI cards, upcoming interviews, recent activities.
- `GET /api/dashboard/funnel` — Stage funnel & applicants per job (`admin`, `hr`, `manager`).
- `GET /api/dashboard/sources` — Application source breakdown (`admin`, `hr`, `manager`).
- `GET /api/dashboard/interviews` — Interview status/round stats & interviewer workload.
- `GET /api/dashboard/bottlenecks` — Stage dwell times, stalled candidates, awaiting feedback, expiring offers (`admin`, `hr`, `manager`).

## Notifications
- `GET /api/notifications?unreadOnly=&page=&limit=` — List current user's notifications + `unreadCount`.
- `PATCH /api/notifications/:id/read` — Mark single notification read.
- `PATCH /api/notifications/read-all` — Mark all notifications read.

## Contact Enquiries (`admin`, `hr` only)
- `GET /api/inquiries?status=&q=&page=&limit=` — List public contact enquiries with `newCount`.
- `PATCH /api/inquiries/:id/status` — Update inquiry status (`New` or `Reviewed`) and audit trail.

## Email Delivery & Logs (`admin` only)
- `GET /api/emails/stats` — Email counts (`total`, `sent`, `delivered`, `pending`, `failed`), breakdown by event type, and safe non-secret provider config status.
- `GET /api/emails?status=&eventType=&candidate=&q=&page=&limit=` — Paginated delivery log records.
- `GET /api/emails/:id` — Inspect sanitized email delivery record details.
- `POST /api/emails/:id/retry` — Retry a single eligible failed email.
- `POST /api/emails/retry-failed` — Batch retry eligible failed emails.

## Audit Logs (`admin` only, read-only)
- `GET /api/audit-logs?entityType=&action=&actor=&dateFrom=&dateTo=&q=&page=&limit=` — Immutable audit log query.
- `GET /api/audit-logs/:id` — Single audit log entry.
