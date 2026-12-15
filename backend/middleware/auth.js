function requireAuth(req, res, next) {
  if (req.isAuthenticated?.()) return next();
  return res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Hãy đăng nhập để tiếp tục.' } });
}

function requireProfile(req, res, next) {
  if (String(req.user?.displayName || '').trim()) return next();
  return res.status(403).json({ error: { code: 'PROFILE_SETUP_REQUIRED', message: 'Hãy đặt biệt danh trước khi tiếp tục.' } });
}

function requireAdmin(req, res, next) {
  if (!req.isAuthenticated?.()) {
    return res.status(401).json({ error: { code: 'AUTH_REQUIRED', message: 'Hãy đăng nhập để tiếp tục.' } });
  }
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: { code: 'ADMIN_REQUIRED', message: 'Chỉ tài khoản quản trị viên mới có quyền truy cập.' } });
  }
  return next();
}

module.exports = { requireAuth, requireProfile, requireAdmin };
