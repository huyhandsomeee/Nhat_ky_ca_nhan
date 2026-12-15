import 'dotenv/config';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mongoose = require('mongoose');
const User = require('../backend/models/User');

const [, , rawUsername, rawPassword, rawDisplayName] = process.argv;
const username = String(rawUsername || '').trim().toLowerCase();
const password = rawPassword ? String(rawPassword) : '';
const displayName = String(rawDisplayName || '').trim();

if (!username || username.length < 3 || username.length > 30 || /\s/.test(username)) {
  console.error('Cách dùng: node scripts/make-admin.mjs <username> [password] [displayName]');
  console.error('Tên đăng nhập cần từ 3 đến 30 ký tự và không chứa khoảng trắng.');
  process.exit(1);
}

if (password && password.length < 6) {
  console.error('Mật khẩu cần ít nhất 6 ký tự.');
  process.exit(1);
}

if (!process.env.MONGODB_URI) {
  console.error('Thiếu MONGODB_URI trong file .env.');
  process.exit(1);
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: process.env.MONGO_DB_NAME || 'nhat_ky_ca_nhan'
  });

  const existing = await User.findOne({ username });
  if (existing) {
    existing.role = 'admin';
    existing.isBlocked = false;
    existing.blockedAt = null;
    if (password) existing.password = password;
    if (displayName) existing.displayName = displayName.slice(0, 40);
    else if (!String(existing.displayName || '').trim()) existing.displayName = 'Quản trị viên';
    await existing.save();
    console.log(`Đã cấp quyền Admin cho tài khoản @${existing.username} (${existing.displayName}).`);
    return;
  }

  if (!password) {
    console.error(`Không tìm thấy tài khoản @${username}. Truyền thêm mật khẩu (>= 6 ký tự) để tạo tài khoản Admin mới.`);
    process.exitCode = 1;
    return;
  }

  const created = await User.create({
    username,
    password,
    displayName: (displayName || 'Quản trị viên').slice(0, 40),
    role: 'admin'
  });
  console.log(`Đã tạo tài khoản Admin mới @${created.username} (${created.displayName}).`);
}

main()
  .catch((error) => {
    console.error('Không thể thiết lập tài khoản Admin:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
