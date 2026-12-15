const User = require('../models/User');

async function ensureAdminFromEnv() {
  const username = String(process.env.ADMIN_USERNAME || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  const displayName = String(process.env.ADMIN_DISPLAY_NAME || '').trim() || 'Quản trị viên';

  if (!username || username.length < 3 || username.length > 30 || /\s/.test(username)) {
    return null;
  }

  const existing = await User.findOne({ username });
  if (existing) {
    let changed = false;
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      changed = true;
    }
    if (existing.isBlocked) {
      existing.isBlocked = false;
      existing.blockedAt = null;
      changed = true;
    }
    if (!String(existing.displayName || '').trim()) {
      existing.displayName = displayName;
      changed = true;
    }
    if (changed) await existing.save();
    return existing;
  }

  if (password.length < 6) {
    return null;
  }

  const adminUser = new User({
    username,
    password,
    displayName: displayName.slice(0, 40),
    role: 'admin'
  });
  await adminUser.save();
  return adminUser;
}

module.exports = { ensureAdminFromEnv };
