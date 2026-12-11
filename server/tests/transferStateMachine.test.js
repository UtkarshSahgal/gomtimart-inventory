const {
  TRANSFER_STATUSES,
  TRANSITIONS,
  canTransition,
  assertTransition,
} = require('../src/modules/transfers/transfer.stateMachine');
const { AppError } = require('../src/utils/AppError');

const ALLOWED = [
  ['REQUESTED', 'IN_TRANSIT'],
  ['REQUESTED', 'CANCELLED'],
  ['IN_TRANSIT', 'RECEIVED'],
  ['IN_TRANSIT', 'DISCREPANCY'],
];
const isAllowed = (from, to) => ALLOWED.some(([f, t]) => f === from && t === to);

// Every ordered pair of known statuses that is not in ALLOWED: same-to-same,
// backwards moves, skips, and every move out of a final state.
const DISALLOWED = TRANSFER_STATUSES.flatMap((from) =>
  TRANSFER_STATUSES.filter((to) => !isAllowed(from, to)).map((to) => [from, to]),
);

describe('transfer state machine', () => {
  test.each(ALLOWED)('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  test('covers all 21 disallowed pairs of known statuses', () => {
    expect(DISALLOWED).toHaveLength(21);
  });

  test.each(DISALLOWED)('rejects %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  test.each([
    ['UNKNOWN', 'IN_TRANSIT'],
    ['REQUESTED', 'UNKNOWN'],
    [undefined, 'IN_TRANSIT'],
    ['REQUESTED', undefined],
    ['requested', 'in_transit'],
    ['toString', 'IN_TRANSIT'],
    ['__proto__', 'IN_TRANSIT'],
  ])('rejects unknown status %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  test('assertTransition throws a 409 INVALID_TRANSITION AppError for a disallowed move', () => {
    let error;
    try {
      assertTransition('RECEIVED', 'IN_TRANSIT');
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(409);
    expect(error.code).toBe('INVALID_TRANSITION');
    expect(error.message).toBe('Cannot move a transfer from RECEIVED to IN_TRANSIT');
  });

  test('assertTransition does not throw for an allowed move', () => {
    expect(() => assertTransition('REQUESTED', 'IN_TRANSIT')).not.toThrow();
  });

  test('TRANSITIONS cannot be modified', () => {
    expect(Object.isFrozen(TRANSITIONS)).toBe(true);
    for (const status of TRANSFER_STATUSES) expect(Object.isFrozen(TRANSITIONS[status])).toBe(true);

    // CommonJS test files are sloppy mode, so writes fail silently rather than throw.
    TRANSITIONS.RECEIVED = ['IN_TRANSIT'];
    delete TRANSITIONS.REQUESTED;
    expect(() => TRANSITIONS.REQUESTED.push('RECEIVED')).toThrow(TypeError);

    expect(TRANSITIONS.RECEIVED).toEqual([]);
    expect(TRANSITIONS.REQUESTED).toEqual(['IN_TRANSIT', 'CANCELLED']);
    expect(canTransition('RECEIVED', 'IN_TRANSIT')).toBe(false);
  });
});
