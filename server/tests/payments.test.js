const {
  seedBasic,
  PASSWORD,
  loginAs,
  demoPatientId,
  otherPatientId,
  openSlot,
  newKey,
  book,
  arrivedAppointment,
} = require('./helpers');
const { Payment } = require('../src/modules/payments/payment.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

const pay = (agent, appointmentId, body = { method: 'UPI' }) =>
  agent.post(`/api/appointments/${appointmentId}/payment`).set('Idempotency-Key', newKey()).send(body);

describe('recording a payment', () => {
  test('reception records the doctor’s fee once the patient has arrived', async () => {
    const appt = await arrivedAppointment();
    const res = await pay(await loginAs('RECEPTIONIST'), appt._id);
    expect(res.status).toBe(201);
    expect(res.body.payment).toMatchObject({ amount: 500, method: 'UPI', kind: 'PAYMENT' });
    expect(res.body.payment.receiptNo).toMatch(/^RCT-\d{8}-[0-9A-F]{6}$/);
  });

  test('the amount comes from the doctor, never from the request', async () => {
    const appt = await arrivedAppointment();
    const res = await pay(await loginAs('RECEPTIONIST'), appt._id, { method: 'CASH', amount: 1 });
    expect(res.status).toBe(400);
  });

  test('a visit that has not started cannot be paid for', async () => {
    const appt = await book();
    const res = await pay(await loginAs('RECEPTIONIST'), appt._id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_READY_FOR_PAYMENT');
  });

  test('a visit is paid for only once', async () => {
    const appt = await arrivedAppointment();
    const reception = await loginAs('RECEPTIONIST');
    await pay(reception, appt._id).expect(201);
    const again = await pay(reception, appt._id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_PAID');
  });

  test('two desks recording the same visit at once: exactly one payment is stored', async () => {
    const appt = await arrivedAppointment();
    const reception = await loginAs('RECEPTIONIST');
    const results = await Promise.all(Array.from({ length: 5 }, () => pay(reception, appt._id)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await Payment.countDocuments({ appointment: appt._id })).toBe(1);
  });

  test('only reception can record payments', async () => {
    const appt = await arrivedAppointment();
    expect((await pay(await loginAs('DOCTOR'), appt._id)).status).toBe(403);
    expect((await pay(await loginAs('PATIENT'), appt._id)).status).toBe(403);
  });

  test('an unknown payment method is refused', async () => {
    const appt = await arrivedAppointment();
    expect((await pay(await loginAs('RECEPTIONIST'), appt._id, { method: 'BITCOIN' })).status).toBe(400);
  });
});

describe('refunds', () => {
  test('a refund is a new entry linked to the payment, and only one per payment', async () => {
    const appt = await arrivedAppointment();
    const reception = await loginAs('RECEPTIONIST');
    const { payment } = (await pay(reception, appt._id)).body;
    const refund = await reception
      .post(`/api/payments/${payment._id}/refund`)
      .set('Idempotency-Key', newKey())
      .send({ reason: 'Doctor called away' });
    expect(refund.status).toBe(201);
    expect(refund.body.payment).toMatchObject({ kind: 'REFUND', amount: 500, refundOf: payment._id });
    const twice = await reception
      .post(`/api/payments/${payment._id}/refund`)
      .set('Idempotency-Key', newKey())
      .send({ reason: 'Again' });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('ALREADY_REFUNDED');
  });

  test('a refund needs a reason', async () => {
    const appt = await arrivedAppointment();
    const reception = await loginAs('RECEPTIONIST');
    const { payment } = (await pay(reception, appt._id)).body;
    const res = await reception.post(`/api/payments/${payment._id}/refund`).set('Idempotency-Key', newKey()).send({});
    expect(res.status).toBe(400);
  });
});

describe('payment history', () => {
  async function paidVisit(opts) {
    const appt = await arrivedAppointment(opts);
    await pay(await loginAs('RECEPTIONIST'), appt._id).expect(201);
    return appt;
  }

  test('a patient sees their own payments, and nobody else’s', async () => {
    await paidVisit();
    const patient = await loginAs('PATIENT');
    const mine = await patient.get(`/api/patients/${await demoPatientId()}/payments`);
    expect(mine.status).toBe(200);
    expect(mine.body.items).toHaveLength(1);
    expect((await patient.get(`/api/patients/${await otherPatientId()}/payments`)).status).toBe(403);
  });

  test('a doctor sees only payments for their own visits', async () => {
    await paidVisit(); // with Dr. Mehra
    await paidVisit({ slotId: await openSlot('OTHER_DOCTOR') }); // with Dr. Saxena
    const mehra = await (await loginAs('DOCTOR')).get(`/api/patients/${await demoPatientId()}/payments`);
    expect(mehra.status).toBe(200);
    expect(mehra.body.items).toHaveLength(1);
    expect(mehra.body.items[0].doctor.name).toBe('Dr. Anjali Mehra');
  });

  test('a doctor with no visit for the patient is refused', async () => {
    await paidVisit();
    const res = await (await loginAs('OTHER_DOCTOR')).get(`/api/patients/${await demoPatientId()}/payments`);
    expect(res.status).toBe(403);
  });

  test('reception sees all of a patient’s payments', async () => {
    await paidVisit();
    await paidVisit({ slotId: await openSlot('OTHER_DOCTOR') });
    const res = await (await loginAs('RECEPTIONIST')).get(`/api/patients/${await demoPatientId()}/payments`);
    expect(res.body.items).toHaveLength(2);
  });

  test('the appointment list shows whether a visit is paid', async () => {
    const appt = await paidVisit();
    const { items } = (await (await loginAs('RECEPTIONIST')).get('/api/appointments')).body;
    expect(items.find((a) => a._id === appt._id).payment).toMatchObject({ amount: 500, method: 'UPI' });
  });
});

describe('payments are append-only', () => {
  test('a stored payment cannot be edited or deleted', async () => {
    const appt = await arrivedAppointment();
    await pay(await loginAs('RECEPTIONIST'), appt._id).expect(201);
    const doc = await Payment.findOne();
    await expect(Payment.updateOne({ _id: doc._id }, { amount: 1 })).rejects.toThrow('append-only');
    await expect(Payment.deleteOne({ _id: doc._id })).rejects.toThrow('append-only');
    doc.amount = 1;
    await expect(doc.save()).rejects.toThrow('append-only');
  });
});

describe('refund race (from the Code0 review)', () => {
  test('two desks refunding the same payment at once: exactly one refund is stored', async () => {
    const appt = await arrivedAppointment();
    const reception = await loginAs('RECEPTIONIST');
    const { payment } = (await pay(reception, appt._id)).body;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        reception
          .post(`/api/payments/${payment._id}/refund`)
          .set('Idempotency-Key', newKey())
          .send({ reason: 'Doctor away' }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.error.code === 'ALREADY_REFUNDED')).toBe(true);
    expect(await Payment.countDocuments({ refundOf: payment._id })).toBe(1);
  });
});

describe('receipt number clash (from the Code0 review)', () => {
  test('a clashing receipt number is not reported as "already paid"', async () => {
    const crypto = require('node:crypto');
    const mongoose = require('mongoose');
    const realRandomBytes = crypto.randomBytes;
    const spy = jest
      .spyOn(crypto, 'randomBytes')
      .mockImplementation((n, ...rest) => (n === 3 ? Buffer.from('abcdef', 'hex') : realRandomBytes(n, ...rest)));
    try {
      const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      await Payment.collection.insertOne({
        receiptNo: `RCT-${date}-ABCDEF`,
        kind: 'PAYMENT',
        appointment: new mongoose.Types.ObjectId(),
        amount: 500,
      });
      const appt = await arrivedAppointment();
      const res = await pay(await loginAs('RECEPTIONIST'), appt._id);
      expect(res.body.error?.code).not.toBe('ALREADY_PAID');
      expect(await Payment.countDocuments({ appointment: appt._id })).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });
});
