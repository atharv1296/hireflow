const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');
const Job = require('../src/models/Job');
const Candidate = require('../src/models/Candidate');
const Interview = require('../src/models/Interview');
const Feedback = require('../src/models/Feedback');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clear);

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('Offers, Notifications & Dashboard Analytics', () => {
  test('offer lifecycle moves candidate to Hired, increments filled once, auto-closes full job, and updates analytics', async () => {
    const { user: hr, token: hrToken } = await loginAs('hr');
    const { user: mgr, token: mgrToken } = await loginAs('manager', 'mgr@test.com');
    const { user: int1, token: int1Token } = await loginAs('interviewer', 'int1@test.com');

    const job = await Job.create({
      title: 'Platform Engineer',
      department: 'Engineering',
      location: 'Pune',
      status: 'open',
      openings: 1,
      filled: 0,
      createdBy: mgr._id,
    });

    const otherJob = await Job.create({
      title: 'HR Specialist',
      department: 'People',
      location: 'Pune',
      status: 'open',
      openings: 2,
      createdBy: hr._id,
    });

    const candidate = await Candidate.create({
      name: 'Karan Mehta',
      email: 'karan@test.com',
      phone: '9888888881',
      job: job._id,
      source: 'Referral',
      stage: 'Interview',
    });

    await Candidate.create({
      name: 'Other Dept Candidate',
      email: 'other@test.com',
      phone: '9888888882',
      job: otherJob._id,
      source: 'LinkedIn',
      stage: 'Applied',
    });

    const iv = await Interview.create({
      candidate: candidate._id,
      job: job._id,
      interviewer: int1._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: new Date(Date.now() + 3600 * 1000),
      endTime: new Date(Date.now() + 7200 * 1000),
      status: 'Completed',
      createdBy: hr._id,
    });

    await Feedback.create({
      interview: iv._id,
      candidate: candidate._id,
      interviewer: int1._id,
      ratings: { technical: 5, communication: 5, problemSolving: 4, cultureFit: 5 },
      recommendation: 'Hire',
    });

    // Cannot create offer before candidate reaches Offer stage
    const earlyOffer = await request(app).post('/api/offers').set(auth(hrToken)).send({
      candidate: candidate._id,
      salary: 1800000,
      joiningDate: '2027-02-01',
      expiryDate: '2027-01-15',
    });
    expect(earlyOffer.status).toBe(400);

    // Move candidate to Offer stage
    const stageRes = await request(app)
      .patch(`/api/candidates/${candidate._id}/stage`)
      .set(auth(hrToken))
      .send({ stage: 'Offer' });
    expect(stageRes.status).toBe(200);

    // Reject past offer dates and negative salary via direct API
    const pastOffer = await request(app).post('/api/offers').set(auth(hrToken)).send({
      candidate: candidate._id,
      salary: -5000,
      joiningDate: '2020-01-01',
      expiryDate: '2020-01-02',
    });
    expect(pastOffer.status).toBe(400);

    // Manager cannot create offer (HR/Admin only)
    const mgrOffer = await request(app).post('/api/offers').set(auth(mgrToken)).send({
      candidate: candidate._id,
      salary: 1800000,
      joiningDate: '2027-02-01',
      expiryDate: '2027-01-15',
    });
    expect(mgrOffer.status).toBe(403);

    // HR creates offer
    const offerRes = await request(app).post('/api/offers').set(auth(hrToken)).send({
      candidate: candidate._id,
      salary: 1800000,
      joiningDate: '2027-02-01',
      expiryDate: '2027-01-15',
    });
    expect(offerRes.status).toBe(201);
    const offerId = offerRes.body.offer._id;

    // Accept offer -> Candidate becomes Hired, Job.filled = 1, Job.status = closed
    const acceptRes = await request(app)
      .patch(`/api/offers/${offerId}/status`)
      .set(auth(hrToken))
      .send({ status: 'Accepted' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.offer.status).toBe('Accepted');

    const updatedCandidate = await Candidate.findById(candidate._id);
    const updatedJob = await Job.findById(job._id);
    expect(updatedCandidate.stage).toBe('Hired');
    expect(updatedJob.filled).toBe(1);
    expect(updatedJob.status).toBe('closed');

    // Re-accepting the same offer cannot increment filled again
    const reAccept = await request(app)
      .patch(`/api/offers/${offerId}/status`)
      .set(auth(hrToken))
      .send({ status: 'Accepted' });
    expect(reAccept.status).toBe(400);
    expect((await Job.findById(job._id)).filled).toBe(1);

    // Dashboard stats reflect real DB values per role
    const hrStats = await request(app).get('/api/dashboard/stats').set(auth(hrToken));
    expect(hrStats.status).toBe(200);
    expect(hrStats.body.stats.totalCandidates).toBe(2);
    expect(hrStats.body.stats.hiredCandidates).toBe(1);
    expect(hrStats.body.stats.openJobs).toBe(1);

    // Manager stats scoped strictly to manager's job
    const mgrStats = await request(app).get('/api/dashboard/stats').set(auth(mgrToken));
    expect(mgrStats.status).toBe(200);
    expect(mgrStats.body.stats.totalCandidates).toBe(1);
    expect(mgrStats.body.stats.hiredCandidates).toBe(1);

    // Interviewer stats restricted & funnel denied
    const intStats = await request(app).get('/api/dashboard/stats').set(auth(int1Token));
    expect(intStats.status).toBe(200);
    expect(intStats.body.stats.completedInterviews).toBe(1);
    expect(intStats.body.stats.totalCandidates).toBeUndefined();
    expect((await request(app).get('/api/dashboard/funnel').set(auth(int1Token))).status).toBe(403);

    // Notifications belong only to target user
    const sched = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: candidate._id,
      interviewer: int1._id,
      round: 'Final Round',
      mode: 'Online',
      startTime: '2027-02-05T10:00:00.000Z',
      endTime: '2027-02-05T11:00:00.000Z',
    });
    expect(sched.status).toBe(201);

    const intNotifs = await request(app).get('/api/notifications').set(auth(int1Token));
    expect(intNotifs.status).toBe(200);
    expect(intNotifs.body.unreadCount).toBe(1);
    const notifId = intNotifs.body.notifications[0]._id;

    // HR cannot mark int1's notification read
    expect((await request(app).patch(`/api/notifications/${notifId}/read`).set(auth(hrToken))).status).toBe(403);

    const readRes = await request(app).patch(`/api/notifications/${notifId}/read`).set(auth(int1Token));
    expect(readRes.status).toBe(200);
    expect(readRes.body.unreadCount).toBe(0);
  });
});
