const escapeHtml = (value = '') =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const renderRows = (rows = []) => {
  const validRows = rows.filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '');
  if (!validRows.length) return '';
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;background:#f8fafc;">
      ${validRows
        .map(
          ({ label, value }) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;width:38%;vertical-align:top;font-weight:600;">${escapeHtml(label)}</td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;vertical-align:top;">${escapeHtml(value)}</td>
        </tr>`
        )
        .join('')}
    </table>
  `;
};

const renderEmailLayout = ({
  preheader = '',
  badge = 'HireFlow Notification',
  heading = '',
  greeting = '',
  bodyParagraphs = [],
  detailsRows = [],
  ctaUrl = '',
  ctaLabel = '',
  secondaryNote = '',
  footerNote = 'This is an automated communication from HireFlow Recruitment Platform.',
}) => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
          <!-- Brand Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#061224 0%,#0A192F 60%,#112A4C 100%);padding:24px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <span style="display:inline-block;width:36px;height:36px;line-height:36px;text-align:center;border-radius:8px;background:#2563eb;color:#ffffff;font-weight:700;font-size:14px;letter-spacing:0.5px;vertical-align:middle;">HF</span>
                    <span style="display:inline-block;margin-left:10px;color:#ffffff;font-size:18px;font-weight:700;vertical-align:middle;letter-spacing:-0.2px;">HireFlow</span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(59,130,246,0.2);border:1px solid rgba(147,197,253,0.35);color:#bfdbfe;font-size:11px;font-weight:600;">${escapeHtml(badge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Body -->
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 14px;font-size:21px;line-height:1.3;color:#0A192F;font-weight:700;">${escapeHtml(heading)}</h1>
              ${greeting ? `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(greeting)}</p>` : ''}
              ${bodyParagraphs
                .filter(Boolean)
                .map((p) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#334155;">${escapeHtml(p)}</p>`)
                .join('')}
              ${renderRows(detailsRows)}
              ${
                ctaUrl && ctaLabel
                  ? `<div style="margin:24px 0 18px;">
                      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;border-radius:8px;">${escapeHtml(ctaLabel)}</a>
                    </div>
                    <p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">If the button does not work, copy and paste this link: <a href="${escapeHtml(ctaUrl)}" style="color:#2563eb;">${escapeHtml(ctaUrl)}</a></p>`
                  : ''
              }
              ${
                secondaryNote
                  ? `<div style="margin-top:18px;padding:12px 14px;background:#f8fafc;border-left:3px solid #2563eb;border-radius:6px;font-size:12px;line-height:1.55;color:#475569;">${escapeHtml(secondaryNote)}</div>`
                  : ''
              }
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;font-size:12px;color:#64748b;line-height:1.5;">
              <p style="margin:0 0 4px;"><strong>HireFlow Recruitment Platform</strong> · <a href="${escapeHtml(clientUrl)}" style="color:#2563eb;text-decoration:none;">Visit Portal</a></p>
              <p style="margin:0;">${escapeHtml(footerNote)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `HireFlow — ${heading}`,
    '',
    greeting,
    ...bodyParagraphs.filter(Boolean),
    ...detailsRows
      .filter((r) => r && r.value)
      .map((r) => `${r.label}: ${r.value}`),
    ctaUrl ? `${ctaLabel}: ${ctaUrl}` : '',
    secondaryNote,
    '',
    footerNote,
  ].filter(Boolean);

  return { html, text: textLines.join('\n') };
};

const emailVerificationTemplate = ({ candidateName, jobTitle, verificationUrl, expiresInHours = 24 }) => {
  const subject = `Verify your email address — ${jobTitle} at HireFlow`;
  const rendered = renderEmailLayout({
    preheader: `Please confirm your email for your ${jobTitle} application at HireFlow.`,
    badge: 'Email Verification',
    heading: 'Confirm Your Email Address',
    greeting: `Hi ${candidateName},`,
    bodyParagraphs: [
      `Thank you for applying for the ${jobTitle} position at HireFlow. Please verify your email address so our recruitment team knows we can reach you reliably regarding interviews and updates.`,
    ],
    detailsRows: [
      { label: 'Position', value: jobTitle },
      { label: 'Link Validity', value: `Expires in ${expiresInHours} hours` },
    ],
    ctaUrl: verificationUrl,
    ctaLabel: 'Verify Email Address',
    secondaryNote:
      'Your application has been safely recorded. If you did not apply for this position, you can ignore this email.',
  });
  return { subject, ...rendered };
};

const applicationReceivedTemplate = ({
  candidateName,
  jobTitle,
  department,
  applicationRef,
  submittedDate,
  isEmailVerified = false,
}) => {
  const subject = `Application Received: ${jobTitle} (${applicationRef})`;
  const rendered = renderEmailLayout({
    preheader: `Your application for ${jobTitle} has been received by HireFlow.`,
    badge: 'Application Received',
    heading: 'We Received Your Application',
    greeting: `Hi ${candidateName},`,
    bodyParagraphs: [
      `Thank you for your interest in joining HireFlow. Your application for ${jobTitle} has been received and logged in our Applicant Tracking System.`,
      isEmailVerified
        ? 'Our HR and hiring team will carefully review your profile against role qualifications and reach out if shortlisted.'
        : 'Please remember to click the verification link in your separate verification email so our team can prioritize your contact readiness.',
    ],
    detailsRows: [
      { label: 'Application Reference', value: applicationRef },
      { label: 'Role', value: jobTitle },
      { label: 'Department', value: department },
      { label: 'Submitted On', value: submittedDate },
      { label: 'Current Stage', value: 'Applied' },
    ],
  });
  return { subject, ...rendered };
};

const applicationStatusUpdateTemplate = ({
  candidateName,
  jobTitle,
  previousStage,
  newStage,
  nextSteps = '',
}) => {
  const subject = `Application Status Update: ${jobTitle} — ${newStage}`;
  const defaultNextSteps =
    newStage === 'Screening'
      ? 'Our HR coordinator will review your profile details and connect with you regarding initial screening.'
      : newStage === 'Interview'
        ? 'You have advanced to the interview stage. Our team will share interview schedule invitations soon.'
        : newStage === 'Offer'
          ? 'Congratulations on progressing to the Offer stage! Our HR team will follow up with formal offer details.'
          : 'Our team will notify you about upcoming steps.';

  const rendered = renderEmailLayout({
    preheader: `Your application for ${jobTitle} moved from ${previousStage} to ${newStage}.`,
    badge: 'Status Update',
    heading: `Your Application Advanced to ${newStage}`,
    greeting: `Hi ${candidateName},`,
    bodyParagraphs: [
      `We wanted to share an update on your application for the ${jobTitle} role at HireFlow.`,
      nextSteps || defaultNextSteps,
    ],
    detailsRows: [
      { label: 'Position', value: jobTitle },
      { label: 'Previous Stage', value: previousStage },
      { label: 'Current Stage', value: newStage },
    ],
  });
  return { subject, ...rendered };
};

const interviewInvitationTemplate = ({
  candidateName,
  jobTitle,
  round,
  mode,
  dateTimeText,
  timezone,
  meetingLink,
  location,
  interviewerName,
  interviewerEmail,
  reschedulingContact,
}) => {
  const subject = `Interview Invitation: ${round} — ${jobTitle}`;
  const rendered = renderEmailLayout({
    preheader: `${round} scheduled on ${dateTimeText} (${timezone}).`,
    badge: 'Interview Scheduled',
    heading: `Interview Scheduled: ${round}`,
    greeting: `Hi ${candidateName},`,
    bodyParagraphs: [
      `Your ${round} for the ${jobTitle} role at HireFlow has been scheduled. Please find the session details below.`,
    ],
    detailsRows: [
      { label: 'Role', value: jobTitle },
      { label: 'Interview Round', value: round },
      { label: 'Date & Time', value: `${dateTimeText} (${timezone})` },
      { label: 'Format', value: mode },
      mode === 'Online'
        ? { label: 'Meeting Link', value: meetingLink || 'To be shared before the call' }
        : { label: 'Location', value: location || 'HireFlow Office' },
      { label: 'Interviewer', value: interviewerEmail ? `${interviewerName} (${interviewerEmail})` : interviewerName },
    ],
    ctaUrl: mode === 'Online' && meetingLink ? meetingLink : '',
    ctaLabel: mode === 'Online' && meetingLink ? 'Join Interview Link' : '',
    secondaryNote: `Need to request a reschedule? Please reply to ${reschedulingContact || 'our HR team'} at least 24 hours before the scheduled slot.`,
  });
  return { subject, ...rendered };
};

const interviewRescheduledTemplate = ({
  candidateName,
  jobTitle,
  round,
  mode,
  dateTimeText,
  timezone,
  meetingLink,
  location,
  interviewerName,
  reschedulingContact,
}) => {
  const subject = `Interview Rescheduled: ${round} — ${jobTitle}`;
  const rendered = renderEmailLayout({
    preheader: `Updated schedule for ${round}: ${dateTimeText} (${timezone}).`,
    badge: 'Schedule Updated',
    heading: `Updated Interview Schedule`,
    greeting: `Hi ${candidateName},`,
    bodyParagraphs: [
      `Your ${round} for the ${jobTitle} position has been updated. Please replace any earlier calendar holds with the new schedule below.`,
    ],
    detailsRows: [
      { label: 'Role', value: jobTitle },
      { label: 'Round', value: round },
      { label: 'Updated Date & Time', value: `${dateTimeText} (${timezone})` },
      { label: 'Format', value: mode },
      mode === 'Online'
        ? { label: 'Meeting Link', value: meetingLink || 'To be shared before the call' }
        : { label: 'Location', value: location || 'HireFlow Office' },
      { label: 'Interviewer', value: interviewerName },
    ],
    ctaUrl: mode === 'Online' && meetingLink ? meetingLink : '',
    ctaLabel: mode === 'Online' && meetingLink ? 'Join Interview Link' : '',
    secondaryNote: `If this updated time does not work for you, please notify ${reschedulingContact || 'our HR team'} as soon as possible.`,
  });
  return { subject, ...rendered };
};

const interviewCancelledTemplate = ({
  candidateName,
  jobTitle,
  round,
  originalDateTimeText,
  reschedulingContact,
}) => {
  const subject = `Interview Cancelled: ${round} — ${jobTitle}`;
  const rendered = renderEmailLayout({
    preheader: `Notice regarding cancellation of your ${round} interview.`,
    badge: 'Interview Cancelled',
    heading: 'Interview Session Cancelled',
    greeting: `Hi ${candidateName},`,
    bodyParagraphs: [
      `Please note that your upcoming ${round} for the ${jobTitle} position has been cancelled by our recruitment coordination team.`,
      'Our HR team will contact you shortly if the interview is being rescheduled or if further updates apply.',
    ],
    detailsRows: [
      { label: 'Role', value: jobTitle },
      { label: 'Round', value: round },
      { label: 'Previously Scheduled', value: originalDateTimeText },
    ],
    secondaryNote: `For questions regarding rescheduling, please contact ${reschedulingContact || 'hr@hireflow.company'}.`,
  });
  return { subject, ...rendered };
};

const offerReleaseTemplate = ({
  candidateName,
  jobTitle,
  department,
  joiningDateText,
  expiryDateText,
  offerUrl,
  compensationText = '',
}) => {
  const subject = `Official Job Offer: ${jobTitle} at HireFlow`;
  const rendered = renderEmailLayout({
    preheader: `We are delighted to extend a formal job offer for ${jobTitle}.`,
    badge: 'Job Offer Released',
    heading: `Offer of Employment: ${jobTitle}`,
    greeting: `Dear ${candidateName},`,
    bodyParagraphs: [
      `Congratulations! Following our interviews and team discussions, HireFlow is pleased to extend a formal offer for the position of ${jobTitle}.`,
      `Please review your confidential offer document via the secure link below and confirm your decision on or before ${expiryDateText}.`,
    ],
    detailsRows: [
      { label: 'Position', value: jobTitle },
      { label: 'Department', value: department },
      ...(compensationText ? [{ label: 'Offered Compensation', value: compensationText }] : []),
      { label: 'Proposed Joining Date', value: joiningDateText },
      { label: 'Acceptance Deadline', value: expiryDateText },
    ],
    ctaUrl: offerUrl,
    ctaLabel: 'View Secure Offer Details',
    secondaryNote:
      'For privacy and security, this personalized offer link is intended exclusively for you. Do not share this link externally.',
  });
  return { subject, ...rendered };
};

const offerAcceptanceTemplate = ({ candidateName, jobTitle, joiningDateText }) => {
  const subject = `Offer Accepted & Onboarding Next Steps: ${jobTitle}`;
  const rendered = renderEmailLayout({
    preheader: `Welcome to HireFlow! Here are your onboarding next steps.`,
    badge: 'Offer Accepted',
    heading: `Welcome to HireFlow, ${candidateName}!`,
    greeting: `Dear ${candidateName},`,
    bodyParagraphs: [
      `Thank you for accepting our offer for the ${jobTitle} role! Your status has been updated to Hired in our system, and we are excited to welcome you aboard.`,
      'Our HR team will connect with you prior to your start date with pre-boarding documentation, workspace setup details, and orientation timing.',
    ],
    detailsRows: [
      { label: 'Role', value: jobTitle },
      { label: 'Expected Joining Date', value: joiningDateText },
      { label: 'Status', value: 'Offer Accepted · Onboarding Pending' },
    ],
  });
  return { subject, ...rendered };
};

const rejectionTemplate = ({ candidateName, jobTitle }) => {
  const subject = `Update on Your Application for ${jobTitle} at HireFlow`;
  const rendered = renderEmailLayout({
    preheader: `Thank you for your time and interest in ${jobTitle} at HireFlow.`,
    badge: 'Application Update',
    heading: `Update Regarding Your ${jobTitle} Application`,
    greeting: `Dear ${candidateName},`,
    bodyParagraphs: [
      `Thank you sincerely for taking the time to apply and connect with our team regarding the ${jobTitle} opening at HireFlow.`,
      'After careful consideration of all applicants against our current requirements, we will not be moving forward with your candidacy for this specific opening at this time.',
      'We appreciate your effort throughout the process and encourage you to keep an eye on our Careers Portal for future opportunities that align with your experience.',
    ],
    detailsRows: [
      { label: 'Position', value: jobTitle },
      { label: 'Application Status', value: 'Closed' },
    ],
  });
  return { subject, ...rendered };
};

const passwordResetTemplate = ({ employeeName, resetUrl, expiresInMinutes = 30 }) => {
  const subject = 'Reset Your HireFlow Employee Password';
  const rendered = renderEmailLayout({
    preheader: `Password reset link expires in ${expiresInMinutes} minutes.`,
    badge: 'Security Request',
    heading: 'Password Reset Request',
    greeting: `Hi ${employeeName},`,
    bodyParagraphs: [
      'We received a request to reset the password for your HireFlow Employee Portal account. Use the secure button below to set a new strong password.',
    ],
    detailsRows: [{ label: 'Link Validity', value: `${expiresInMinutes} minutes (single use)` }],
    ctaUrl: resetUrl,
    ctaLabel: 'Reset Employee Password',
    secondaryNote:
      'If you did not request a password reset, please ignore this email—your existing password remains unchanged.',
  });
  return { subject, ...rendered };
};

const employeeInvitationTemplate = ({
  employeeName,
  roleLabel,
  department,
  inviteUrl,
  expiresInHours = 48,
  invitedByName,
}) => {
  const subject = 'Invitation to Join HireFlow Employee Workspace';
  const rendered = renderEmailLayout({
    preheader: `Complete your HireFlow employee account setup (${roleLabel}).`,
    badge: 'Employee Invitation',
    heading: 'You Are Invited to HireFlow',
    greeting: `Welcome ${employeeName},`,
    bodyParagraphs: [
      `${invitedByName || 'An administrator'} has created a ${roleLabel} account for you on the HireFlow Applicant Tracking System.`,
      'For security reasons, passwords are never emailed. Click below to create your password and activate access.',
    ],
    detailsRows: [
      { label: 'Assigned Role', value: roleLabel },
      ...(department ? [{ label: 'Department', value: department }] : []),
      { label: 'Setup Link Validity', value: `Expires in ${expiresInHours} hours` },
    ],
    ctaUrl: inviteUrl,
    ctaLabel: 'Set Password & Activate Account',
  });
  return { subject, ...rendered };
};

const accountStatusChangedTemplate = ({ employeeName, isActive, changedByName }) => {
  const statusWord = isActive ? 'Activated' : 'Deactivated';
  const subject = `Your HireFlow Employee Account Has Been ${statusWord}`;
  const rendered = renderEmailLayout({
    preheader: `Account status changed to ${statusWord}.`,
    badge: `Account ${statusWord}`,
    heading: `Employee Account ${statusWord}`,
    greeting: `Hi ${employeeName},`,
    bodyParagraphs: [
      isActive
        ? `Your HireFlow employee workspace access has been reactivated by ${changedByName || 'an administrator'}. You can now sign in with your company credentials.`
        : `Your HireFlow employee workspace access has been deactivated by ${changedByName || 'an administrator'}. If you believe this was in error, please contact your HR or Admin lead.`,
    ],
    detailsRows: [{ label: 'Account Status', value: statusWord }],
  });
  return { subject, ...rendered };
};

const securityPasswordChangedTemplate = ({ employeeName, changedAtText }) => {
  const subject = 'Security Notice: Your HireFlow Password Was Changed';
  const rendered = renderEmailLayout({
    preheader: 'Security notification regarding your HireFlow account password.',
    badge: 'Security Alert',
    heading: 'Password Changed Successfully',
    greeting: `Hi ${employeeName},`,
    bodyParagraphs: [
      'This is a security confirmation that your HireFlow Employee Portal password was updated.',
    ],
    detailsRows: [{ label: 'Changed At', value: changedAtText }],
    secondaryNote:
      'If you did not perform this change, contact your HireFlow Admin immediately to deactivate your account and reset credentials.',
  });
  return { subject, ...rendered };
};

const hrNotificationTemplate = ({
  recipientName = 'Team',
  badgeText = 'HR Alert',
  heading,
  summary,
  detailsRows = [],
  actionUrl = '',
  actionLabel = 'Open in HireFlow',
}) => {
  const rendered = renderEmailLayout({
    preheader: summary,
    badge: badgeText,
    heading,
    greeting: `Hi ${recipientName},`,
    bodyParagraphs: [summary],
    detailsRows,
    ctaUrl: actionUrl,
    ctaLabel: actionLabel,
    footerNote: 'Internal HireFlow recruitment alert sent to authorized staff based on role assignments.',
  });
  return { subject: `[HireFlow] ${heading}`, ...rendered };
};

module.exports = {
  escapeHtml,
  renderEmailLayout,
  emailVerificationTemplate,
  applicationReceivedTemplate,
  applicationStatusUpdateTemplate,
  interviewInvitationTemplate,
  interviewRescheduledTemplate,
  interviewCancelledTemplate,
  offerReleaseTemplate,
  offerAcceptanceTemplate,
  rejectionTemplate,
  passwordResetTemplate,
  employeeInvitationTemplate,
  accountStatusChangedTemplate,
  securityPasswordChangedTemplate,
  hrNotificationTemplate,
};
