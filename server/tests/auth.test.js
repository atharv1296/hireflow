const jwt = require('jsonwebtoken');
const request = require('supertest');
const { app, connect, disconnect, clear, loginAs } = require('./setup');

beforeAll(connect);
afterAll(disconnect);
beforeEach(clear);

describe('Auth', () => {
  test('logs in with valid credentials and never returns the password', async () => {
    await loginAs('hr');
    const res = await request(app).post('/api/auth/login').send({ email: 'hr@test.com', password: 'secret123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.password).toBeUndefined();
  });

  test('rejects a wrong password with 401', async () => {
    await loginAs('hr');
    const res = await request(app).post('/api/auth/login').send({ email: 'hr@test.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  test('validates login input', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.details.length).toBeGreaterThan(0);
  });

  test('protected route needs a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('blocks a deactivated user', async () => {
    const { user, token } = await loginAs('hr');
    user.isActive = false;
    await user.save();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('changes password with strong password & confirmPassword and rejects weak/mismatched passwords', async () => {
    const { token } = await loginAs('hr');

    // Weak password rejected
    const weak = await request(app)
      .put('/api/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'secret123', newPassword: 'weak', confirmPassword: 'weak' });
    expect(weak.status).toBe(400);

    // Mismatched confirmPassword rejected
    const mismatch = await request(app)
      .put('/api/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'secret123', newPassword: 'NewSecret@1', confirmPassword: 'WrongConfirm@1' });
    expect(mismatch.status).toBe(400);

    const res = await request(app)
      .put('/api/auth/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'secret123', newPassword: 'NewSecret@1', confirmPassword: 'NewSecret@1' });
    expect(res.status).toBe(200);

    const login = await request(app).post('/api/auth/login').send({ email: 'hr@test.com', password: 'NewSecret@1' });
    expect(login.status).toBe(200);
  });

  test('rejects unknown email, invalid token, and expired token', async () => {
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@test.com', password: 'secret123' });
    expect(unknown.status).toBe(401);

    const invalid = await request(app).get('/api/auth/me').set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalid.status).toBe(401);

    const { user } = await loginAs('hr');
    const expiredToken = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '-1s' });
    const expired = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expiredToken}`);
    expect(expired.status).toBe(401);
  });

  test('updates own profile, normalizes Indian mobile phone, and supports logout', async () => {
    const { token } = await loginAs('hr');
    const badPhone = await request(app)
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'HR123', phone: 'abc9876543' });
    expect(badPhone.status).toBe(400);

    const profileRes = await request(app)
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'HR Lead', department: 'People Ops', phone: '+91-9876543210' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.user.department).toBe('People Ops');
    expect(profileRes.body.user.phone).toBe('9876543210');

    const logoutRes = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);
  });
});

describe('Users & roles', () => {
  test('an interviewer cannot create users', async () => {
    const { token } = await loginAs('interviewer');
    const res = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Test User', email: 'x@test.com', password: 'Secret@123', confirmPassword: 'Secret@123', role: 'hr' });
    expect(res.status).toBe(403);
  });

  test('HR can create an interviewer but not an admin', async () => {
    const { token } = await loginAs('hr');
    const ok = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Ivy Rao', email: 'ivy@test.com', password: 'Secret@123', confirmPassword: 'Secret@123', role: 'interviewer' });
    expect(ok.status).toBe(201);

    const denied = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Eve Nair', email: 'eve@test.com', password: 'Secret@123', confirmPassword: 'Secret@123', role: 'admin' });
    expect(denied.status).toBe(403);
  });

  test('duplicate email returns 409', async () => {
    const { token } = await loginAs('admin');
    const body = { name: 'Dup User', email: 'dup@test.com', password: 'Secret@123', confirmPassword: 'Secret@123', role: 'hr' };
    await request(app).post('/api/users').set('Authorization', `Bearer ${token}`).send(body);
    const res = await request(app).post('/api/users').set('Authorization', `Bearer ${token}`).send(body);
    expect(res.status).toBe(409);
  });

  test('admin cannot deactivate themselves', async () => {
    const { user, token } = await loginAs('admin');
    const res = await request(app)
      .patch(`/api/users/${user._id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false });
    expect(res.status).toBe(400);
  });

  test('validates strict email, Indian phone, name, and password complexity on user creation', async () => {
    const { token } = await loginAs('admin');

    // Invalid emails rejected
    for (const badEmail of ['abc@', 'abc.com', 'abc@domain']) {
      const r = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Priya Verma', email: badEmail, password: 'Secret@123', confirmPassword: 'Secret@123', role: 'hr' });
      expect(r.status).toBe(400);
    }

    // Invalid names rejected
    const badName = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'John123', email: 'john@test.com', password: 'Secret@123', confirmPassword: 'Secret@123', role: 'hr' });
    expect(badName.status).toBe(400);

    // Creates user with normalized uppercase+spaces email, Indian phone, and hyphen/apostrophe name
    const created = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: "  Jean-Luc O'Connor  ",
        email: '  JOHN.DOE@GMAIL.COM  ',
        password: 'Secret@123',
        confirmPassword: 'Secret@123',
        role: 'interviewer',
        department: 'Engineering',
        phone: '+91 99999-99999',
      });
    expect(created.status).toBe(201);
    expect(created.body.user.name).toBe("Jean-Luc O'Connor");
    expect(created.body.user.email).toBe('john.doe@gmail.com');
    expect(created.body.user.phone).toBe('9999999999');
    expect(created.body.user.department).toBe('Engineering');

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: '  JOHN.DOE@GMAIL.COM ', password: 'Secret@123' });
    expect(loginRes.status).toBe(200);
  });
});
