const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clear);

const validJob = {
  title: 'Backend Engineer',
  department: 'Engineering',
  location: 'Pune',
  skills: ['Node.js', 'MongoDB'],
  openings: 2,
};

const auth = (token) => ({ Authorization: `Bearer ${token}` });

describe('Jobs', () => {
  test('HR creates a job; it can be opened by status change', async () => {
    const { token } = await loginAs('hr');
    const created = await request(app).post('/api/jobs').set(auth(token)).send(validJob);
    expect(created.status).toBe(201);
    expect(created.body.job.status).toBe('draft');

    const opened = await request(app)
      .patch(`/api/jobs/${created.body.job._id}/status`)
      .set(auth(token))
      .send({ status: 'open' });
    expect(opened.status).toBe(200);
    expect(opened.body.job.status).toBe('open');
    expect(opened.body.job.approvedBy).toBeTruthy();
  });

  test('a manager can only request a job as draft, even if they ask for open', async () => {
    const { token } = await loginAs('manager');
    const res = await request(app).post('/api/jobs').set(auth(token)).send({ ...validJob, status: 'open' });
    expect(res.status).toBe(201);
    expect(res.body.job.status).toBe('draft');
  });

  test('a manager cannot approve (change status)', async () => {
    const { token } = await loginAs('manager');
    const created = await request(app).post('/api/jobs').set(auth(token)).send(validJob);
    const res = await request(app)
      .patch(`/api/jobs/${created.body.job._id}/status`)
      .set(auth(token))
      .send({ status: 'open' });
    expect(res.status).toBe(403);
  });

  test('an interviewer can view jobs but not create them', async () => {
    const { token } = await loginAs('interviewer');
    expect((await request(app).get('/api/jobs').set(auth(token))).status).toBe(200);
    expect((await request(app).post('/api/jobs').set(auth(token)).send(validJob)).status).toBe(403);
  });

  test('validates required fields and salary range', async () => {
    const { token } = await loginAs('hr');
    const missing = await request(app).post('/api/jobs').set(auth(token)).send({ title: 'No dept' });
    expect(missing.status).toBe(400);

    const badSalary = await request(app)
      .post('/api/jobs')
      .set(auth(token))
      .send({ ...validJob, salaryMin: 100000, salaryMax: 50000 });
    expect(badSalary.status).toBe(400);
  });

  test('invalid id returns 400, unknown id returns 404', async () => {
    const { token } = await loginAs('hr');
    expect((await request(app).get('/api/jobs/not-an-id').set(auth(token))).status).toBe(400);
    expect((await request(app).get('/api/jobs/64b7f0c2a1b2c3d4e5f60718').set(auth(token))).status).toBe(404);
  });

  test('filters and paginates', async () => {
    const { token } = await loginAs('hr');
    for (let i = 0; i < 3; i++) {
      await request(app).post('/api/jobs').set(auth(token)).send({ ...validJob, title: `Eng ${i}` });
    }
    await request(app).post('/api/jobs').set(auth(token)).send({ ...validJob, title: 'Designer', department: 'Design' });

    const byDept = await request(app).get('/api/jobs?department=Design').set(auth(token));
    expect(byDept.body.total).toBe(1);

    const page = await request(app).get('/api/jobs?limit=2&page=2').set(auth(token));
    expect(page.body.jobs).toHaveLength(2);
    expect(page.body.pages).toBe(2);
  });

  test('cannot reduce openings below filled count', async () => {
    const { token } = await loginAs('hr');
    const created = await request(app).post('/api/jobs').set(auth(token)).send(validJob);
    const Job = require('../src/models/Job');
    await Job.findByIdAndUpdate(created.body.job._id, { filled: 2 });

    const res = await request(app)
      .put(`/api/jobs/${created.body.job._id}`)
      .set(auth(token))
      .send({ openings: 1 });
    expect(res.status).toBe(400);
  });

  test('validates experienceMax and salaryMin updates against existing salaryMax', async () => {
    const { token } = await loginAs('hr');
    const badExp = await request(app)
      .post('/api/jobs')
      .set(auth(token))
      .send({ ...validJob, experienceMin: 5, experienceMax: 2 });
    expect(badExp.status).toBe(400);

    const created = await request(app)
      .post('/api/jobs')
      .set(auth(token))
      .send({ ...validJob, salaryMin: 40000, salaryMax: 80000, experienceMin: 1, experienceMax: 4, status: 'open' });
    expect(created.status).toBe(201);

    const raiseMinTooHigh = await request(app)
      .put(`/api/jobs/${created.body.job._id}`)
      .set(auth(token))
      .send({ salaryMin: 90000 });
    expect(raiseMinTooHigh.status).toBe(400);
  });

  test('supports partial text search and hides drafts from interviewers', async () => {
    const { token: hrToken } = await loginAs('hr');
    const { token: intToken } = await loginAs('interviewer');
    await request(app).post('/api/jobs').set(auth(hrToken)).send({ ...validJob, title: 'Senior Backend Engineer', status: 'open' });
    await request(app).post('/api/jobs').set(auth(hrToken)).send({ ...validJob, title: 'Secret Draft Role', status: 'draft' });

    const searchRes = await request(app).get('/api/jobs?q=Back').set(auth(intToken));
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.total).toBe(1);
    expect(searchRes.body.jobs[0].title).toBe('Senior Backend Engineer');
  });

  test('blocks deleting a job that has candidates', async () => {
    const { token } = await loginAs('hr');
    const created = await request(app).post('/api/jobs').set(auth(token)).send({ ...validJob, status: 'open' });
    const jobId = created.body.job._id;

    await request(app).post('/api/candidates').set(auth(token)).send({
      name: 'Alice Dev',
      email: 'alice@example.com',
      phone: '9876543210',
      job: jobId,
    });

    const delBlocked = await request(app).delete(`/api/jobs/${jobId}`).set(auth(token));
    expect(delBlocked.status).toBe(400);
  });
});
