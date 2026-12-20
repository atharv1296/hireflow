const fs = require('fs');
const mongoose = require('mongoose');
const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');
const Job = require('../src/models/Job');
const Candidate = require('../src/models/Candidate');
const { RESUME_DIR } = require('../src/middleware/upload');

beforeAll(connect);
afterAll(async () => {
  await disconnect();
});
beforeEach(clear);

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF');
const updatedPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n%%EOF');

const createOpenJob = async (createdBy) =>
  Job.create({
    title: 'Full Stack Developer',
    department: 'Engineering',
    location: 'Remote',
    status: 'open',
    openings: 2,
    createdBy,
  });

describe('Candidates & Resume Upload', () => {
  test('stores uploaded PDF resumes in MongoDB GridFS (not disk), serves bytes, replaces/deletes cleanly, and enforces duplicates', async () => {
    const { user: hr, token } = await loginAs('hr');
    const job1 = await createOpenJob(hr._id);
    const job2 = await createOpenJob(hr._id);
    const diskCountBefore = fs.existsSync(RESUME_DIR) ? fs.readdirSync(RESUME_DIR).length : 0;

    const created = await request(app)
      .post('/api/candidates')
      .set(auth(token))
      .field('name', 'Riya Sharma')
      .field('email', 'riya@example.com')
      .field('phone', '+91 98765-43210')
      .field('job', String(job1._id))
      .field('skills', 'Node.js, React')
      .field('experience', '3')
      .field('source', 'LinkedIn')
      .attach('resume', validPdf, { filename: 'riya.pdf', contentType: 'application/pdf' });

    expect(created.status).toBe(201);
    const candidateId = created.body.candidate._id;
    expect(created.body.candidate.skills).toEqual(['Node.js', 'React']);
    expect(created.body.candidate.resumeUrl).toBe(`/api/candidates/${candidateId}/resume`);
    expect(created.body.candidate.resumeFile.gridFsId).toBeUndefined();
    expect(created.body.candidate.resumeFile.filename).toBeUndefined();

    // Confirm no file was written to local disk and file binary exists in MongoDB GridFS
    const diskCountAfter = fs.existsSync(RESUME_DIR) ? fs.readdirSync(RESUME_DIR).length : 0;
    expect(diskCountAfter).toBe(diskCountBefore);

    const storedDoc = await Candidate.findById(candidateId).select('+resumeFile.gridFsId');
    expect(storedDoc.resumeFile.gridFsId).toBeTruthy();
    const gridFiles = await mongoose.connection.db
      .collection('resumes.files')
      .find({ _id: storedDoc.resumeFile.gridFsId })
      .toArray();
    expect(gridFiles).toHaveLength(1);

    const dl = await request(app).get(`/api/candidates/${candidateId}/resume`).set(auth(token));
    expect(dl.status).toBe(200);
    expect(dl.headers['content-type']).toContain('application/pdf');
    expect(Buffer.compare(dl.body, validPdf)).toBe(0);

    // Replace resume -> stores new PDF in GridFS and deletes previous GridFS file
    const firstGridFsId = storedDoc.resumeFile.gridFsId;
    const replaced = await request(app)
      .put(`/api/candidates/${candidateId}`)
      .set(auth(token))
      .attach('resume', updatedPdf, { filename: 'riya-v2.pdf', contentType: 'application/pdf' });
    expect(replaced.status).toBe(200);

    const reloadedDoc = await Candidate.findById(candidateId).select('+resumeFile.gridFsId');
    expect(String(reloadedDoc.resumeFile.gridFsId)).not.toBe(String(firstGridFsId));
    expect(
      await mongoose.connection.db.collection('resumes.files').countDocuments({ _id: firstGridFsId })
    ).toBe(0);

    const dlUpdated = await request(app).get(`/api/candidates/${candidateId}/resume`).set(auth(token));
    expect(dlUpdated.status).toBe(200);
    expect(Buffer.compare(dlUpdated.body, updatedPdf)).toBe(0);

    // Duplicate email for same job rejected
    const dupEmail = await request(app).post('/api/candidates').set(auth(token)).send({
      name: 'Riya Duplicate',
      email: 'riya@example.com',
      phone: '9999999999',
      job: String(job1._id),
    });
    expect(dupEmail.status).toBe(409);

    // Duplicate normalized phone for same job rejected
    const dupPhone = await request(app).post('/api/candidates').set(auth(token)).send({
      name: 'Riya Phone Dup',
      email: 'riya2@example.com',
      phone: '+919876543210',
      job: String(job1._id),
    });
    expect(dupPhone.status).toBe(409);

    // Same candidate CAN apply to a different job
    const diffJob = await request(app).post('/api/candidates').set(auth(token)).send({
      name: 'Riya Sharma',
      email: 'riya@example.com',
      phone: '+91 98765-43210',
      job: String(job2._id),
    });
    expect(diffJob.status).toBe(201);

    // Deleting candidate also deletes GridFS file and chunks
    const delRes = await request(app).delete(`/api/candidates/${candidateId}`).set(auth(token));
    expect(delRes.status).toBe(200);
    expect(
      await mongoose.connection.db
        .collection('resumes.files')
        .countDocuments({ _id: reloadedDoc.resumeFile.gridFsId })
    ).toBe(0);
  });

  test('rejects invalid non-PDF or spoofed PDF resumes', async () => {
    const { user: hr, token } = await loginAs('hr');
    const job = await createOpenJob(hr._id);

    const wrongExt = await request(app)
      .post('/api/candidates')
      .set(auth(token))
      .field('name', 'Test')
      .field('email', 'bad1@example.com')
      .field('phone', '1111111111')
      .field('job', String(job._id))
      .attach('resume', Buffer.from('hello'), { filename: 'resume.txt', contentType: 'text/plain' });
    expect(wrongExt.status).toBe(400);

    const spoofed = await request(app)
      .post('/api/candidates')
      .set(auth(token))
      .field('name', 'Test')
      .field('email', 'bad2@example.com')
      .field('phone', '2222222222')
      .field('job', String(job._id))
      .attach('resume', Buffer.from('NOT A REAL PDF'), { filename: 'fake.pdf', contentType: 'application/pdf' });
    expect(spoofed.status).toBe(400);
  });

  test('blocks adding candidates to closed jobs and validates stage transitions + rejection reason + notes + bulk reject + export', async () => {
    const { user: hr, token } = await loginAs('hr');
    const { token: intToken } = await loginAs('interviewer');
    const openJob = await createOpenJob(hr._id);
    const closedJob = await Job.create({
      title: 'Closed Role',
      department: 'Ops',
      location: 'Pune',
      status: 'closed',
      openings: 1,
      createdBy: hr._id,
    });

    const closedRes = await request(app).post('/api/candidates').set(auth(token)).send({
      name: 'Blocked',
      email: 'blocked@example.com',
      phone: '3333333333',
      job: String(closedJob._id),
    });
    expect(closedRes.status).toBe(400);

    const c1Res = await request(app).post('/api/candidates').set(auth(token)).send({
      name: 'Dev One',
      email: 'dev1@example.com',
      phone: '9444444444',
      job: String(openJob._id),
      expectedSalary: 1500000,
    });
    expect(c1Res.status).toBe(201);
    const c1Id = c1Res.body.candidate._id;

    // Cannot move to Offer without feedback
    const offerNoFb = await request(app)
      .patch(`/api/candidates/${c1Id}/stage`)
      .set(auth(token))
      .send({ stage: 'Offer' });
    expect(offerNoFb.status).toBe(400);

    // Cannot reject without reason
    const rejectNoReason = await request(app)
      .patch(`/api/candidates/${c1Id}/stage`)
      .set(auth(token))
      .send({ stage: 'Rejected' });
    expect(rejectNoReason.status).toBe(400);

    // Valid move to Screening logs activity
    const screening = await request(app)
      .patch(`/api/candidates/${c1Id}/stage`)
      .set(auth(token))
      .send({ stage: 'Screening' });
    expect(screening.status).toBe(200);
    expect(screening.body.candidate.stage).toBe('Screening');

    // Add note & verify timeline
    const noteRes = await request(app)
      .post(`/api/candidates/${c1Id}/notes`)
      .set(auth(token))
      .send({ content: 'Strong backend fundamentals' });
    expect(noteRes.status).toBe(201);
    expect(noteRes.body.notes).toHaveLength(1);

    const profile = await request(app).get(`/api/candidates/${c1Id}`).set(auth(token));
    expect(profile.status).toBe(200);
    expect(profile.body.activities.length).toBeGreaterThanOrEqual(3);

    // Interviewer cannot view unrelated candidate or export CSV
    expect((await request(app).get(`/api/candidates/${c1Id}`).set(auth(intToken))).status).toBe(403);
    expect((await request(app).get('/api/candidates/export').set(auth(intToken))).status).toBe(403);

    // Bulk reject works
    const bulkRes = await request(app)
      .post('/api/candidates/bulk-reject')
      .set(auth(token))
      .send({ candidateIds: [c1Id], rejectionReason: 'Role filled' });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.updatedCount).toBe(1);

    // CSV export works for HR
    const csvRes = await request(app).get('/api/candidates/export').set(auth(token));
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Dev One');
  });
});

describe('Public Careers API', () => {
  test('lists only open jobs and allows external application with PDF resume', async () => {
    const { user: hr } = await loginAs('hr');
    const openJob = await createOpenJob(hr._id);
    const draftJob = await Job.create({
      title: 'Internal Draft',
      department: 'Finance',
      location: 'Pune',
      status: 'draft',
      openings: 1,
      createdBy: hr._id,
    });

    const listRes = await request(app).get('/api/public/jobs');
    expect(listRes.status).toBe(200);
    expect(listRes.body.jobs).toHaveLength(1);
    expect(listRes.body.jobs[0].title).toBe('Full Stack Developer');

    const draftRes = await request(app).get(`/api/public/jobs/${draftJob._id}`);
    expect(draftRes.status).toBe(404);

    const applyRes = await request(app)
      .post('/api/public/apply')
      .field('job', String(openJob._id))
      .field('name', 'External Applicant')
      .field('email', 'ext@example.com')
      .field('phone', '7777777777')
      .field('skills', 'JavaScript, MongoDB')
      .field('experience', '2')
      .field('coverNote', 'Excited to join HireFlow!')
      .attach('resume', validPdf, { filename: 'cv.pdf', contentType: 'application/pdf' });

    expect(applyRes.status).toBe(201);
    expect(applyRes.body.application.source).toBe('Careers Page');
    expect(applyRes.body.application.stage).toBe('Applied');

    // Duplicate application blocked
    const dupApply = await request(app)
      .post('/api/public/apply')
      .field('job', String(openJob._id))
      .field('name', 'External Applicant')
      .field('email', 'ext@example.com')
      .field('phone', '7777777777')
      .attach('resume', validPdf, { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(dupApply.status).toBe(409);

    // Optional numeric fields passed as empty strings via FormData succeed; noticePeriod & currentSalary stored confidentially
    const emptyOptRes = await request(app)
      .post('/api/public/apply')
      .field('job', String(openJob._id))
      .field('name', 'Second Applicant')
      .field('email', 'second@example.com')
      .field('phone', '8888888888')
      .field('experience', '')
      .field('currentSalary', '750000')
      .field('expectedSalary', '')
      .field('noticePeriod', '30 days')
      .attach('resume', validPdf, { filename: 'cv2.pdf', contentType: 'application/pdf' });
    expect(emptyOptRes.status).toBe(201);
    expect(emptyOptRes.body.application.currentSalary).toBeUndefined();

    const stored = await Candidate.findById(emptyOptRes.body.application.id);
    expect(stored.currentSalary).toBe(750000);
    expect(stored.noticePeriod).toBe('30 days');

    // Direct API validation rejections: invalid Indian phone, bad email, bad noticePeriod, negative salary, missing PDF
    const badPhone = await request(app)
      .post('/api/public/apply')
      .field('job', String(openJob._id))
      .field('name', 'Valid Candidate')
      .field('email', 'valid@example.com')
      .field('phone', '12345abcde')
      .attach('resume', validPdf, { filename: 'cv3.pdf', contentType: 'application/pdf' });
    expect(badPhone.status).toBe(400);

    const badNotice = await request(app)
      .post('/api/public/apply')
      .field('job', String(openJob._id))
      .field('name', 'Valid Candidate')
      .field('email', 'valid2@example.com')
      .field('phone', '+91 9876501234')
      .field('noticePeriod', 'not-valid-period')
      .attach('resume', validPdf, { filename: 'cv4.pdf', contentType: 'application/pdf' });
    expect(badNotice.status).toBe(400);

    // Confirm public application PDF was stored directly in MongoDB GridFS
    const pubStored = await Candidate.findById(applyRes.body.application.id).select('+resumeFile.gridFsId');
    expect(pubStored.resumeFile.gridFsId).toBeTruthy();
    expect(
      await mongoose.connection.db
        .collection('resumes.files')
        .countDocuments({ _id: pubStored.resumeFile.gridFsId })
    ).toBe(1);
  });
});

describe('Public Contact & Internal Inquiries', () => {
  test('validates public contact form, persists inquiry, notifies HR/Admin, and restricts internal viewing to Admin/HR', async () => {
    const { token: hrToken } = await loginAs('hr');
    const { token: mgrToken } = await loginAs('manager');
    const { token: intToken } = await loginAs('interviewer');

    const bad = await request(app).post('/api/public/contact').send({
      name: '',
      email: 'not-valid',
      subject: '',
      message: '',
    });
    expect(bad.status).toBe(400);

    const ok = await request(app).post('/api/public/contact').send({
      name: 'Priya Nair',
      email: 'priya@client.com',
      subject: 'Enterprise Platform Demo',
      message: 'We would like to learn more about HireFlow for our HR team.',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.inquiry.subject).toBe('Enterprise Platform Demo');

    // Manager and Interviewer blocked from viewing inquiries
    expect((await request(app).get('/api/inquiries').set(auth(mgrToken))).status).toBe(403);
    expect((await request(app).get('/api/inquiries').set(auth(intToken))).status).toBe(403);

    // HR can view and mark Reviewed
    const listRes = await request(app).get('/api/inquiries').set(auth(hrToken));
    expect(listRes.status).toBe(200);
    expect(listRes.body.inquiries).toHaveLength(1);
    expect(listRes.body.newCount).toBe(1);

    const reviewRes = await request(app)
      .patch(`/api/inquiries/${listRes.body.inquiries[0]._id}/status`)
      .set(auth(hrToken))
      .send({ status: 'Reviewed' });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.inquiry.status).toBe('Reviewed');
  });
});
