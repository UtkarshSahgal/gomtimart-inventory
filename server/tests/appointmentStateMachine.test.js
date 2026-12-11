const {
  canTransition,
  assertTransition,
  TRANSITIONS,
} = require('../src/modules/appointments/appointment.stateMachine');

test.each([
  ['BOOKED', 'ARRIVED'],
  ['BOOKED', 'CANCELLED'],
  ['BOOKED', 'NO_SHOW'],
  ['ARRIVED', 'COMPLETED'],
])('%s -> %s is allowed', (from, to) => {
  expect(canTransition(from, to)).toBe(true);
});

test.each([
  ['ARRIVED', 'CANCELLED'],
  ['ARRIVED', 'BOOKED'],
  ['COMPLETED', 'CANCELLED'],
  ['CANCELLED', 'BOOKED'],
  ['NO_SHOW', 'ARRIVED'],
  ['BOOKED', 'COMPLETED'],
  ['toString', 'BOOKED'],
  ['BOOKED', 'UNKNOWN'],
])('%s -> %s is refused', (from, to) => {
  expect(canTransition(from, to)).toBe(false);
  expect(() => assertTransition(from, to)).toThrow(
    expect.objectContaining({ status: 409, code: 'INVALID_TRANSITION' }),
  );
});

test('the transition table cannot be changed at runtime', () => {
  expect(() => TRANSITIONS.BOOKED.push('COMPLETED')).toThrow();
  expect(canTransition('BOOKED', 'COMPLETED')).toBe(false);
});
