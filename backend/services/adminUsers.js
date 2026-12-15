const path = require('node:path');
const mongoose = require('mongoose');
const User = require('../models/User');
const Entry = require('../models/Entry');
const Comment = require('../models/Comment');
const Draft = require('../models/Draft');
const EntryLike = require('../models/EntryLike');
const SavedEntry = require('../models/SavedEntry');
const Follow = require('../models/Follow');
const Block = require('../models/Block');
const Notification = require('../models/Notification');
const { escapeRegex } = require('../domain/vietnameseSearch');
const { removeStoredAvatar } = require('./avatarStorage');

const DEFAULT_AVATAR_DIR = path.resolve(__dirname, '..', '..', 'uploads', 'avatars');

function serializeAdminUser(user, stats) {
  return {
    id: String(user._id || user.id),
    username: user.username || '',
    displayName: user.displayName || user.username || 'Người viết',
    bio: user.bio || '',
    avatarUrl: user.avatarPath || null,
    role: user.role === 'admin' ? 'admin' : 'user',
    isBlocked: Boolean(user.isBlocked),
    blockedAt: user.blockedAt || null,
    createdAt: user.createdAt || null,
    entryCount: stats?.total || 0,
    publicEntryCount: stats?.publicCount || 0
  };
}

async function destroyUserSessions(userId) {
  if (mongoose.connection.readyState !== 1) return;
  const escapedId = escapeRegex(String(userId));
  await mongoose.connection.collection('sessions').deleteMany({
    session: { $regex: `"user":"${escapedId}"` }
  }).catch(() => {});
}

async function deleteUserAccount(user, avatarDirectory = DEFAULT_AVATAR_DIR) {
  const userId = user._id;
  const entryIds = await Entry.find({ author: userId }).distinct('_id');

  if (entryIds.length > 0) {
    await Promise.all([
      Comment.deleteMany({ entry: { $in: entryIds } }),
      EntryLike.deleteMany({ entry: { $in: entryIds } }),
      SavedEntry.deleteMany({ entry: { $in: entryIds } }),
      Notification.deleteMany({ entry: { $in: entryIds } })
    ]);
    await Entry.deleteMany({ _id: { $in: entryIds } });
  }

  const authoredCommentIds = await Comment.find({ author: userId }).distinct('_id');
  const repliedCommentIds = authoredCommentIds.length > 0
    ? await Comment.distinct('parentComment', {
      parentComment: { $in: authoredCommentIds },
      author: { $ne: userId }
    })
    : [];
  const repliedSet = new Set(repliedCommentIds.map(String));
  const softDeleteIds = authoredCommentIds.filter((id) => repliedSet.has(String(id)));
  const hardDeleteIds = authoredCommentIds.filter((id) => !repliedSet.has(String(id)));

  await Promise.all([
    Entry.updateMany({ 'accessGrants.user': userId }, { $pull: { accessGrants: { user: userId } } }),
    Draft.deleteMany({ author: userId }),
    EntryLike.deleteMany({ user: userId }),
    SavedEntry.deleteMany({ user: userId }),
    Follow.deleteMany({ $or: [{ follower: userId }, { author: userId }] }),
    Block.deleteMany({ $or: [{ blocker: userId }, { blocked: userId }] }),
    Notification.deleteMany({ $or: [{ recipient: userId }, { actor: userId }] }),
    Comment.updateMany({ 'reactions.user': userId }, { $pull: { reactions: { user: userId } } }),
    softDeleteIds.length > 0
      ? Comment.updateMany(
        { _id: { $in: softDeleteIds } },
        { $set: { deleted: true, content: 'Bình luận đã được xóa.', reactions: [] } }
      )
      : Promise.resolve(),
    hardDeleteIds.length > 0
      ? Comment.deleteMany({ _id: { $in: hardDeleteIds } })
      : Promise.resolve()
  ]);

  if (user.avatarPath) {
    await removeStoredAvatar(user.avatarPath, avatarDirectory).catch((error) => {
      console.error('Không thể xóa ảnh đại diện khi xóa tài khoản:', error.message);
    });
  }

  await destroyUserSessions(userId);
  await User.deleteOne({ _id: userId });
}

module.exports = {
  serializeAdminUser,
  destroyUserSessions,
  deleteUserAccount
};
