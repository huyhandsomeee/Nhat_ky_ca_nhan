const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const { getEntryAccess } = require('./entryAccess');

function canInteractWithEntry(entry, userId) {
  return getEntryAccess(entry, userId).canInteract;
}

function normalizeReaction(value) {
  return REACTIONS.includes(value) ? value : null;
}

module.exports = { REACTIONS, canInteractWithEntry, normalizeReaction };
