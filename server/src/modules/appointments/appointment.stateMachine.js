const { AppError } = require('../../utils/AppError');

const APPOINTMENT_STATUSES = ['BOOKED', 'ARRIVED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'];

// Inner arrays are frozen too, so the allowed moves cannot be changed by push().
const TRANSITIONS = Object.freeze({
  BOOKED: Object.freeze(['ARRIVED', 'CANCELLED', 'NO_SHOW']),
  ARRIVED: Object.freeze(['COMPLETED']),
  COMPLETED: Object.freeze([]),
  NO_SHOW: Object.freeze([]),
  CANCELLED: Object.freeze([]),
});

// Statuses in which an appointment still holds its slot.
const HOLDS_SLOT = Object.freeze(['BOOKED', 'ARRIVED', 'COMPLETED', 'NO_SHOW']);

function canTransition(from, to) {
  // hasOwn so inherited keys like 'toString' count as unknown statuses
  return Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to);
}

function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new AppError(409, 'INVALID_TRANSITION', `An appointment that is ${from} cannot become ${to}`);
  }
}

module.exports = { APPOINTMENT_STATUSES, TRANSITIONS, HOLDS_SLOT, canTransition, assertTransition };
