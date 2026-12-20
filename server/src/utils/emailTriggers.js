const crypto = require('crypto');
const User = require('../models/User');
const Job = require('../models/Job');
const templates = require('./emailTemplates');
const { getClientBaseUrl, getEmailConfigSummary, sendEmail } = require('../services/emailService');

const ROLE_LABELS = {
  admin: 'Admin',
  hr: 'HR',
  manager: 'Hiring Manager',
  interviewer: 'Interviewer',
};

const formatDateShort = (value) =>
  new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const formatDateTimeFull = (value) =>
  new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

const formatCurrencyInr = (amount) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
    Number(amount)
  );

/**
 * Fetches distinct active internal HR + assigned Hiring Manager recipients from MongoDB.
 */
const resolveInternalHiringRecipients = async ({ job, excludeUserId = null } = {}) => {
  const hrUsers = await User.find({ role: 'hr', isActive: true }).select('name email role');
  const recipients = new Map();

  for (const u of hrUsers) {
    if (excludeUserId && String(u._id) === String(excludeUserId)) continue;
    if (u.email) recipients.set(u.email.toLowerCase(), u);
  }

  if (job?.createdBy) {
    const creator = await User.findOne({ _id: job.createdBy, isActive: true }).select('name email role');
    if (creator?.email && (!excludeUserId || String(creator._id) !== String(excludeUserId))) {
      recipients.set(creator.email.toLowerCase(), creator);
    }
  }

  return Array.from(recipients.values());
};

const sendInternalHrGroupEmail = async ({
  recipients,
  eventType,
  badgeText,
  heading,
  summary,
  detailsRows,
  actionPath,
  actionLabel = 'View in HireFlow',
  relatedEntity,
  relatedEntityId,
  candidateId = null,
  idempotencyPrefix,
}) => {
  const clientUrl = getClientBaseUrl();
  const tasks = recipients.map((rec) => {
    const rendered = templates.hrNotificationTemplate({
      recipientName: rec.name,
      badgeText,
      heading,
      summary,
      detailsRows,
      actionUrl: actionPath ? `${clientUrl}${actionPath}` : '',
      actionLabel,
    });
    return sendEmail({
      to: rec.email,
      recipientName: rec.name,
      eventType,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      relatedEntity,
      relatedEntityId,
      candidateId,
      userId: rec._id,
      idempotencyKey: `${idempotencyPrefix}:${rec.email.toLowerCase()}`,
      retryContext: { badgeText, heading, summary, detailsRows, actionPath, actionLabel },
      canRetry: true,
    });
  });

  await Promise.allSettled(tasks);
};

const safeRun = (fn) => async (...args) => {
  try {
    return await fn(...args);
  } catch (err) {
    console.error('Email notification dispatch error:', err.message);
    return { sent: false, error: err.message };
  }
};

const triggerApplicationSubmittedEmails = safeRun(async ({ candidate, job, rawVerificationToken = '' }) => {
  const config = getEmailConfigSummary();
  const clientUrl = getClientBaseUrl();
  let verificationResult = null;

  if (candidate.source === 'Careers Page' && rawVerificationToken) {
    const verificationUrl = `${clientUrl}/verify-email?token=${encodeURIComponent(rawVerificationToken)}`;
    const verifyTpl = templates.emailVerificationTemplate({
      candidateName: candidate.name,
      jobTitle: job.title,
      verificationUrl,
      expiresInHours: Math.round((config.verificationTtlMinutes / 60) * 10) / 10,
    });

    verificationResult = await sendEmail({
      to: candidate.email,
      recipientName: candidate.name,
      eventType: 'email_verification',
      subject: verifyTpl.subject,
      html: verifyTpl.html,
      text: verifyTpl.text,
      relatedEntity: 'Candidate',
      relatedEntityId: candidate._id,
      candidateId: candidate._id,
      idempotencyKey: `cand_verify:${candidate._id}:${candidate.emailVerificationSentAt?.getTime() || 'init'}`,
      canRetry: false, // Single-use token; resend issues a fresh link
    });
  }

  const refCode = `HF-${String(candidate._id).slice(-8).toUpperCase()}`;
  const confirmTpl = templates.applicationReceivedTemplate({
    candidateName: candidate.name,
    jobTitle: job.title,
    department: job.department,
    applicationRef: refCode,
    submittedDate: formatDateShort(candidate.createdAt || new Date()),
    isEmailVerified: Boolean(candidate.isEmailVerified),
  });

  await sendEmail({
    to: candidate.email,
    recipientName: candidate.name,
    eventType: 'application_received',
    subject: confirmTpl.subject,
    html: confirmTpl.html,
    text: confirmTpl.text,
    relatedEntity: 'Candidate',
    relatedEntityId: candidate._id,
    candidateId: candidate._id,
    idempotencyKey: `app_received:${candidate._id}`,
    retryContext: { jobTitle: job.title, department: job.department },
    canRetry: true,
  });

  const hrRecipients = await resolveInternalHiringRecipients({ job });
  if (hrRecipients.length > 0) {
    await sendInternalHrGroupEmail({
      recipients: hrRecipients,
      eventType: 'hr_application_received',
      badgeText: 'New Application',
      heading: `New Application: ${candidate.name} (${job.title})`,
      summary: `${candidate.name} submitted an application via ${candidate.source} for ${job.title}.`,
      detailsRows: [
        { label: 'Candidate', value: candidate.name },
        { label: 'Role', value: job.title },
        { label: 'Source', value: candidate.source },
        { label: 'Email Verification', value: candidate.isEmailVerified ? 'Verified' : 'Pending Verification' },
      ],
      actionPath: `/candidates/${candidate._id}`,
      actionLabel: 'Review Candidate',
      relatedEntity: 'Candidate',
      relatedEntityId: candidate._id,
      candidateId: candidate._id,
      idempotencyPrefix: `hr_app_received:${candidate._id}`,
    });
  }

  return { verificationResult };
});

const triggerVerificationResendEmail = safeRun(async ({ candidate, job, rawVerificationToken }) => {
  const config = getEmailConfigSummary();
  const verificationUrl = `${getClientBaseUrl()}/verify-email?token=${encodeURIComponent(rawVerificationToken)}`;
  const verifyTpl = templates.emailVerificationTemplate({
    candidateName: candidate.name,
    jobTitle: job?.title || 'Position',
    verificationUrl,
    expiresInHours: Math.round((config.verificationTtlMinutes / 60) * 10) / 10,
  });

  return sendEmail({
    to: candidate.email,
    recipientName: candidate.name,
    eventType: 'email_verification',
    subject: verifyTpl.subject,
    html: verifyTpl.html,
    text: verifyTpl.text,
    relatedEntity: 'Candidate',
    relatedEntityId: candidate._id,
    candidateId: candidate._id,
    idempotencyKey: `cand_verify:${candidate._id}:${candidate.emailVerificationSentAt?.getTime() || Date.now()}`,
    canRetry: false,
  });
});

const triggerCandidateVerifiedToTeam = safeRun(async ({ candidate, job }) => {
  const hrRecipients = await resolveInternalHiringRecipients({ job });
  if (hrRecipients.length === 0) return;

  await sendInternalHrGroupEmail({
    recipients: hrRecipients,
    eventType: 'hr_candidate_verified',
    badgeText: 'Email Verified',
    heading: `Applicant Email Verified: ${candidate.name}`,
    summary: `${candidate.name} confirmed their email address for the ${job?.title || 'open'} application.`,
    detailsRows: [
      { label: 'Candidate', value: candidate.name },
      { label: 'Verified Email', value: candidate.email },
      { label: 'Position', value: job?.title || 'Position' },
    ],
    actionPath: `/candidates/${candidate._id}`,
    actionLabel: 'View Profile',
    relatedEntity: 'Candidate',
    relatedEntityId: candidate._id,
    candidateId: candidate._id,
    idempotencyPrefix: `hr_cand_verified:${candidate._id}`,
  });
});

const triggerStageChangeEmail = safeRun(async ({ candidate, job, previousStage, newStage }) => {
  if (!candidate?.email || previousStage === newStage) return;

  const jobDoc = job || (await Job.findById(candidate.job).select('title'));
  const jobTitle = jobDoc?.title || 'Position';
  const eventKey = `stage:${candidate._id}:${previousStage}->${newStage}:${candidate.updatedAt?.getTime() || Date.now()}`;

  if (newStage === 'Rejected') {
    const rejTpl = templates.rejectionTemplate({ candidateName: candidate.name, jobTitle });
    await sendEmail({
      to: candidate.email,
      recipientName: candidate.name,
      eventType: 'application_rejected',
      subject: rejTpl.subject,
      html: rejTpl.html,
      text: rejTpl.text,
      relatedEntity: 'Candidate',
      relatedEntityId: candidate._id,
      candidateId: candidate._id,
      idempotencyKey: `reject:${candidate._id}`,
      retryContext: { jobTitle },
      canRetry: true,
    });
    return;
  }

  if (newStage === 'Hired') return; // Offer accepted flow sends formal onboarding email

  const statusTpl = templates.applicationStatusUpdateTemplate({
    candidateName: candidate.name,
    jobTitle,
    previousStage,
    newStage,
  });

  await sendEmail({
    to: candidate.email,
    recipientName: candidate.name,
    eventType: 'application_status_changed',
    subject: statusTpl.subject,
    html: statusTpl.html,
    text: statusTpl.text,
    relatedEntity: 'Candidate',
    relatedEntityId: candidate._id,
    candidateId: candidate._id,
    idempotencyKey: eventKey,
    retryContext: { jobTitle, previousStage, newStage },
    canRetry: true,
  });
});

const triggerInterviewEmails = safeRun(
  async ({
    action, // 'Scheduled' | 'Rescheduled' | 'Cancelled'
    interview,
    candidate,
    job,
    interviewer,
    previousInterviewerId = null,
    actor = null,
  }) => {
    const tz = process.env.DEFAULT_TIMEZONE_LABEL || 'Local / UTC';
    const dtText = formatDateTimeFull(interview.startTime);
    const reschedContact = actor?.email || process.env.EMAIL_REPLY_TO || 'hr@hireflow.company';
    const templateArgs = {
      candidateName: candidate.name,
      jobTitle: job.title,
      round: interview.round,
      mode: interview.mode,
      dateTimeText: dtText,
      timezone: tz,
      meetingLink: interview.meetingLink,
      location: interview.location,
      interviewerName: interviewer.name,
      interviewerEmail: '',
      reschedulingContact: reschedContact,
      originalDateTimeText: dtText,
    };

    let candTpl;
    let candEventType;
    let idempotencyKey;

    if (action === 'Scheduled') {
      candTpl = templates.interviewInvitationTemplate(templateArgs);
      candEventType = 'interview_scheduled';
      idempotencyKey = `iv_sched:${interview._id}`;
    } else if (action === 'Rescheduled') {
      candTpl = templates.interviewRescheduledTemplate(templateArgs);
      candEventType = 'interview_rescheduled';
      idempotencyKey = `iv_resched:${interview._id}:${new Date(interview.startTime).getTime()}:${new Date(
        interview.endTime
      ).getTime()}:${interviewer._id}`;
    } else {
      candTpl = templates.interviewCancelledTemplate(templateArgs);
      candEventType = 'interview_cancelled';
      idempotencyKey = `iv_cancel:${interview._id}`;
    }

    if (candidate?.email) {
      await sendEmail({
        to: candidate.email,
        recipientName: candidate.name,
        eventType: candEventType,
        subject: candTpl.subject,
        html: candTpl.html,
        text: candTpl.text,
        relatedEntity: 'Interview',
        relatedEntityId: interview._id,
        candidateId: candidate._id,
        idempotencyKey,
        canRetry: true,
      });
    }

    // Notify assigned interviewer (plus previous interviewer on reassignment) & hiring manager
    const internalRecipientsMap = new Map();
    if (interviewer?.email) {
      internalRecipientsMap.set(interviewer.email.toLowerCase(), interviewer);
    }
    if (previousInterviewerId && String(previousInterviewerId) !== String(interviewer._id)) {
      const prevInt = await User.findOne({ _id: previousInterviewerId, isActive: true }).select('name email role');
      if (prevInt?.email) internalRecipientsMap.set(prevInt.email.toLowerCase(), prevInt);
    }
    const hmAndHr = await resolveInternalHiringRecipients({ job, excludeUserId: actor?._id });
    for (const u of hmAndHr) {
      internalRecipientsMap.set(u.email.toLowerCase(), u);
    }

    const recipients = Array.from(internalRecipientsMap.values());
    if (recipients.length > 0) {
      await sendInternalHrGroupEmail({
        recipients,
        eventType: 'hr_interview_updated',
        badgeText: `Interview ${action}`,
        heading: `Interview ${action}: ${candidate.name} (${interview.round})`,
        summary: `A ${interview.round} interview for ${candidate.name} (${job.title}) has been ${action.toLowerCase()}.`,
        detailsRows: [
          { label: 'Candidate', value: candidate.name },
          { label: 'Role', value: job.title },
          { label: 'Round', value: interview.round },
          { label: 'Interviewer', value: interviewer.name },
          { label: 'Date & Time', value: `${dtText} (${tz})` },
          {
            label: interview.mode === 'Online' ? 'Meeting Link' : 'Location',
            value:
              interview.mode === 'Online'
                ? interview.meetingLink || 'Not specified'
                : interview.location || 'Office',
          },
        ],
        actionPath: `/interviews/${interview._id}`,
        actionLabel: 'View Interview',
        relatedEntity: 'Interview',
        relatedEntityId: interview._id,
        candidateId: candidate._id,
        idempotencyPrefix: `hr_${idempotencyKey}`,
      });
    }
  }
);

const triggerFeedbackSubmittedEmails = safeRun(async ({ feedback, interview, candidate, job, interviewer }) => {
  const recipients = await resolveInternalHiringRecipients({ job, excludeUserId: interviewer?._id });
  if (recipients.length === 0) return;

  await sendInternalHrGroupEmail({
    recipients,
    eventType: 'hr_feedback_submitted',
    badgeText: 'Feedback Submitted',
    heading: `Interview Scorecard Submitted: ${candidate.name}`,
    summary: `${interviewer.name} submitted feedback for ${candidate.name}'s ${interview.round} (${job?.title || 'Role'}).`,
    detailsRows: [
      { label: 'Candidate', value: candidate.name },
      { label: 'Round', value: interview.round },
      { label: 'Recommendation', value: feedback.recommendation },
      { label: 'Interviewer', value: interviewer.name },
    ],
    actionPath: `/candidates/${candidate._id}`,
    actionLabel: 'Review Candidate Evaluation',
    relatedEntity: 'Feedback',
    relatedEntityId: feedback._id,
    candidateId: candidate._id,
    idempotencyPrefix: `hr_fb:${feedback._id}`,
  });
});

const triggerOfferReleasedEmail = safeRun(async ({ offer, candidate, job, rawAccessToken, authorizeSalary = false }) => {
  if (!candidate?.email || !rawAccessToken) return;
  const config = getEmailConfigSummary();
  const offerUrl = `${getClientBaseUrl()}/offer-letter/${offer._id}?token=${encodeURIComponent(rawAccessToken)}`;

  const showSalary = Boolean(authorizeSalary || config.includeOfferSalaryInEmail);
  const tpl = templates.offerReleaseTemplate({
    candidateName: candidate.name,
    jobTitle: job.title,
    department: job.department,
    joiningDateText: formatDateShort(offer.joiningDate),
    expiryDateText: formatDateShort(offer.expiryDate),
    offerUrl,
    compensationText: showSalary ? `${formatCurrencyInr(offer.salary)} / year` : '',
  });

  await sendEmail({
    to: candidate.email,
    recipientName: candidate.name,
    eventType: 'offer_released',
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    relatedEntity: 'Offer',
    relatedEntityId: offer._id,
    candidateId: candidate._id,
    idempotencyKey: `offer_rel:${offer._id}`,
    canRetry: false, // Contains private bearer document token
  });
});

const triggerOfferResponseEmails = safeRun(async ({ status, offer, candidate, job, actor = null }) => {
  if (status === 'Accepted' && candidate?.email) {
    const accTpl = templates.offerAcceptanceTemplate({
      candidateName: candidate.name,
      jobTitle: job.title,
      joiningDateText: formatDateShort(offer.joiningDate),
    });

    await sendEmail({
      to: candidate.email,
      recipientName: candidate.name,
      eventType: 'offer_accepted',
      subject: accTpl.subject,
      html: accTpl.html,
      text: accTpl.text,
      relatedEntity: 'Offer',
      relatedEntityId: offer._id,
      candidateId: candidate._id,
      idempotencyKey: `offer_acc:${offer._id}`,
      canRetry: true,
    });
  }

  if (['Accepted', 'Declined'].includes(status)) {
    const recipients = await resolveInternalHiringRecipients({ job, excludeUserId: actor?._id });
    if (recipients.length > 0) {
      await sendInternalHrGroupEmail({
        recipients,
        eventType: 'hr_offer_response',
        badgeText: `Offer ${status}`,
        heading: `Offer ${status}: ${candidate.name} (${job.title})`,
        summary: `The offer extended to ${candidate.name} for ${job.title} has been marked as ${status}.`,
        detailsRows: [
          { label: 'Candidate', value: candidate.name },
          { label: 'Role', value: job.title },
          { label: 'Offer Status', value: status },
          { label: 'Joining Date', value: formatDateShort(offer.joiningDate) },
        ],
        actionPath: `/offers/${offer._id}`,
        actionLabel: 'View Offer Record',
        relatedEntity: 'Offer',
        relatedEntityId: offer._id,
        candidateId: candidate._id,
        idempotencyPrefix: `hr_offer_${status.toLowerCase()}:${offer._id}`,
      });
    }
  }
});

const triggerEmployeeInviteEmail = safeRun(async ({ user, rawInviteToken, invitedBy }) => {
  const config = getEmailConfigSummary();
  const inviteUrl = `${getClientBaseUrl()}/employee/accept-invite?token=${encodeURIComponent(rawInviteToken)}`;
  const tpl = templates.employeeInvitationTemplate({
    employeeName: user.name,
    roleLabel: ROLE_LABELS[user.role] || user.role,
    department: user.department,
    inviteUrl,
    expiresInHours: config.inviteTtlHours,
    invitedByName: invitedBy?.name,
  });

  return sendEmail({
    to: user.email,
    recipientName: user.name,
    eventType: 'employee_invitation',
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    relatedEntity: 'User',
    relatedEntityId: user._id,
    userId: user._id,
    idempotencyKey: `emp_invite:${user._id}:${user.inviteExpiresAt?.getTime() || Date.now()}`,
    canRetry: false, // Single-use token
  });
});

const triggerPasswordResetEmail = safeRun(async ({ user, rawResetToken }) => {
  const config = getEmailConfigSummary();
  const resetUrl = `${getClientBaseUrl()}/employee/reset-password?token=${encodeURIComponent(rawResetToken)}`;
  const tpl = templates.passwordResetTemplate({
    employeeName: user.name,
    resetUrl,
    expiresInMinutes: config.passwordResetTtlMinutes,
  });

  return sendEmail({
    to: user.email,
    recipientName: user.name,
    eventType: 'password_reset',
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    relatedEntity: 'Auth',
    relatedEntityId: user._id,
    userId: user._id,
    idempotencyKey: `pwd_reset:${user._id}:${user.resetPasswordExpiresAt?.getTime() || Date.now()}`,
    canRetry: false,
  });
});

const triggerAccountStatusEmail = safeRun(async ({ user, changedBy, eventId = '' }) => {
  const tpl = templates.accountStatusChangedTemplate({
    employeeName: user.name,
    isActive: Boolean(user.isActive),
    changedByName: changedBy?.name,
  });

  await sendEmail({
    to: user.email,
    recipientName: user.name,
    eventType: 'account_status_changed',
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    relatedEntity: 'User',
    relatedEntityId: user._id,
    userId: user._id,
    idempotencyKey: `acct_status:${user._id}:${user.isActive}:${eventId || crypto.randomUUID()}`,
    retryContext: { changedByName: changedBy?.name || 'Administrator' },
    canRetry: true,
  });
});

const triggerPasswordChangedSecurityEmail = safeRun(async ({ user, eventId = '' }) => {
  const tpl = templates.securityPasswordChangedTemplate({
    employeeName: user.name,
    changedAtText: formatDateTimeFull(new Date()),
  });

  await sendEmail({
    to: user.email,
    recipientName: user.name,
    eventType: 'security_password_changed',
    subject: tpl.subject,
    html: tpl.html,
    text: tpl.text,
    relatedEntity: 'Auth',
    relatedEntityId: user._id,
    userId: user._id,
    idempotencyKey: `pwd_changed:${user._id}:${eventId || crypto.randomUUID()}`,
    canRetry: false,
  });
});

module.exports = {
  resolveInternalHiringRecipients,
  triggerApplicationSubmittedEmails,
  triggerVerificationResendEmail,
  triggerCandidateVerifiedToTeam,
  triggerStageChangeEmail,
  triggerInterviewEmails,
  triggerFeedbackSubmittedEmails,
  triggerOfferReleasedEmail,
  triggerOfferResponseEmails,
  triggerEmployeeInviteEmail,
  triggerPasswordResetEmail,
  triggerAccountStatusEmail,
  triggerPasswordChangedSecurityEmail,
};
