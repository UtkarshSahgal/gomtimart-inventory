const authService = require('./auth.service');

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

async function login(req, res) {
  const { email, password } = req.valid.body;
  const { token, user } = await authService.login(email, password);
  res.cookie('token', token, { ...cookieOptions(), maxAge: authService.TOKEN_TTL_SECONDS * 1000 });
  res.json({ user });
}

function logout(req, res) {
  res.clearCookie('token', cookieOptions());
  res.status(204).end();
}

async function me(req, res) {
  res.json({ user: await authService.getUser(req.user.id) });
}

module.exports = { login, logout, me };
