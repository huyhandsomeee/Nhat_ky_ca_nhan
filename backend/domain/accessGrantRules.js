function validateGrantTarget(ownerId, targetId, isBlockedByOwner) {
  if (String(ownerId) === String(targetId)) return { code: 'INVALID_ACTION', message: 'Chủ bài không thể tự cấp quyền cho mình.' };
  if (isBlockedByOwner) return { code: 'RECIPIENT_BLOCKED', message: 'Bạn không thể cấp quyền cho người mình đã chặn.' };
  return null;
}

module.exports = { validateGrantTarget };
