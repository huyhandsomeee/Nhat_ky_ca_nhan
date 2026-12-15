const mongoose = require('mongoose');
const Block = require('../models/Block');
const User = require('../models/User');

async function getHiddenAuthors(viewerId) {
  const queries = [];
  if (viewerId) {
    queries.push(
      Block.find({ blocked: viewerId }).distinct('blocker'),
      Block.find({ blocker: viewerId }).distinct('blocked')
    );
  }
  if (mongoose.connection.readyState === 1) {
    queries.push(User.find({ isBlocked: true }).distinct('_id'));
  }
  if (!queries.length) return [];
  const results = await Promise.all(queries);
  return [...new Map(results.flat().map((id) => [String(id), id])).values()];
}

async function isBlockRelationship(viewerId, authorId) {
  if (!viewerId || !authorId) return false;
  return Boolean(await Block.exists({ $or: [
    { blocker: authorId, blocked: viewerId },
    { blocker: viewerId, blocked: authorId }
  ] }));
}

function removeHiddenReactions(comments, hiddenUserIds) {
  const hidden = new Set((hiddenUserIds || []).map(String));
  for (const comment of comments) {
    comment.reactions = comment.reactions.filter((reaction) => !hidden.has(String(reaction.user?._id || reaction.user)));
  }
  return comments;
}

module.exports = { getHiddenAuthors, isBlockRelationship, removeHiddenReactions };
