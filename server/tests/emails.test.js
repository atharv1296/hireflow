const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');
const Job = require('../src/models/Job');
const Candidate = require('../src/models/Candidate');
const EmailLog = require('../src/models/EmailLog');
const { sendEmail, setTestTransport } = require('../src/services/emailService');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clear);

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF');

const extractTokenFromEmail = (emailBody, paramName = 'token') => {
  const rx = new RegExp(`[?&]${paramName}=([a-f0-9]{64})`, 'i');
  const match = String(emailBody || '').match(rx);
  return match ? match[1] : '';
};

describe('Email Verification, Notifications, Reliability & RBAC', () => {
  test('verifies public applicant email, rejects invalid/expired tokens, enforces resend cooldown, and notifies HR/Manager', async () => {
    const outbox = [];
    setTestTransport(async (envelope, meta) => {
      outbox.push({ ...envelope, meta });
      return { provider: 'smtp', messageId: `msg-${outbox.length}`, response: '250 Accepted' };
    });

    const { token: hrToken } = await loginAs('hr', 'hrteam@test.com');
    const { user: mgr } = await loginAs('manager', 'hiring.mgr@test.com');

    const job = await Job.create({
      title: 'Full Stack Developer',
      department: 'Engineering',
      location: 'Pune',
      status: 'open',
      openings: 2,
      createdBy: mgr._id,
    });

    const applyRes = await request(app)
      .post('/api/public/apply')
      .field('job', String(job._id))
      .field('name', 'Ananya Kulkarni')
      .field('email', 'ananya@example.com')
      .field('phone', '+91 9876543210')
      .attach('resume', validPdf, { filename: 'ananya.pdf', contentType: 'application/pdf' });

    expect(applyRes.status).toBe(201);
    expect(applyRes.body.application.isEmailVerified).toBe(false);
    expect(applyRes.body.application.stage).toBe('Applied');
    expect(applyRes.body.application.emailVerificationTokenHash).toBeUndefined();

    // Check sent emails: verification, application confirmation, + HR/manager alerts (real DB recipients)
    const verifyEmail = outbox.find((e) => e.meta.eventType === 'email_verification');
    const confirmEmail = outbox.find((e) => e.meta.eventType === 'application_received');
    const hrAlerts = outbox.filter((e) => e.meta.eventType === 'hr_application_received');

    expect(verifyEmail).toBeTruthy();
    expect(verifyEmail.to).toBe('ananya@example.com');
    expect(confirmEmail).toBeTruthy();
    expect(confirmEmail.html).toContain('Ananya Kulkarni');
    expect(hrAlerts.map((e) => e.to)).toEqual(
      expect.arrayContaining(['hrteam@test.com', 'hiring.mgr@test.com'])
    );

    // Invalid verification token rejected
    const badVerify = await request(app).post('/api/public/verify-email').send({ token: '0'.repeat(64) });
    expect(badVerify.status).toBe(400);

    // Immediate resend blocked by 60s cooldown (429)
    const tooSoon = await request(app)
      .post('/api/public/resend-verification')
      .send({ email: 'ananya@example.com' });
    expect(tooSoon.status).toBe(429);

    // Expired token rejected; resending after cooldown produces a valid new token
    const token1 = extractTokenFromEmail(verifyEmail.html);
    expect(token1).toHaveLength(64);
    await Candidate.findByIdAndUpdate(applyRes.body.application.id, {
      emailVerificationExpiresAt: new Date(Date.now() - 60000),
      emailVerificationSentAt: new Date(Date.now() - 120000),
    });

    const expiredRes = await request(app).post('/api/public/verify-email').send({ token: token1 });
    expect(expiredRes.status).toBe(400);

    const resendRes = await request(app)
      .post('/api/public/resend-verification')
      .send({ email: 'ananya@example.com' });
    expect(resendRes.status).toBe(200);

    const resentVerifyMail = [...outbox].reverse().find((e) => e.meta.eventType === 'email_verification');
    const token2 = extractTokenFromEmail(resentVerifyMail.html);
    expect(token2).toHaveLength(64);
    expect(token2).not.toBe(token1);

    // Valid token verifies candidate and notifies HR + Manager
    const verifiedRes = await request(app).post('/api/public/verify-email').send({ token: token2 });
    expect(verifiedRes.status).toBe(200);
    expect(verifiedRes.body.candidate.isEmailVerified).toBe(true);

    const hrVerifiedAlerts = outbox.filter((e) => e.meta.eventType === 'hr_candidate_verified');
    expect(hrVerifiedAlerts.length).toBeGreaterThanOrEqual(2);

    // Reusing consumed token rejected
    const replay = await request(app).post('/api/public/verify-email').send({ token: token2 });
    expect(replay.status).toBe(400);

    // Candidate remains verified in ATS API
    const candView = await request(app).get(`/api/candidates/${applyRes.body.application.id}`).set(auth(hrToken));
    expect(candView.status).toBe(200);
    expect(candView.body.candidate.isEmailVerified).toBe(true);
  });

  test('dispatches stage, interview, feedback, offer, acceptance, and rejection emails across recruitment lifecycle', async () => {
    const outbox = [];
    setTestTransport(async (envelope, meta) => {
      outbox.push({ ...envelope, meta });
      return { provider: 'resend', messageId: `res-${outbox.length}`, response: 'HTTP 200 accepted' };
    });

    const { token: hrToken } = await loginAs('hr', 'hr@test.com');
    const { user: mgr } = await loginAs('manager', 'mgr.owner@test.com');
    const { token: intToken, user: intv } = await loginAs('interviewer', 'panel@test.com');

    const job = await Job.create({
      title: 'Platform Backend Engineer',
      department: 'Core Platform',
      location: 'Remote',
      status: 'open',
      openings: 1,
      createdBy: mgr._id,
    });

    const c1 = await Candidate.create({
      name: 'Siddharth Joshi',
      email: 'sid@example.com',
      phone: '9888877777',
      job: job._id,
      source: 'Careers Page',
    });
    const c2 = await Candidate.create({
      name: 'Meera Iyer',
      email: 'meera@example.com',
      phone: '9888866666',
      job: job._id,
      source: 'Careers Page',
    });

    // Stage change to Screening triggers application_status_changed
    await request(app).patch(`/api/candidates/${c1._id}/stage`).set(auth(hrToken)).send({ stage: 'Screening' });
    expect(outbox.some((e) => e.meta.eventType === 'application_status_changed' && e.to === 'sid@example.com')).toBe(
      true
    );

    // Reject candidate c2 triggers polite application_rejected
    await request(app)
      .patch(`/api/candidates/${c2._id}/stage`)
      .set(auth(hrToken))
      .send({ stage: 'Rejected', rejectionReason: 'Role mismatch' });
    const rejMail = outbox.find((e) => e.meta.eventType === 'application_rejected' && e.to === 'meera@example.com');
    expect(rejMail).toBeTruthy();
    expect(rejMail.html).not.toContain('Role mismatch'); // Keeps rejection diplomatic

    // Schedule -> Reschedule -> Complete -> Feedback -> Offer Release -> Secure Offer Doc -> Offer Accept
    const ivRes = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c1._id,
      interviewer: intv._id,
      round: 'Technical Round',
      mode: 'Online',
      meetingLink: 'https://meet.example.com/tech-1',
      startTime: '2027-05-01T10:00:00.000Z',
      endTime: '2027-05-01T11:00:00.000Z',
    });
    expect(ivRes.status).toBe(201);
    const ivId = ivRes.body.interview._id;
    expect(outbox.some((e) => e.meta.eventType === 'interview_scheduled' && e.to === 'sid@example.com')).toBe(true);
    expect(outbox.some((e) => e.meta.eventType === 'hr_interview_updated' && e.to === 'panel@test.com')).toBe(true);

    await request(app).put(`/api/interviews/${ivId}`).set(auth(hrToken)).send({
      startTime: '2027-05-01T14:00:00.000Z',
      endTime: '2027-05-01T15:00:00.000Z',
    });
    expect(outbox.some((e) => e.meta.eventType === 'interview_rescheduled' && e.to === 'sid@example.com')).toBe(true);

    await request(app).patch(`/api/interviews/${ivId}/complete`).set(auth(intToken)).send({});
    await request(app)
      .post(`/api/interviews/${ivId}/feedback`)
      .set(auth(intToken))
      .send({
        ratings: { technical: 5, communication: 5, problemSolving: 4, cultureFit: 5 },
        recommendation: 'Hire',
      });
    expect(outbox.some((e) => e.meta.eventType === 'hr_feedback_submitted' && e.to === 'hr@test.com')).toBe(true);

    await request(app).patch(`/api/candidates/${c1._id}/stage`).set(auth(hrToken)).send({ stage: 'Offer' });

    const offerRes = await request(app).post('/api/offers').set(auth(hrToken)).send({
      candidate: c1._id,
      salary: 1850000,
      joiningDate: '2027-06-01',
      expiryDate: '2027-05-20',
    });
    expect(offerRes.status).toBe(201);
    const offerId = offerRes.body.offer._id;
    const offerMail = outbox.find((e) => e.meta.eventType === 'offer_released' && e.to === 'sid@example.com');
    expect(offerMail).toBeTruthy();
    expect(offerMail.html).not.toContain('18,50,000'); // Salary kept behind authorized secure document link

    const offerToken = extractTokenFromEmail(offerMail.html);
    expect(offerToken).toHaveLength(64);

    // Invalid offer token blocked (403); valid token grants authorized access to offer document
    expect((await request(app).get(`/api/public/offers/${offerId}?token=${'f'.repeat(64)}`)).status).toBe(403);
    const docRes = await request(app).get(`/api/public/offers/${offerId}?token=${offerToken}`);
    expect(docRes.status).toBe(200);
    expect(docRes.body.offer.salary).toBe(1850000);

    // Accepting offer sends candidate onboarding email & internal alert
    const accRes = await request(app)
      .patch(`/api/offers/${offerId}/status`)
      .set(auth(hrToken))
      .send({ status: 'Accepted' });
    expect(accRes.status).toBe(200);
    expect(outbox.some((e) => e.meta.eventType === 'offer_accepted' && e.to === 'sid@example.com')).toBe(true);
    expect(outbox.some((e) => e.meta.eventType === 'hr_offer_response' && e.to === 'mgr.owner@test.com')).toBe(true);
  });

  test('supports employee invite, password reset, security emails, failure resilience, idempotency, and admin-only email logs', async () => {
    const outbox = [];
    let shouldFail = false;
    setTestTransport(async (envelope, meta) => {
      if (shouldFail) throw new Error('Simulated SMTP outage 550');
      outbox.push({ ...envelope, meta });
      return { provider: 'smtp', messageId: `id-${outbox.length}`, response: '250 OK' };
    });

    const { token: adminToken } = await loginAs('admin', 'admin@test.com');
    const { token: hrToken } = await loginAs('hr', 'hr2@test.com');

    // Invite employee without password -> email sent with link; login blocked until password set
    const invRes = await request(app)
      .post('/api/users')
      .set(auth(adminToken))
      .send({
        name: 'Vikram Menon',
        email: 'vikram@test.com',
        role: 'interviewer',
        department: 'Engineering',
        sendInvite: true,
      });
    expect(invRes.status).toBe(201);
    expect(invRes.body.user.isInvitedPending).toBe(true);

    const inviteMail = outbox.find((e) => e.meta.eventType === 'employee_invitation');
    expect(inviteMail).toBeTruthy();
    const inviteToken = extractTokenFromEmail(inviteMail.html);
    expect(inviteToken).toHaveLength(64);

    // Accepting invite sets password cleanly and enables login
    const acceptInvite = await request(app).post('/api/auth/accept-invite').send({
      token: inviteToken,
      password: 'Password@123',
      confirmPassword: 'Password@123',
    });
    expect(acceptInvite.status).toBe(200);

    const loginOk = await request(app).post('/api/auth/login').send({
      email: 'vikram@test.com',
      password: 'Password@123',
    });
    expect(loginOk.status).toBe(200);

    // Forgot + Reset password flow
    await request(app).post('/api/auth/forgot-password').send({ email: 'vikram@test.com' });
    const resetMail = outbox.find((e) => e.meta.eventType === 'password_reset');
    expect(resetMail).toBeTruthy();
    const resetToken = extractTokenFromEmail(resetMail.html);

    const resetDone = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewStrong@99',
      confirmPassword: 'NewStrong@99',
    });
    expect(resetDone.status).toBe(200);
    expect(outbox.filter((e) => e.meta.eventType === 'security_password_changed').length).toBeGreaterThanOrEqual(2);

    // Simulate provider failure -> DB action succeeds, EmailLog records failed, Admin can retry when recovered
    shouldFail = true;
    const job = await Job.create({
      title: 'QA Lead',
      department: 'QA',
      location: 'Pune',
      status: 'open',
      openings: 1,
      createdBy: invRes.body.user._id,
    });
    const cand = await Candidate.create({
      name: 'Nikhil Rao',
      email: 'nikhil@example.com',
      phone: '9777711111',
      job: job._id,
      source: 'Careers Page',
    });

    const stageRes = await request(app)
      .patch(`/api/candidates/${cand._id}/stage`)
      .set(auth(hrToken))
      .send({ stage: 'Screening' });
    expect(stageRes.status).toBe(200); // Provider outage did NOT break pipeline update

    const failedLog = await EmailLog.findOne({ recipientEmail: 'nikhil@example.com', status: 'failed' });
    expect(failedLog).toBeTruthy();
    expect(failedLog.errorMessage).toContain('Simulated SMTP outage');

    // Resend verification returns 502 (never fake 200) when provider rejects delivery
    const failResend = await request(app)
      .post('/api/public/resend-verification')
      .send({ email: 'nikhil@example.com' });
    expect(failResend.status).toBe(502);

    // Resend employee invite returns 502 when provider fails; invite creation surfaces emailWarning
    const failInviteCreate = await request(app)
      .post('/api/users')
      .set(auth(adminToken))
      .send({
        name: 'Outage User',
        email: 'outage@test.com',
        role: 'interviewer',
        department: 'Engineering',
        sendInvite: true,
      });
    expect(failInviteCreate.status).toBe(201);
    expect(failInviteCreate.body.emailWarning).toContain('Simulated SMTP outage');

    const failInviteResend = await request(app)
      .post(`/api/users/${failInviteCreate.body.user._id}/resend-invite`)
      .set(auth(adminToken));
    expect(failInviteResend.status).toBe(502);
    expect(failInviteResend.body.message).toContain('Could not send invitation email');

    // Recover provider and let Admin retry failed email
    shouldFail = false;
    const retryRes = await request(app)
      .post(`/api/emails/${failedLog._id}/retry`)
      .set(auth(adminToken));
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.log.status).toBe('sent');
    expect(retryRes.body.log.attempts).toBe(2);

    // Idempotency prevents duplicate send for same event key
    const dupCheck = await sendEmail({
      to: 'nikhil@example.com',
      eventType: 'application_status_changed',
      subject: 'Dup check',
      html: '<p>Dup</p>',
      text: 'Dup',
      idempotencyKey: failedLog.idempotencyKey,
    });
    expect(dupCheck.skippedDuplicate).toBe(true);

    // HR blocked from /api/emails; Admin sees stats without exposing secrets
    expect((await request(app).get('/api/emails').set(auth(hrToken))).status).toBe(403);
    const statsRes = await request(app).get('/api/emails/stats').set(auth(adminToken));
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.stats.total).toBeGreaterThan(0);
    expect(statsRes.body.config.smtpPass).toBeUndefined();
    expect(statsRes.body.config.resendApiKey).toBeUndefined();
  });
});
