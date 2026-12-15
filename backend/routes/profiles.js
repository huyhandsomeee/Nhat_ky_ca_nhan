const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Entry = require('../models/Entry');
const { toPublicProfile } = require('../services/profileData');
const { isBlockRelationship } = require('../domain/blockAccess');
const { getEntryAccess, publicEntryAccessFilter } = require('../domain/entryAccess');

const router = express.Router();

router.get('/:id', async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return notFound(res);

  try {
    const user = await User.findById(req.params.id).select('username displayName bio avatarPath isBlocked').lean();
    if (!user || user.isBlocked) return notFound(res);
    const blocked = await isBlockRelationship(req.user?._id, user._id);
    const entries = blocked ? [] : await Entry.find({ visibility: 'public', author: user._id, ...publicEntryAccessFilter(req.user?._id) })
      .select('title content journalDate mood tags visibility createdAt author')
      .populate('author', 'displayName avatarPath')
      .sort({ journalDate: -1, createdAt: -1 })
      .limit(50)
      .lean();
    const visibleEntries = entries.filter((entry) => getEntryAccess(entry, req.user?._id).canRead);
    const publicEntryCount = blocked ? 0 : await Entry.countDocuments({ visibility: 'public', author: user._id, ...publicEntryAccessFilter(req.user?._id) });
    const response = toPublicProfile(user, visibleEntries);
    response.profile.publicEntryCount = publicEntryCount;
    return res.json(response);
  } catch (error) {
    return next(error);
  }
});

function notFound(res) {
  return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy hồ sơ này.' } });
}

module.exports = router;
