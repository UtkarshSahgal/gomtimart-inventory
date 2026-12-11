const { AppError } = require('../../utils/AppError');

const TRANSFER_STATUSES = ['REQUESTED', 'IN_TRANSIT', 'RECEIVED', 'DISCREPANCY', 'CANCELLED'];

// Inner arrays are frozen too, so the allowed moves cannot be changed by push().
const TRANSITIONS = Object.freeze({
  REQUESTED: Object.freeze(['IN_TRANSIT', 'CANCELLED']),
  IN_TRANSIT: Object.freeze(['RECEIVED', 'DISCREPANCY']),
  RECEIVED: Object.freeze([]),
  DISCREPANCY: Object.freeze([]),
  CANCELLED: Object.freeze([]),
});

function canTransition(from, to) {
  // hasOwn so inherited keys like 'toString' count as unknown statuses
  return Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to);
}

function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new AppError(409, 'INVALID_TRANSITION', `Cannot move a transfer from ${from} to ${to}`);
  }
}

module.exports = { TRANSFER_STATUSES, TRANSITIONS, canTransition, assertTransition };
