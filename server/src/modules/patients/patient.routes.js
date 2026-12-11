const express = require('express');
const { validate } = require('../../middleware/validate');
const { ROLES } = require('../../config/constants');
const { idParams } = require('../../utils/schemas');
const { Appointment } = require('../appointments/appointment.model');
const records = require('../records/record.service');
const { Patient } = require('./patient.model');

const router = express.Router();
const FIELDS = 'name phone age gender';

// Reception sees every patient's contact details (to book for them), a doctor only the patients they
// are seeing or have seen (not cancelled or no-show bookings), and a patient only themselves. No medical data is returned here.
router.get('/', async (req, res) => {
  const { role, id, patientId } = req.user;
  let filter = {};
  if (role === ROLES.DOCTOR)
    filter = {
      _id: { $in: await Appointment.distinct('patient', { doctor: id, status: { $in: records.CARE_STATUSES } }) },
    };
  if (role === ROLES.PATIENT) filter = { _id: patientId };
  res.json({ items: await Patient.find(filter).select(FIELDS).sort({ name: 1 }).lean() });
});

router.get('/:id/records', validate({ params: idParams }), async (req, res) => {
  res.json({ items: await records.listForPatient(req.valid.params.id, req.user) });
});

module.exports = router;
