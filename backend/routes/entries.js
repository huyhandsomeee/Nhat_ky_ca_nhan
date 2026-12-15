const express = require('express');
const mongoose = require('mongoose');
const Entry = require('../models/Entry');
const Comment = require('../models/Comment');
const EntryLike = require('../models/EntryLike');
const SavedEntry = require('../models/SavedEntry');
const User = require('../models/User');
const Block = require('../models/Block');
const { moodsByDateFromLatestEntries, summarizeMoodWeek } = require('../domain/moodStats');
const { buildDateTagFilter, isCalendarDate } = require('../domain/entrySearch');
const { requireAuth, requireProfile } = require('../middleware/auth');
const { MOODS, validateEntryInput, normalizeEntryInput, canDeleteComment } = require('../domain/entryRules');
const { getHiddenAuthors, isBlockRelationship, removeHiddenReactions } = require('../domain/blockAccess');
const { ACCESS_ROLES, getEntryAccess, normalizeAccessRole } = require('../domain/entryAccess');
const { validateGrantTarget } = require('../domain/accessGrantRules');

const router = express.Router();
router.use(requireAuth, requireProfile);

router.get('/share-users', async (req, res, next) => {
  const query = String(req.query.q || '').trim().replace(/^@/, '').slice(0, 60);
  if (query.length < 2) return res.json({ users: [] });
  try {
    const blockedIds = await Block.find({ blocker: req.user._id }).distinct('blocked');
    const pattern = new RegExp(escapeRegex(query), 'i');
    const users = await User.find({
      _id: { $nin: [req.user._id, ...blockedIds] },
      isBlocked: { $ne: true },
      $or: [{ username: pattern }, { displayName: pattern }]
    }).select('username displayName avatarPath').sort({ username: 1 }).limit(12).lean();
    return res.json({ users: users.map((user) => ({ id: user._id, username: user.username, displayName: user.displayName || user.username, avatarPath: user.avatarPath })) });
  } catch (error) { return next(error); }
});

router.get('/:id/access', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
  try {
    const entry = await Entry.findOne({ _id: req.params.id, author: req.user._id }).populate('accessGrants.user', 'username displayName avatarPath');
    if (!entry) return notFound(res);
    return res.json({ restricted: entry.shareRestricted, visibility: entry.visibility, grants: entry.accessGrants.filter((grant) => grant.user).map((grant) => ({ user: { id: grant.user._id, username: grant.user.username, displayName: grant.user.displayName || grant.user.username, avatarPath: grant.user.avatarPath }, role: grant.role })) });
  } catch (error) { return next(error); }
});

router.patch('/:id/access', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
  if (typeof req.body?.restricted !== 'boolean') return validationResponse(res, [{ field: 'restricted', message: 'Chế độ truy cập không hợp lệ.' }]);
  try {
    const entry = await Entry.findOne({ _id: req.params.id, author: req.user._id });
    if (!entry) return notFound(res);
    entry.shareRestricted = req.body.restricted;
    await entry.save();
    return res.json({ restricted: entry.shareRestricted });
  } catch (error) { return next(error); }
});

router.put('/:id/access/:userId', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.userId)) return notFound(res);
  const role = normalizeAccessRole(req.body?.role);
  if (!role) return validationResponse(res, [{ field: 'role', message: `Vai trò cần là một trong: ${ACCESS_ROLES.join(', ')}.` }]);
  try {
    const entry = await Entry.findOne({ _id: req.params.id, author: req.user._id });
    if (!entry) return notFound(res);
    const selfGrant = validateGrantTarget(req.user._id, req.params.userId, false);
    if (selfGrant) return res.status(400).json({ error: selfGrant });
    const target = await User.findById(req.params.userId).select('_id');
    if (!target) return notFound(res);
    const blocked = await Block.exists({ blocker: req.user._id, blocked: target._id });
    const invalidTarget = validateGrantTarget(req.user._id, target._id, Boolean(blocked));
    if (invalidTarget) return res.status(400).json({ error: invalidTarget });
    entry.accessGrants = entry.accessGrants.filter((grant) => String(grant.user) !== String(target._id));
    entry.accessGrants.push({ user: target._id, role });
    if (role !== 'BLOCKED') entry.shareRestricted = true;
    await entry.save();
    await entry.populate('accessGrants.user', 'username displayName avatarPath');
    const grant = entry.accessGrants.find((item) => String(item.user?._id || item.user) === String(target._id));
    return res.json({ grant: { user: { id: target._id, username: grant.user.username, displayName: grant.user.displayName || grant.user.username, avatarPath: grant.user.avatarPath }, role: grant.role } });
  } catch (error) { return next(error); }
});

router.delete('/:id/access/:userId', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.userId)) return notFound(res);
  try {
    const entry = await Entry.findOne({ _id: req.params.id, author: req.user._id });
    if (!entry) return notFound(res);
    entry.accessGrants = entry.accessGrants.filter((grant) => String(grant.user) !== req.params.userId);
    await entry.save();
    return res.status(204).end();
  } catch (error) { return next(error); }
});

router.get('/stats', async (req, res, next) => {
  try {
    const today = vietnameseToday();
    const [totalCount, monthCount, moods, weekEntries] = await Promise.all([
      Entry.countDocuments({ author: req.user._id }),
      Entry.countDocuments({ author: req.user._id, journalDate: { $regex: `^${today.slice(0, 7)}-` } }),
      Entry.aggregate([{ $match: { author: req.user._id, journalDate: { $regex: `^${today.slice(0, 7)}-` }, mood: { $ne: null } } }, { $group: { _id: '$mood', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 1 }]),
      Entry.find({ author: req.user._id, journalDate: { $gte: shiftDate(today, -6), $lte: today } }).select('journalDate mood createdAt').sort({ createdAt: -1 }).lean()
    ]);
    const moodByDate = moodsByDateFromLatestEntries(weekEntries);
    const week = Array.from({ length: 7 }, (_, index) => { const date = shiftDate(today, index - 6); return { date, mood: moodByDate[date] || null }; });
    const weeklyMoodSummary = summarizeMoodWeek(week);
    return res.json({ today, totalCount, monthCount, popularMood: moods[0]?._id || null, week, ...weeklyMoodSummary });
  } catch (error) { return next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const mood = String(req.query.mood || '').trim();
    const visibility = String(req.query.visibility || '').trim();
    const tag = String(req.query.tag || '').trim().replace(/^#+/, '').slice(0, 30);
    const date = String(req.query.date || '').trim();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const sortOrder = String(req.query.sort || 'newest').trim();
    if (mood && !MOODS.includes(mood)) return validationResponse(res, [{ field: 'mood', message: 'Tâm trạng không hợp lệ.' }]);
    if (visibility && !['private', 'public'].includes(visibility)) return validationResponse(res, [{ field: 'visibility', message: 'Chế độ hiển thị không hợp lệ.' }]);
    if (date && !isCalendarDate(date)) return validationResponse(res, [{ field: 'date', message: 'Ngày nhật ký không hợp lệ.' }]);
    if (!['newest', 'oldest'].includes(sortOrder)) return validationResponse(res, [{ field: 'sort', message: 'Thứ tự sắp xếp không hợp lệ.' }]);

    const conditions = [{ author: req.user._id }];
    for (const [field, value] of Object.entries(buildDateTagFilter({ date, tag }))) conditions.push({ [field]: value });
    if (mood) conditions.push({ mood });
    if (visibility) conditions.push({ visibility });
    const filter = conditions.length === 1 ? conditions[0] : { $and: conditions };
    const sort = sortOrder === 'oldest' ? { journalDate: 1, createdAt: 1 } : { journalDate: -1, createdAt: -1 };
    const entries = await Entry.find(filter).populate('author', 'username displayName avatarPath').sort(sort).skip((page - 1) * limit).limit(limit + 1);
    const hasMore = entries.length > limit;
    if (hasMore) entries.pop();
    res.json({ entries, date, page, hasMore });
  } catch (error) {
    next(error);
  }
});

router.get('/calendar', async (req, res, next) => {
  const month = String(req.query.month || '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return validationResponse(res, [{ field: 'month', message: 'Tháng cần có định dạng YYYY-MM.' }]);
  }
  try {
    const days = await Entry.aggregate([
      { $match: { author: req.user._id, journalDate: { $regex: `^${month}-` } } },
      { $group: { _id: '$journalDate', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: '$_id', count: 1 } }
    ]);
    return res.json({ month, days });
  } catch (error) {
    return next(error);
  }
});

router.get('/tags/suggestions', async (req, res, next) => {
  try {
    const query = String(req.query.q || '').trim().replace(/^#+/, '').slice(0, 30);
    const match = { author: req.user._id };
    const pipeline = [{ $match: match }, { $unwind: '$tags' }];
    if (query) pipeline.push({ $match: { tags: { $regex: escapeRegex(query), $options: 'i' } } });
    pipeline.push(
      { $group: { _id: '$tags', uses: { $sum: 1 } } },
      { $sort: { uses: -1, _id: 1 } },
      { $limit: 8 },
      { $project: { _id: 0, tag: '$_id', uses: 1 } }
    );
    return res.json({ suggestions: await Entry.aggregate(pipeline) });
  } catch (error) { return next(error); }
});

router.post('/', async (req, res, next) => {
  try {
    const errors = validateEntryInput(req.body, vietnameseToday());
    if (errors.length) return validationResponse(res, errors);
    const entry = await Entry.create({ ...normalizeEntryInput(req.body), author: req.user._id });
    return res.status(201).json({ entry });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
  try {
    const entry = await Entry.findById(req.params.id)
      .populate('author', 'username displayName avatarPath');
    const access = getEntryAccess(entry, req.user._id);
    if (!entry || !access.canRead || (access.role !== 'OWNER' && await isBlockRelationship(req.user._id, entry.author))) return notFound(res);
    const hiddenAuthors = await getHiddenAuthors(req.user._id);
    const comments = await Comment.find({ entry: entry._id, author: { $nin: hiddenAuthors } }).populate('author', 'displayName').populate('reactions.user', 'displayName').sort({ createdAt: 1 });
    removeHiddenReactions(comments, hiddenAuthors);
    const entryData = entry.toObject();
    delete entryData.accessGrants;
    return res.json({ entry: { ...entryData, permissions: access }, comments });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/visibility', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
  const visibility = String(req.body?.visibility || '');
  if (!['private', 'public'].includes(visibility)) {
    return validationResponse(res, [{ field: 'visibility', message: 'Chế độ hiển thị không hợp lệ.' }]);
  }
  try {
    const entry = await Entry.findById(req.params.id);
    if (!entry) return notFound(res);
    if (String(entry.author) !== String(req.user._id)) return notFound(res);
    entry.visibility = visibility;
    await entry.save();
    const entryData = entry.toObject();
    delete entryData.accessGrants;
    return res.json({ entry: entryData });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
  try {
    const entry = await Entry.findById(req.params.id);
    if (!entry) return notFound(res);
    const access = getEntryAccess(entry, req.user._id);
    if (!access.canEdit || (access.role !== 'OWNER' && await isBlockRelationship(req.user._id, entry.author))) return notFound(res);
    const errors = validateEntryInput(req.body, vietnameseToday());
    if (errors.length) return validationResponse(res, errors);
    const normalized = normalizeEntryInput(req.body);
    if (!access.canEdit || access.role !== 'OWNER') normalized.visibility = entry.visibility;
    entry.set(normalized);
    await entry.save();
    const entryData = entry.toObject();
    delete entryData.accessGrants;
    return res.json({ entry: entryData });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);
  try {
    const entry = await Entry.findOneAndDelete({ _id: req.params.id, author: req.user._id });
    if (!entry) return notFound(res);
    await Comment.deleteMany({ entry: entry._id });
    await Promise.all([EntryLike.deleteMany({ entry: entry._id }), SavedEntry.deleteMany({ entry: entry._id })]);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.delete('/:entryId/comments/:commentId', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.entryId) || !mongoose.isValidObjectId(req.params.commentId)) return notFound(res);
  try {
    const entry = await Entry.findById(req.params.entryId);
    if (!entry) return notFound(res);
    const access = getEntryAccess(entry, req.user._id);
    if (!access.canRead || (access.role !== 'OWNER' && await isBlockRelationship(req.user._id, entry.author))) return notFound(res);
    const comment = await Comment.findOne({ _id: req.params.commentId, entry: entry._id });
    if (!comment) return notFound(res);
    if (access.role !== 'OWNER' && String(comment.author) === String(req.user._id) && !access.canComment) return notFound(res);

    if (!canDeleteComment(comment, entry, req.user._id)) {
      if (entry.visibility === 'private') return notFound(res);
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Bạn không có quyền xóa bình luận này.' } });
    }
    const hasReplies = await Comment.exists({ parentComment: comment._id });
    if (hasReplies) {
      comment.content = 'Bình luận đã được xóa.';
      comment.deleted = true;
      comment.reactions = [];
      await comment.save();
    } else {
      await comment.deleteOne();
    }
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

function validationResponse(res, errors) {
  return res.status(400).json({
    error: {
      code: 'VALIDATION_ERROR',
      message: 'Hãy kiểm tra lại các trường đã nhập.',
      fields: Object.fromEntries(errors.map((error) => [error.field, error.message]))
    }
  });
}

function notFound(res) {
  return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy bài viết.' } });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function vietnameseToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
}

function shiftDate(value, offset) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

module.exports = router;
