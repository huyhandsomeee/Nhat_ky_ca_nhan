const passport = require('passport');
const User = require('../models/User');

function configurePassport() {
  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id).select('_id username displayName bio avatarPath role isBlocked');
      if (!user || user.isBlocked) return done(null, false);
      done(null, user);
    } catch (error) {
      done(error);
    }
  });

  return true;
}

module.exports = { configurePassport };
