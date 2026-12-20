const EmailLog = require('../models/EmailLog');
const Candidate = require('../models/Candidate');
const Job = require('../models/Job');
const Interview = require('../models/Interview');
const Offer = require('../models/Offer');
const User = require('../models/User');
const templates = require('../utils/emailTemplates');

let testTransportOverride = null;
let retryWorkerTimer = null;

/**
 * Allows automated Jest suites to inject a controlled test transport or failure simulator.
 * Only permitted when NODE_ENV === 'test'.
 */
const setTestTransport = (fn) => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Test email transport can only be set in test environments');
  }
  testTransportOverride = fn;
};

const resetTestTransport = () => {
  testTransportOverride = null;
};

const getClientBaseUrl = () => {
  const firstOrigin = String(
    process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173'
  )
    .split(',')[0]
    .trim();
  return (firstOrigin || 'http://localhost:5173').replace(/\/+$/, '');
};

const getEmailConfigSummary = () => {
  const rawProvider = String(process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const provider = ['smtp', 'resend'].includes(rawProvider) ? rawProvider : 'unconfigured';

  let configured = false;
  if (provider === 'smtp') {
    configured = Boolean(process.env.SMTP_HOST) && (!process.env.SMTP_USER || Boolean(process.env.SMTP_PASS));
  } else if (provider === 'resend') {
    configured = Boolean(process.env.RESEND_API_KEY);
  }

  return {
    provider,
    configured,
    fromName: process.env.EMAIL_FROM_NAME || 'HireFlow Recruitment',
    fromEmail: process.env.EMAIL_FROM_ADDRESS || 'no-reply@hireflow.company',
    replyTo: process.env.EMAIL_REPLY_TO || '',
    verificationTtlMinutes: Math.max(parseInt(process.env.EMAIL_VERIFICATION_TTL_MINUTES, 10) || 1440, 5),
    verificationCooldownSeconds: Math.max(parseInt(process.env.EMAIL_VERIFICATION_COOLDOWN_SECONDS, 10) || 60, 10),
    inviteTtlHours: Math.max(parseInt(process.env.INVITE_TOKEN_TTL_HOURS, 10) || 48, 1),
    passwordResetTtlMinutes: Math.max(parseInt(process.env.PASSWORD_RESET_TTL_MINUTES, 10) || 30, 5),
    includeOfferSalaryInEmail: String(process.env.INCLUDE_OFFER_SALARY_IN_EMAIL).toLowerCase() === 'true',
  };
};

const sanitizeProviderError = (err) => {
  const msg = err?.message || String(err || 'Unknown email provider error');
  return msg
    .replace(/Bearer\s+[A-Za-z0-9\-_.]+/gi, 'Bearer [REDACTED]')
    .slice(0, 480);
};

const dispatchViaSmtp = async ({ from, to, replyTo, subject, html, text }) => {
  const host = process.env.SMTP_HOST;
  if (!host) {
    throw new Error('SMTP_HOST is not configured');
  }
  const nodemailer = require('nodemailer');
  const port = parseInt(process.env.SMTP_PORT, 10) || 587;
  const secure = String(process.env.SMTP_SECURE).toLowerCase() === 'true' || port === 465;

  const transportConfig = {
    host,
    port,
    secure,
    // Fail cleanly within 8-12s if outbound SMTP ports (e.g. 587/465 on free PaaS hosts) are blocked.
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  };
  if (process.env.SMTP_USER) {
    const rawPass = String(process.env.SMTP_PASS || '');
    const pass = host.toLowerCase().includes('gmail.com') ? rawPass.replace(/\s+/g, '') : rawPass;
    if (!pass) {
      throw new Error('SMTP_PASS (App Password) is required for authenticated SMTP');
    }
    transportConfig.auth = {
      user: process.env.SMTP_USER,
      pass,
    };
  }

  const transporter = nodemailer.createTransport(transportConfig);
  const info = await transporter.sendMail({
    from,
    to,
    ...(replyTo ? { replyTo } : {}),
    subject,
    html,
    text,
  });

  if (Array.isArray(info.rejected) && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0)) {
    throw new Error(`SMTP rejected recipient: ${info.response || '550 Rejected'}`);
  }

  return {
    provider: 'smtp',
    messageId: info.messageId || '',
    response: String(info.response || 'Accepted by SMTP relay').slice(0, 480),
  };
};

const dispatchViaResend = async ({ from, to, replyTo, subject, html, text }) => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured');
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html,
      text,
    }),
  });

  const bodyText = await res.text();
  let parsed = {};
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    // Non-JSON provider body
  }

  if (!res.ok) {
    throw new Error(`Resend HTTP ${res.status}: ${parsed.message || bodyText || res.statusText}`);
  }

  return {
    provider: 'resend',
    messageId: parsed.id || '',
    response: `HTTP ${res.status} accepted`,
  };
};

const dispatchToProvider = async (payload) => {
  const config = getEmailConfigSummary();
  const from = `${config.fromName} <${config.fromEmail}>`;
  const envelope = {
    from,
    to: payload.to,
    replyTo: config.replyTo || undefined,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
  };

  if (process.env.NODE_ENV === 'test' && typeof testTransportOverride === 'function') {
    const res = await testTransportOverride(envelope, payload.meta || {});
    return {
      provider: res?.provider || (config.provider === 'unconfigured' ? 'smtp' : config.provider),
      messageId: res?.messageId || '',
      response: res?.response || 'Accepted by test transport',
      delivered: Boolean(res?.delivered),
    };
  }

  if (config.provider === 'smtp') {
    return dispatchViaSmtp(envelope);
  }
  if (config.provider === 'resend') {
    return dispatchViaResend(envelope);
  }

  const err = new Error('Email provider is not configured (set EMAIL_PROVIDER=smtp or resend with credentials)');
  err.unconfigured = true;
  throw err;
};

/**
 * Sends a rendered email with persistent EmailLog tracking and idempotency enforcement.
 */
const sendEmail = async ({
  to,
  recipientName = '',
  eventType,
  subject,
  html,
  text,
  relatedEntity = null,
  relatedEntityId = null,
  candidateId = null,
  userId = null,
  idempotencyKey = null,
  retryContext = null,
  canRetry = true,
  isRetry = false,
  existingLog = null,
}) => {
  const recipientEmail = String(to || '').trim().toLowerCase();
  if (!recipientEmail) return { skipped: true };

  const config = getEmailConfigSummary();
  let log = existingLog;

  if (!log && idempotencyKey) {
    const found = await EmailLog.findOne({ idempotencyKey });
    if (found) {
      if (['sent', 'delivered'].includes(found.status)) {
        return { skippedDuplicate: true, log: found };
      }
      if (!isRetry && found.status === 'pending') {
        return { skippedDuplicate: true, log: found };
      }
      log = found;
    }
  }

  if (!log) {
    try {
      log = await EmailLog.create({
        idempotencyKey: idempotencyKey || null,
        recipientEmail,
        recipientName,
        eventType,
        subject: String(subject || '').slice(0, 250),
        provider: config.provider,
        status: 'pending',
        relatedEntity,
        relatedEntityId,
        candidate: candidateId,
        user: userId,
        retryContext,
        canRetry,
      });
    } catch (err) {
      if (err.code === 11000 && idempotencyKey) {
        const dup = await EmailLog.findOne({ idempotencyKey });
        return { skippedDuplicate: true, log: dup };
      }
      throw err;
    }
  } else {
    log.status = 'pending';
    log.subject = String(subject || log.subject).slice(0, 250);
    log.provider = config.provider;
    await log.save();
  }

  const attemptNumber = (log.attempts || 0) + 1;
  log.attempts = attemptNumber;
  log.lastAttemptAt = new Date();

  try {
    const res = await dispatchToProvider({
      to: recipientEmail,
      subject,
      html,
      text,
      meta: { eventType, idempotencyKey, logId: String(log._id) },
    });

    log.provider = res.provider || config.provider;
    log.status = res.delivered ? 'delivered' : 'sent';
    log.sentAt = log.sentAt || new Date();
    if (res.delivered) {
      log.deliveredAt = new Date();
    }
    log.providerMessageId = res.messageId || '';
    log.providerResponse = String(res.response || '').slice(0, 480);
    log.errorMessage = '';
    log.nextRetryAt = null;
    await log.save();

    return { sent: true, log };
  } catch (err) {
    log.status = 'failed';
    log.errorMessage = sanitizeProviderError(err);
    log.providerResponse = err.unconfigured ? 'Provider not configured' : 'Delivery attempt failed';
    if (log.canRetry && !err.unconfigured && attemptNumber < (log.maxAttempts || 3)) {
      const delayMs = attemptNumber * 60 * 1000;
      log.nextRetryAt = new Date(Date.now() + delayMs);
    } else {
      log.nextRetryAt = null;
    }
    await log.save();

    return { sent: false, error: log.errorMessage, log };
  }
};

const rebuildEmailFromContext = async (log) => {
  const ctx = log.retryContext || {};
  const clientUrl = getClientBaseUrl();

  if (log.eventType === 'application_received' && log.candidate) {
    const cand = await Candidate.findById(log.candidate).populate('job', 'title department');
    if (!cand) return null;
    return templates.applicationReceivedTemplate({
      candidateName: cand.name,
      jobTitle: cand.job?.title || ctx.jobTitle || 'Position',
      department: cand.job?.department || ctx.department || 'Team',
      applicationRef: `HF-${String(cand._id).slice(-8).toUpperCase()}`,
      submittedDate: new Date(cand.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      isEmailVerified: Boolean(cand.isEmailVerified),
    });
  }

  if (log.eventType === 'application_status_changed' && log.candidate) {
    const cand = await Candidate.findById(log.candidate).populate('job', 'title');
    if (!cand) return null;
    return templates.applicationStatusUpdateTemplate({
      candidateName: cand.name,
      jobTitle: cand.job?.title || ctx.jobTitle || 'Position',
      previousStage: ctx.previousStage || 'Previous Stage',
      newStage: ctx.newStage || cand.stage,
    });
  }

  if (log.eventType === 'application_rejected' && log.candidate) {
    const cand = await Candidate.findById(log.candidate).populate('job', 'title');
    if (!cand) return null;
    return templates.rejectionTemplate({
      candidateName: cand.name,
      jobTitle: cand.job?.title || ctx.jobTitle || 'Position',
    });
  }

  if (
    ['interview_scheduled', 'interview_rescheduled', 'interview_cancelled'].includes(log.eventType) &&
    log.relatedEntityId
  ) {
    const iv = await Interview.findById(log.relatedEntityId)
      .populate('candidate', 'name')
      .populate('job', 'title')
      .populate('interviewer', 'name email');
    if (!iv) return null;

    const dtText = new Date(iv.startTime).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    const tz = process.env.DEFAULT_TIMEZONE_LABEL || 'Local / UTC';
    const common = {
      candidateName: iv.candidate?.name || 'Candidate',
      jobTitle: iv.job?.title || 'Role',
      round: iv.round,
      mode: iv.mode,
      dateTimeText: dtText,
      timezone: tz,
      meetingLink: iv.meetingLink,
      location: iv.location,
      interviewerName: iv.interviewer?.name || 'Hiring Team',
      interviewerEmail: '',
      reschedulingContact: process.env.EMAIL_REPLY_TO || 'hr@hireflow.company',
    };
    if (log.eventType === 'interview_scheduled') return templates.interviewInvitationTemplate(common);
    if (log.eventType === 'interview_rescheduled') return templates.interviewRescheduledTemplate(common);
    return templates.interviewCancelledTemplate({
      ...common,
      originalDateTimeText: dtText,
    });
  }

  if (log.eventType === 'offer_accepted' && log.relatedEntityId) {
    const offer = await Offer.findById(log.relatedEntityId)
      .populate('candidate', 'name')
      .populate('job', 'title');
    if (!offer) return null;
    return templates.offerAcceptanceTemplate({
      candidateName: offer.candidate?.name || 'Candidate',
      jobTitle: offer.job?.title || 'Position',
      joiningDateText: new Date(offer.joiningDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    });
  }

  if (log.eventType.startsWith('hr_') && ctx.heading && ctx.summary) {
    return templates.hrNotificationTemplate({
      recipientName: log.recipientName || 'Team',
      badgeText: ctx.badgeText || 'HR Alert',
      heading: ctx.heading,
      summary: ctx.summary,
      detailsRows: ctx.detailsRows || [],
      actionUrl: ctx.actionPath ? `${clientUrl}${ctx.actionPath}` : '',
      actionLabel: ctx.actionLabel || 'View in HireFlow',
    });
  }

  if (log.eventType === 'account_status_changed' && log.user) {
    const u = await User.findById(log.user).select('name isActive');
    if (!u) return null;
    return templates.accountStatusChangedTemplate({
      employeeName: u.name,
      isActive: Boolean(u.isActive),
      changedByName: ctx.changedByName || 'Administrator',
    });
  }

  return null;
};

const retryEmailById = async (logId) => {
  const log = await EmailLog.findById(logId).select('+retryContext');
  if (!log) return { notFound: true };
  if (!log.canRetry) {
    return {
      notEligible: true,
      reason: 'Security token emails cannot be replayed from logs; use resend or reset instead.',
      log,
    };
  }
  if (['sent', 'delivered'].includes(log.status)) {
    return { alreadySent: true, log };
  }

  const rebuilt = await rebuildEmailFromContext(log);
  if (!rebuilt) {
    return {
      notEligible: true,
      reason: 'Related record no longer exists or lacks safe retry context.',
      log,
    };
  }

  return sendEmail({
    to: log.recipientEmail,
    recipientName: log.recipientName,
    eventType: log.eventType,
    subject: rebuilt.subject,
    html: rebuilt.html,
    text: rebuilt.text,
    relatedEntity: log.relatedEntity,
    relatedEntityId: log.relatedEntityId,
    candidateId: log.candidate,
    userId: log.user,
    idempotencyKey: log.idempotencyKey,
    retryContext: log.retryContext,
    canRetry: log.canRetry,
    isRetry: true,
    existingLog: log,
  });
};

const processPendingRetries = async (limit = 15) => {
  const dueLogs = await EmailLog.find({
    status: 'failed',
    canRetry: true,
    nextRetryAt: { $ne: null, $lte: new Date() },
    $expr: { $lt: ['$attempts', '$maxAttempts'] },
  })
    .select('_id')
    .limit(limit);

  const results = [];
  for (const item of dueLogs) {
    results.push(await retryEmailById(item._id));
  }
  return results;
};

const startEmailRetryWorker = () => {
  if (retryWorkerTimer || process.env.NODE_ENV === 'test') return;
  const intervalMs = Math.max(parseInt(process.env.EMAIL_RETRY_INTERVAL_MS, 10) || 60000, 15000);
  retryWorkerTimer = setInterval(() => {
    processPendingRetries().catch((err) => {
      console.error('Email retry worker sweep failed:', err.message);
    });
  }, intervalMs);
  if (typeof retryWorkerTimer.unref === 'function') {
    retryWorkerTimer.unref();
  }
};

const stopEmailRetryWorker = () => {
  if (retryWorkerTimer) {
    clearInterval(retryWorkerTimer);
    retryWorkerTimer = null;
  }
};

module.exports = {
  setTestTransport,
  resetTestTransport,
  getClientBaseUrl,
  getEmailConfigSummary,
  sendEmail,
  retryEmailById,
  processPendingRetries,
  startEmailRetryWorker,
  stopEmailRetryWorker,
};
