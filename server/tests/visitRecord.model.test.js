const mongoose = require('mongoose');
const { VisitRecord } = require('../src/modules/records/visitRecord.model');

const id = () => new mongoose.Types.ObjectId();

async function aRecord() {
  return VisitRecord.create({
    patient: id(),
    doctor: id(),
    appointment: id(),
    symptoms: 'Cough',
    diagnosis: 'Cold',
    prescription: 'Rest',
  });
}

// Medical records are append-only: every way of changing or deleting one must fail.
const attempts = {
  updateOne: (r) => VisitRecord.updateOne({ _id: r._id }, { diagnosis: 'X' }),
  updateMany: () => VisitRecord.updateMany({}, { diagnosis: 'X' }),
  findOneAndUpdate: (r) => VisitRecord.findOneAndUpdate({ _id: r._id }, { diagnosis: 'X' }),
  findByIdAndUpdate: (r) => VisitRecord.findByIdAndUpdate(r._id, { diagnosis: 'X' }),
  replaceOne: (r) => VisitRecord.replaceOne({ _id: r._id }, { diagnosis: 'X' }),
  findOneAndReplace: (r) => VisitRecord.findOneAndReplace({ _id: r._id }, { diagnosis: 'X' }),
  deleteOne: (r) => VisitRecord.deleteOne({ _id: r._id }),
  deleteMany: () => VisitRecord.deleteMany({}),
  findOneAndDelete: (r) => VisitRecord.findOneAndDelete({ _id: r._id }),
  'document.deleteOne': (r) => r.deleteOne(),
  'document re-save': (r) => {
    r.diagnosis = 'X';
    return r.save();
  },
  bulkWrite: (r) => VisitRecord.bulkWrite([{ deleteOne: { filter: { _id: r._id } } }]),
};

test.each(Object.keys(attempts))('%s on a visit record is blocked', async (name) => {
  const record = await aRecord();
  await expect(attempts[name](record)).rejects.toThrow(/append-only/);
  expect((await VisitRecord.findById(record._id).lean()).diagnosis).toBe('Cold');
});
