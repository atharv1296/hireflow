const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');
const Job = require('../src/models/Job');
const Candidate = require('../src/models/Candidate');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clear);

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const setupInterviewFixture = async () => {
  const { user: hr, token: hrToken } = await loginAs('hr');
  const { user: int1, token: int1Token } = await loginAs('interviewer', 'int1@test.com');
  const { user: int2, token: int2Token } = await loginAs('interviewer', 'int2@test.com');

  const job = await Job.create({
    title: 'Backend Engineer',
    department: 'Engineering',
    location: 'Remote',
    status: 'open',
    openings: 2,
    createdBy: hr._id,
  });

  const c1 = await Candidate.create({
    name: 'Candidate A',
    email: 'c1@test.com',
    phone: '9000000001',
    job: job._id,
    currentSalary: 800000,
    expectedSalary: 1100000,
  });

  const c2 = await Candidate.create({
    name: 'Candidate B',
    email: 'c2@test.com',
    phone: '9000000002',
    job: job._id,
  });

  return { hr, hrToken, int1, int1Token, int2, int2Token, job, c1, c2 };
};

describe('Interviews & Conflict Detection', () => {
  test('schedules interview, rejects overlapping interview for same interviewer, allows non-overlapping, and reschedules', async () => {
    const { hrToken, int1, int2, c1, c2 } = await setupInterviewFixture();

    const start1 = '2027-01-10T10:00:00.000Z';
    const end1 = '2027-01-10T11:00:00.000Z';

    // Invalid time range rejected
    const badRange = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c1._id,
      interviewer: int1._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: end1,
      endTime: start1,
    });
    expect(badRange.status).toBe(400);

    // Valid schedule
    const iv1 = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c1._id,
      interviewer: int1._id,
      round: 'Technical Round',
      mode: 'Online',
      meetingLink: 'https://meet.example.com/123',
      startTime: start1,
      endTime: end1,
    });
    expect(iv1.status).toBe(201);

    // Overlapping slot for SAME interviewer rejected (10:30 - 11:30)
    const overlap = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c2._id,
      interviewer: int1._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: '2027-01-10T10:30:00.000Z',
      endTime: '2027-01-10T11:30:00.000Z',
    });
    expect(overlap.status).toBe(409);

    // Adjacent non-overlapping slot (11:00 - 12:00) allowed
    const adjacent = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c2._id,
      interviewer: int1._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: '2027-01-10T11:00:00.000Z',
      endTime: '2027-01-10T12:00:00.000Z',
    });
    expect(adjacent.status).toBe(201);

    // Same slot for DIFFERENT interviewer allowed
    const diffInt = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c2._id,
      interviewer: int2._id,
      round: 'HR Round',
      mode: 'Offline',
      location: 'Room 2B',
      startTime: start1,
      endTime: end1,
    });
    expect(diffInt.status).toBe(201);

    // Reschedule iv1 into adjacent interview's slot -> conflict 409
    const badResched = await request(app)
      .put(`/api/interviews/${iv1.body.interview._id}`)
      .set(auth(hrToken))
      .send({
        startTime: '2027-01-10T11:15:00.000Z',
        endTime: '2027-01-10T11:45:00.000Z',
      });
    expect(badResched.status).toBe(409);

    // Cancel adjacent interview, then rescheduling into that freed slot succeeds
    const cancelled = await request(app)
      .patch(`/api/interviews/${adjacent.body.interview._id}/cancel`)
      .set(auth(hrToken))
      .send({});
    expect(cancelled.status).toBe(200);

    const goodResched = await request(app)
      .put(`/api/interviews/${iv1.body.interview._id}`)
      .set(auth(hrToken))
      .send({
        startTime: '2027-01-10T11:15:00.000Z',
        endTime: '2027-01-10T11:45:00.000Z',
      });
    expect(goodResched.status).toBe(200);
  });

  test('rejects inactive interviewer', async () => {
    const { hrToken, int1, int2, c1 } = await setupInterviewFixture();
    int1.isActive = false;
    await int1.save();

    const badRes = await request(app)
      .post('/api/interviews')
      .set(auth(hrToken))
      .send({
        candidate: c1._id,
        interviewer: int1._id,
        round: 'Technical Round',
        mode: 'Online',
        startTime: '2027-01-11T10:00:00.000Z',
        endTime: '2027-01-11T11:00:00.000Z',
      });
    expect(badRes.status).toBe(400);

    // Reject past interview date/time
    const pastRes = await request(app)
      .post('/api/interviews')
      .set(auth(hrToken))
      .send({
        candidate: c1._id,
        interviewer: int2._id,
        round: 'Technical Round',
        mode: 'Online',
        meetingLink: 'https://meet.example.com/ok',
        startTime: '2020-01-10T10:00:00.000Z',
        endTime: '2020-01-10T11:00:00.000Z',
      });
    expect(pastRes.status).toBe(400);
  });
});

describe('Interview Feedback & Evaluation', () => {
  test('restricts feedback to assigned interviewer on completed interview, calculates avgScore, and protects confidential data', async () => {
    const { hrToken, int1, int1Token, int2, int2Token, c1 } = await setupInterviewFixture();

    const ivRes = await request(app).post('/api/interviews').set(auth(hrToken)).send({
      candidate: c1._id,
      interviewer: int1._id,
      round: 'Technical Round',
      mode: 'Online',
      startTime: '2027-01-12T10:00:00.000Z',
      endTime: '2027-01-12T11:00:00.000Z',
    });
    const ivId = ivRes.body.interview._id;

    // Cannot submit before completion
    const beforeComplete = await request(app)
      .post(`/api/interviews/${ivId}/feedback`)
      .set(auth(int1Token))
      .send({
        ratings: { technical: 4, communication: 5, problemSolving: 4, cultureFit: 5 },
        recommendation: 'Hire',
      });
    expect(beforeComplete.status).toBe(400);

    // Complete interview
    const completed = await request(app).patch(`/api/interviews/${ivId}/complete`).set(auth(int1Token)).send({});
    expect(completed.status).toBe(200);

    // Unassigned interviewer int2 cannot submit feedback
    const wrongInt = await request(app)
      .post(`/api/interviews/${ivId}/feedback`)
      .set(auth(int2Token))
      .send({
        ratings: { technical: 4, communication: 4, problemSolving: 4, cultureFit: 4 },
        recommendation: 'Hold',
      });
    expect(wrongInt.status).toBe(403);

    // Invalid rating > 5 rejected
    const badRating = await request(app)
      .post(`/api/interviews/${ivId}/feedback`)
      .set(auth(int1Token))
      .send({
        ratings: { technical: 6, communication: 4, problemSolving: 4, cultureFit: 4 },
        recommendation: 'Hire',
      });
    expect(badRating.status).toBe(400);

    // Valid feedback submission
    const fbRes = await request(app)
      .post(`/api/interviews/${ivId}/feedback`)
      .set(auth(int1Token))
      .send({
        ratings: { technical: 5, communication: 4, problemSolving: 4, cultureFit: 5 },
        strengths: 'Clean architecture',
        weaknesses: 'Needs more caching depth',
        comments: 'Recommended',
        recommendation: 'Hire',
      });
    expect(fbRes.status).toBe(201);
    expect(fbRes.body.avgScore).toBe(4.5);

    // Duplicate feedback blocked
    const dupFb = await request(app)
      .post(`/api/interviews/${ivId}/feedback`)
      .set(auth(int1Token))
      .send({
        ratings: { technical: 4, communication: 4, problemSolving: 4, cultureFit: 4 },
        recommendation: 'Hire',
      });
    expect(dupFb.status).toBe(409);

    // int1 can view candidate profile (assigned) with salary fields redacted
    const profileForInt1 = await request(app).get(`/api/candidates/${c1._id}`).set(auth(int1Token));
    expect(profileForInt1.status).toBe(200);
    expect(profileForInt1.body.candidate.currentSalary).toBeUndefined();
    expect(profileForInt1.body.candidate.expectedSalary).toBeUndefined();

    // int2 cannot access candidate feedback or offers
    expect((await request(app).get(`/api/candidates/${c1._id}/feedback`).set(auth(int2Token))).status).toBe(403);
    expect((await request(app).get('/api/offers').set(auth(int1Token))).status).toBe(403);
  });
});
