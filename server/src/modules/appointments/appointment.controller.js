const service = require('./appointment.service');
const { idempotent } = require('../../utils/idempotency');
const { AppError } = require('../../utils/AppError');
const { ROLES } = require('../../config/constants');

const doBook = idempotent('appointments.book', 201, async (req, session) => ({
  appointment: await service.book(req.valid.body, req.user, session),
}));

async function book(req, res) {
  const body = req.valid.body;
  // A patient can only ever book for themselves, whatever the request says.
  if (req.user.role === ROLES.PATIENT) body.patientId = req.user.patientId;
  if (!body.patientId) throw new AppError(400, 'VALIDATION_ERROR', 'Choose the patient this booking is for');
  await doBook(req, res);
}

const changeTo = (status) => async (req, res) => {
  res.json({ appointment: await service.transition(req.valid.params.id, status, req.user) });
};

async function list(req, res) {
  res.json({ items: await service.list(req.valid.query, req.user) });
}

module.exports = {
  book,
  list,
  arrive: changeTo('ARRIVED'),
  noShow: changeTo('NO_SHOW'),
  cancel: changeTo('CANCELLED'),
};
