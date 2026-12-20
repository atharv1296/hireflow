const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');
const Job = require('../src/models/Job');
const Candidate = require('../src/models/Candidate');
const Interview = require('../src/models/Interview');
const Feedback = require('../src/models/Feedback');
const AuditLog = require('../src/models/AuditLog');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clear);

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const createTextPdfBuffer = (lines) => {
  const escaped = lines.map((l) => String(l).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'));
  const textOps = escaped.map((l, idx) => `${idx === 0 ? '72 740 Td' : '0 -18 Td'} (${l}) Tj`).join('\n');
  const stream = `BT\n/F1 12 Tf\n${textOps}\nET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
};

describe('Advanced Features', () => {
  test('parses PDF resume fields without persisting to MongoDB and validates file type', async () => {
    const { token: hrToken } = await loginAs('hr');
    const { token: intToken } = await loginAs('interviewer');

    const pdfBuf = createTextPdfBuffer([
      'Aarav Kulkarni',
      'aarav.kulkarni@example.com | +91 9876543210',
      '4 years of experience in full-stack engineering',
      'Skills: React, Node.js, MongoDB, TypeScript',
      'Education: B.Tech Computer Science, Pune University',
    ]);

    const res = await request(app)
      .post('/api/candidates/parse-resume')
      .set(auth(hrToken))
      .attach('resume', pdfBuf, { filename: 'aarav.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(200);
    expect(res.body.extracted.name).toBe('Aarav Kulkarni');
    expect(res.body.extracted.email).toBe('aarav.kulkarni@example.com');
    expect(res.body.extracted.phone).toContain('9876543210');
    expect(res.body.extracted.experience).toBe(4);
    expect(res.body.extracted.education).toContain('B.Tech');
    expect(res.body.extracted.skills).toEqual(expect.arrayContaining(['React', 'Node.js', 'MongoDB', 'TypeScript']));

    // Never auto-saved without validation & submission
    expect(await Candidate.countDocuments()).toBe(0);

    // Public parse endpoint also works without internal auth
    const pubParse = await request(app)
      .post('/api/public/parse-resume')
      .attach('resume', pdfBuf, { filename: 'aarav.pdf', contentType: 'application/pdf' });
    expect(pubParse.status).toBe(200);
    expect(pubParse.body.extracted.email).toBe('aarav.kulkarni@example.com');

    // Interviewer forbidden from internal parse endpoint
    const denied = await request(app)
      .post('/api/candidates/parse-resume')
      .set(auth(intToken))
      .attach('resume', pdfBuf, { filename: 'aarav.pdf', contentType: 'application/pdf' });
    expect(denied.status).toBe(403);

    // Spoofed PDF rejected
    const fake = await request(app)
      .post('/api/candidates/parse-resume')
      .set(auth(hrToken))
      .attach('resume', Buffer.from('NOT PDF'), { filename: 'fake.pdf', contentType: 'application/pdf' });
    expect(fake.status).toBe(400);
  });

  test('computes explainable candidate-job match, ranks candidates without auto-rejection, and compares side-by-side', async () => {
    const { user: hr, token: hrToken } = await loginAs('hr');
    const { user: intv, token: intToken } = await loginAs('interviewer');

    const job = await Job.create({
      title: 'Senior MERN Developer',
      department: 'Engineering',
      location: 'Remote',
      skills: ['React', 'Node.js', 'MongoDB', 'Docker'],
      experienceMin: 3,
      experienceMax: 7,
      status: 'open',
      openings: 2,
      createdBy: hr._id,
    });

    const strong = await Candidate.create({
      name: 'Strong Match',
      email: 'strong@test.com',
      phone: '9111111111',
      job: job._id,
      skills: ['ReactJS', 'Node', 'MongoDB', 'Docker', 'AWS'],
      experience: 4,
      expectedSalary: 1400000,
    });

    const weak = await Candidate.create({
      name: 'Zero Skill Match',
      email: 'weak@test.com',
      phone: '9222222222',
      job: job._id,
      skills: ['Photoshop'],
      experience: 1,
      expectedSalary: 700000,
    });

    // Add interview feedback to strong candidate (avgScore separate from matchScore)
    const iv = await Interview.create({
      candidate: strong._id,
      job: job._id,
      interviewer: intv._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: new Date('2027-03-01T10:00:00.000Z'),
      endTime: new Date('2027-03-01T11:00:00.000Z'),
      status: 'Completed',
      createdBy: hr._id,
    });
    await Feedback.create({
      interview: iv._id,
      candidate: strong._id,
      interviewer: intv._id,
      ratings: { technical: 4, communication: 4, problemSolving: 4, cultureFit: 4 },
      recommendation: 'Hire',
    });
    strong.avgScore = 4;
    await strong.save();

    const rankedRes = await request(app).get(`/api/jobs/${job._id}/candidates/ranked`).set(auth(hrToken));
    expect(rankedRes.status).toBe(200);
    expect(rankedRes.body.candidates).toHaveLength(2);
    expect(rankedRes.body.candidates[0].name).toBe('Strong Match');
    expect(rankedRes.body.candidates[0].match.matchScore).toBe(100);
    expect(rankedRes.body.candidates[0].match.matchedSkills).toHaveLength(4);
    expect(rankedRes.body.candidates[0].avgScore).toBe(4);

    // Weak match is NOT auto-rejected
    expect(rankedRes.body.candidates[1].name).toBe('Zero Skill Match');
    expect(rankedRes.body.candidates[1].stage).toBe('Applied');
    expect(rankedRes.body.candidates[1].match.missingSkills).toEqual(['React', 'Node.js', 'MongoDB', 'Docker']);
    expect(rankedRes.body.candidates[1].match.matchScore).toBeLessThan(30);

    // Side-by-side comparison endpoint
    const cmpRes = await request(app)
      .get(`/api/candidates/compare?ids=${strong._id},${weak._id}`)
      .set(auth(hrToken));
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.candidates).toHaveLength(2);
    expect(cmpRes.body.candidates[0].evaluations.averageRatings.overall).toBe(4);
    expect(cmpRes.body.candidates[0].candidate.expectedSalary).toBe(1400000);

    // Interviewer blocked from candidate comparison
    expect(
      (await request(app).get(`/api/candidates/compare?ids=${strong._id},${weak._id}`).set(auth(intToken))).status
    ).toBe(403);
  });

  test('computes interviewer availability slots and recommends non-overlapping times', async () => {
    const { user: hr, token: hrToken } = await loginAs('hr');
    const { user: intv } = await loginAs('interviewer');

    const job = await Job.create({
      title: 'QA Engineer',
      department: 'QA',
      location: 'Pune',
      status: 'open',
      openings: 1,
      createdBy: hr._id,
    });
    const cand = await Candidate.create({
      name: 'Neha',
      email: 'neha@test.com',
      phone: '9333333333',
      job: job._id,
    });

    await Interview.create({
      candidate: cand._id,
      job: job._id,
      interviewer: intv._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: new Date('2027-04-15T10:00:00.000Z'),
      endTime: new Date('2027-04-15T11:00:00.000Z'),
      status: 'Scheduled',
      createdBy: hr._id,
    });

    const avail = await request(app)
      .get(`/api/interviews/availability?interviewer=${intv._id}&date=2027-04-15&duration=60`)
      .set(auth(hrToken));

    expect(avail.status).toBe(200);
    expect(avail.body.busySlots).toHaveLength(1);
    const clocks = avail.body.availableSlots.map((s) => s.startClock);
    expect(clocks).not.toContain('09:30');
    expect(clocks).not.toContain('10:00');
    expect(clocks).not.toContain('10:30');
    expect(clocks).toContain('09:00');
    expect(clocks).toContain('11:00');
    expect(avail.body.recommendedSlots.length).toBeGreaterThan(0);
  });

  test('detects recruitment bottlenecks from real DB records and enforces immutable admin-only audit logs', async () => {
    const { user: admin, token: adminToken } = await loginAs('admin');
    const { token: hrToken } = await loginAs('hr');
    const { user: intv, token: intToken } = await loginAs('interviewer');

    const createdJob = await request(app)
      .post('/api/jobs')
      .set(auth(hrToken))
      .send({
        title: 'DevOps Engineer',
        department: 'Infra',
        location: 'Remote',
        status: 'draft',
        openings: 1,
      });
    const jobId = createdJob.body.job._id;

    await request(app).patch(`/api/jobs/${jobId}/status`).set(auth(adminToken)).send({ status: 'open' });

    // Stalled candidate (> 7 days old in Screening)
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const stalled = await Candidate.create({
      name: 'Stalled Candidate',
      email: 'stalled@test.com',
      phone: '9444444444',
      job: jobId,
      stage: 'Screening',
      createdAt: tenDaysAgo,
      updatedAt: tenDaysAgo,
    });

    // Completed interview with missing feedback
    await Interview.create({
      candidate: stalled._id,
      job: jobId,
      interviewer: intv._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: new Date(Date.now() - 48 * 3600 * 1000),
      endTime: new Date(Date.now() - 47 * 3600 * 1000),
      status: 'Completed',
      createdBy: admin._id,
    });

    const bnRes = await request(app).get('/api/dashboard/bottlenecks').set(auth(hrToken));
    expect(bnRes.status).toBe(200);
    const screeningStage = bnRes.body.stageBottlenecks.find((s) => s.stage === 'Screening');
    expect(screeningStage.stalledCount).toBe(1);
    expect(bnRes.body.operationalBottlenecks.awaitingFeedbackCount).toBe(1);
    expect(bnRes.body.alerts.length).toBeGreaterThanOrEqual(2);
    expect((await request(app).get('/api/dashboard/bottlenecks').set(auth(intToken))).status).toBe(403);

    // Audit logs accessible only to Admin, with before/after diffs
    const auditRes = await request(app).get('/api/audit-logs?action=JOB_STATUS_CHANGED').set(auth(adminToken));
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.logs).toHaveLength(1);
    expect(auditRes.body.logs[0].previousValues.status).toBe('draft');
    expect(auditRes.body.logs[0].updatedValues.status).toBe('open');

    // Non-admins blocked from audit logs
    expect((await request(app).get('/api/audit-logs').set(auth(hrToken))).status).toBe(403);
    expect((await request(app).get('/api/audit-logs').set(auth(intToken))).status).toBe(403);

    // Audit history cannot be modified or deleted via Mongoose
    await expect(AuditLog.updateOne({}, { $set: { action: 'TAMPERED' } })).rejects.toThrow(/immutable/i);
    await expect(AuditLog.deleteMany({})).rejects.toThrow(/immutable/i);
  });
});
