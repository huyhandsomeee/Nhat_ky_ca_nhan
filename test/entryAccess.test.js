const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { getEntryAccess, normalizeAccessRole, publicEntryAccessFilter } = require('../backend/domain/entryAccess');
const { validateGrantTarget } = require('../backend/domain/accessGrantRules');

const owner = 'owner-1';
const viewer = 'viewer-2';

function entry(visibility, role) {
  return {
    visibility,
    author: owner,
    accessGrants: role ? [{ user: viewer, role }] : []
  };
}

test('owners keep full access to private and public entries', () => {
  for (const visibility of ['private', 'public']) {
    assert.deepEqual(getEntryAccess(entry(visibility, 'BLOCKED'), owner), {
      role: 'OWNER', canRead: true, canComment: true, canEdit: true, canInteract: true
    });
  }
});

test('private entries remain owner-only even when a grant exists', () => {
  for (const role of ['VIEWER', 'COMMENTER', 'EDITOR']) {
    assert.deepEqual(getEntryAccess(entry('private', role), viewer), {
      role: null, canRead: false, canComment: false, canEdit: false, canInteract: false
    });
  }
});

test('explicit public roles override default public permissions', () => {
  const expected = {
    VIEWER: [true, false, false, false],
    COMMENTER: [true, true, false, false],
    EDITOR: [true, false, true, false],
    BLOCKED: [false, false, false, false]
  };

  for (const [role, permissions] of Object.entries(expected)) {
    const access = getEntryAccess(entry('public', role), viewer);
    assert.deepEqual([access.canRead, access.canComment, access.canEdit, access.canInteract], permissions, role);
    assert.equal(access.role, role);
  }
});

test('public entries retain default access for users without a grant and guests', () => {
  assert.deepEqual(getEntryAccess(entry('public'), viewer), {
    role: null, canRead: true, canComment: true, canEdit: false, canInteract: true
  });
  assert.deepEqual(getEntryAccess(entry('public'), null), {
    role: null, canRead: true, canComment: false, canEdit: false, canInteract: false
  });
});

test('a restricted public entry is visible only to its owner and directly granted users', () => {
  const restricted = { ...entry('public', 'VIEWER'), shareRestricted: true };
  assert.equal(getEntryAccess(restricted, owner).canRead, true);
  assert.equal(getEntryAccess(restricted, viewer).canRead, true);
  assert.equal(getEntryAccess(restricted, 'stranger-3').canRead, false);
  assert.equal(getEntryAccess(restricted, null).canRead, false);
});

test('public listings include restricted entries only for directly granted readers', () => {
  const clauses = publicEntryAccessFilter(viewer).$and;
  assert.deepEqual(clauses[0].$or[0], { shareRestricted: { $ne: true } });
  assert.deepEqual(clauses[0].$or[1], { author: viewer });
  assert.deepEqual(clauses[0].$or[2], {
    accessGrants: { $elemMatch: { user: viewer, role: { $in: ['VIEWER', 'COMMENTER', 'EDITOR'] } } }
  });
  assert.deepEqual(clauses[1], {
    accessGrants: { $not: { $elemMatch: { user: viewer, role: 'BLOCKED' } } }
  });
});

test('a blocked role denies all access to a public entry', () => {
  const access = getEntryAccess(entry('public', 'BLOCKED'), viewer);
  assert.equal(access.canRead, false);
  assert.equal(access.canComment, false);
  assert.equal(access.canEdit, false);
  assert.equal(access.canInteract, false);
});

test('grant validation rejects self grants and users blocked by the owner', () => {
  assert.equal(validateGrantTarget(owner, owner, false).code, 'INVALID_ACTION');
  assert.equal(validateGrantTarget(owner, viewer, true).code, 'RECIPIENT_BLOCKED');
  assert.equal(validateGrantTarget(owner, viewer, false), null);
});

test('only the four share roles can be assigned', () => {
  assert.deepEqual(['VIEWER', 'COMMENTER', 'EDITOR', 'BLOCKED'].map(normalizeAccessRole), ['VIEWER', 'COMMENTER', 'EDITOR', 'BLOCKED']);
  assert.equal(normalizeAccessRole('OWNER'), null);
});

test('grant lookup matches Mongo ObjectIds against authenticated string ids', () => {
  const authorId = new mongoose.Types.ObjectId();
  const readerId = new mongoose.Types.ObjectId();
  const access = getEntryAccess({ visibility: 'public', author: authorId, accessGrants: [{ user: readerId, role: 'VIEWER' }] }, readerId.toString());
  assert.equal(access.role, 'VIEWER');
  assert.equal(access.canRead, true);
});

test('authorization reflects a grant change on the next permission check', () => {
  const sharedEntry = entry('public', 'EDITOR');
  assert.equal(getEntryAccess(sharedEntry, viewer).canEdit, true);

  sharedEntry.accessGrants[0].role = 'VIEWER';
  assert.equal(getEntryAccess(sharedEntry, viewer).canEdit, false);
  assert.equal(getEntryAccess(sharedEntry, viewer).canRead, true);

  sharedEntry.accessGrants = [];
  assert.equal(getEntryAccess(sharedEntry, viewer).canEdit, false);
});
