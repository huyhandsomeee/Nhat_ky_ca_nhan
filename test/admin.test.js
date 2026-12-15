const test = require('node:test');
const assert = require('node:assert/strict');
const session = require('express-session');
const { createApp } = require('../backend/server');
const { requireAdmin } = require('../backend/middleware/auth');
const { serializeAdminUser } = require('../backend/services/adminUsers');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

test('requireAdmin rejects unauthenticated and non-admin requests', () => {
  let nextCalled = false;
  const unauthRes = createMockRes();
  requireAdmin({ isAuthenticated: () => false }, unauthRes, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(unauthRes.statusCode, 401);
  assert.equal(unauthRes.body.error.code, 'AUTH_REQUIRED');

  const userRes = createMockRes();
  requireAdmin({ isAuthenticated: () => true, user: { _id: 'u1', role: 'user' } }, userRes, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(userRes.statusCode, 403);
  assert.equal(userRes.body.error.code, 'ADMIN_REQUIRED');

  const adminRes = createMockRes();
  requireAdmin({ isAuthenticated: () => true, user: { _id: 'a1', role: 'admin' } }, adminRes, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test('serializeAdminUser excludes sensitive fields and normalizes metadata', () => {
  const createdAt = new Date('2026-10-22T08:00:00.000Z');
  const blockedAt = new Date('2026-10-25T09:00:00.000Z');
  const result = serializeAdminUser({
    _id: '507f1f77bcf86cd799439011',
    username: 'lan',
    password: 'hashed-password',
    displayName: 'Lan',
    bio: 'Ghi chép mỗi tối.',
    avatarPath: '/api/avatars/test.png',
    role: 'user',
    isBlocked: true,
    blockedAt,
    createdAt
  }, { total: 4, publicCount: 2 });

  assert.deepEqual(result, {
    id: '507f1f77bcf86cd799439011',
    username: 'lan',
    displayName: 'Lan',
    bio: 'Ghi chép mỗi tối.',
    avatarUrl: '/api/avatars/test.png',
    role: 'user',
    isBlocked: true,
    blockedAt,
    createdAt,
    entryCount: 4,
    publicEntryCount: 2
  });
  assert.equal('password' in result, false);
});

test('admin routes require authentication at the HTTP boundary', async (t) => {
  const app = createApp({ sessionStore: new session.MemoryStore() });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const listRes = await fetch(`${baseUrl}/api/admin/users`);
  assert.equal(listRes.status, 401);
  assert.equal((await listRes.json()).error.code, 'AUTH_REQUIRED');

  const blockRes = await fetch(`${baseUrl}/api/admin/users/507f1f77bcf86cd799439011/block`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blocked: true })
  });
  assert.equal(blockRes.status, 401);
  assert.equal((await blockRes.json()).error.code, 'AUTH_REQUIRED');

  const deleteRes = await fetch(`${baseUrl}/api/admin/users/507f1f77bcf86cd799439011`, {
    method: 'DELETE'
  });
  assert.equal(deleteRes.status, 401);
  assert.equal((await deleteRes.json()).error.code, 'AUTH_REQUIRED');
});
