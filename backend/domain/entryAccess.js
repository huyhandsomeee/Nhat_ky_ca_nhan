const ACCESS_ROLES = ['VIEWER', 'COMMENTER', 'EDITOR', 'BLOCKED'];
const READ_ROLES = ['VIEWER', 'COMMENTER', 'EDITOR'];

function getEntryAccess(entry, userId) {
  if (!entry) return deniedAccess();

  const authorId = idOf(entry.author);
  const normalizedUserId = idOf(userId);
  if (normalizedUserId && authorId === normalizedUserId) {
    return { role: 'OWNER', canRead: true, canComment: true, canEdit: true, canInteract: true };
  }

  if (entry.visibility !== 'public') return deniedAccess();

  const grant = normalizedUserId && (entry.accessGrants || []).find((item) => idOf(item.user) === normalizedUserId);
  if (grant?.role === 'BLOCKED') return { role: 'BLOCKED', canRead: false, canComment: false, canEdit: false, canInteract: false };
  if (grant) {
    return {
      role: grant.role,
      canRead: true,
      canComment: grant.role === 'COMMENTER',
      canEdit: grant.role === 'EDITOR',
      canInteract: false
    };
  }

  if (entry.shareRestricted) return deniedAccess();

  return { role: null, canRead: true, canComment: Boolean(normalizedUserId), canEdit: false, canInteract: Boolean(normalizedUserId) };
}

function normalizeAccessRole(value) {
  return ACCESS_ROLES.includes(value) ? value : null;
}

function publicEntryAccessFilter(userId) {
  const clauses = [{ $or: [
    { shareRestricted: { $ne: true } },
    ...(userId ? [
      { author: userId },
      { accessGrants: { $elemMatch: { user: userId, role: { $in: READ_ROLES } } } }
    ] : [])
  ] }];
  if (userId) clauses.push({ accessGrants: { $not: { $elemMatch: { user: userId, role: 'BLOCKED' } } } });
  return { $and: clauses };
}

function deniedAccess() {
  return { role: null, canRead: false, canComment: false, canEdit: false, canInteract: false };
}

function idOf(value) {
  const id = value?._id ?? value?.id ?? value;
  return id ? String(id) : null;
}

module.exports = { ACCESS_ROLES, READ_ROLES, getEntryAccess, normalizeAccessRole, publicEntryAccessFilter };
