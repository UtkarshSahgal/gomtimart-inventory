const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { env } = require('../../config/env');
const { AppError } = require('../../utils/AppError');
const { User } = require('../users/user.model');

const TOKEN_TTL_SECONDS = 8 * 60 * 60;
// Compared against when the email is unknown, so both failure paths take the same time.
const DUMMY_HASH = bcrypt.hashSync('timing-safe-dummy-password', 10);

function hashPassword(password) {
  return bcrypt.hash(password, process.env.NODE_ENV === 'test' ? 4 : 12);
}

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    specialty: user.specialty ?? null,
    patientId: user.patient?.toString() ?? null,
  };
}

async function login(email, password) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
  const token = jwt.sign({ role: user.role, pid: user.patient?.toString() }, env().JWT_SECRET, {
    subject: user._id.toString(),
    expiresIn: TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  });
  return { token, user: toPublicUser(user) };
}

async function getUser(id) {
  const user = await User.findById(id);
  if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Account no longer exists');
  return toPublicUser(user);
}

module.exports = { login, getUser, hashPassword, TOKEN_TTL_SECONDS };
