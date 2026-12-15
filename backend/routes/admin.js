const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Entry = require('../models/Entry');
const { requireAdmin } = require('../middleware/auth');
const { buildVietnameseSearchPattern, escapeRegex } = require('../domain/vietnameseSearch');
const { serializeAdminUser, destroyUserSessions, deleteUserAccount } = require('../services/adminUsers');

const router = express.Router();
router.use(requireAdmin);

router.get('/users', async (req, res, next) => {
  try {
    const statusParam = String(req.query.status || 'all').trim().toLowerCase();
    if (!['all', 'active', 'blocked'].includes(statusParam)) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Bộ lọc trạng thái tài khoản không hợp lệ.' }
      });
    }

    const query = String(req.query.q || '').trim().replace(/^@/, '').slice(0, 60);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

    const filter = {};
    if (statusParam === 'active') filter.isBlocked = { $ne: true };
    if (statusParam === 'blocked') filter.isBlocked = true;
    if (query) {
      filter.$or = [
        { displayName: { $regex: buildVietnameseSearchPattern(query), $options: 'i' } },
        { username: { $regex: escapeRegex(query), $options: 'i' } }
      ];
    }

    const [users, total, totalCount, activeCount, blockedCount, adminCount] = await Promise.all([
      User.find(filter)
        .select('_id username displayName bio avatarPath role isBlocked blockedAt createdAt')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
      User.countDocuments({}),
      User.countDocuments({ isBlocked: { $ne: true } }),
      User.countDocuments({ isBlocked: true }),
      User.countDocuments({ role: 'admin' })
    ]);

    const userIds = users.map((user) => user._id);
    const entryStats = userIds.length
      ? await Entry.aggregate([
        { $match: { author: { $in: userIds } } },
        {
          $group: {
            _id: '$author',
            total: { $sum: 1 },
            publicCount: { $sum: { $cond: [{ $eq: ['$visibility', 'public'] }, 1, 0] } }
          }
        }
      ])
      : [];
    const statsMap = new Map(entryStats.map((item) => [String(item._id), item]));

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return res.json({
      summary: { totalCount, activeCount, blockedCount, adminCount },
      users: users.map((user) => serializeAdminUser(user, statsMap.get(String(user._id)))),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages
      }
    });
  } catch (error) {
    return next(error);
  }
});

router.patch('/users/:id/block', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return userNotFound(res);
  if (typeof req.body?.blocked !== 'boolean') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Trạng thái chặn tài khoản không hợp lệ.' }
    });
  }

  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({
        error: { code: 'INVALID_ACTION', message: 'Bạn không thể tự chặn tài khoản của chính mình.' }
      });
    }

    const target = await User.findById(req.params.id);
    if (!target) return userNotFound(res);
    if (target.role === 'admin') {
      return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Không thể chặn tài khoản quản trị viên.' }
      });
    }

    target.isBlocked = req.body.blocked;
    target.blockedAt = req.body.blocked ? new Date() : null;
    await target.save();

    if (target.isBlocked) {
      await destroyUserSessions(target._id);
    }

    const [entryStats] = await Entry.aggregate([
      { $match: { author: target._id } },
      {
        $group: {
          _id: '$author',
          total: { $sum: 1 },
          publicCount: { $sum: { $cond: [{ $eq: ['$visibility', 'public'] }, 1, 0] } }
        }
      }
    ]);

    return res.json({ user: serializeAdminUser(target, entryStats) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return userNotFound(res);

  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({
        error: { code: 'INVALID_ACTION', message: 'Bạn không thể tự xóa tài khoản của chính mình.' }
      });
    }

    const target = await User.findById(req.params.id);
    if (!target) return userNotFound(res);
    if (target.role === 'admin') {
      return res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Không thể xóa tài khoản quản trị viên.' }
      });
    }

    await deleteUserAccount(target);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

function userNotFound(res) {
  return res.status(404).json({
    error: { code: 'USER_NOT_FOUND', message: 'Không tìm thấy tài khoản.' }
  });
}

module.exports = router;
