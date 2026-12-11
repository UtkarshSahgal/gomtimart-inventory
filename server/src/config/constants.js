const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  STORE_MANAGER: 'STORE_MANAGER',
  ORDER_DESK: 'ORDER_DESK',
  AUDITOR: 'AUDITOR',
});

const LOCATIONS = Object.freeze([
  { code: 'GODOWN_MAIN', name: 'Central Godown', type: 'GODOWN' },
  { code: 'STORE_GOMTI_NAGAR', name: 'Gomti Nagar Store', type: 'STORE' },
  { code: 'STORE_INDIRA_NAGAR', name: 'Indira Nagar Store', type: 'STORE' },
  { code: 'STORE_ALIGANJ', name: 'Aliganj Store', type: 'STORE' },
]);

const LOCATION_CODES = LOCATIONS.map((l) => l.code);

module.exports = { ROLES, LOCATIONS, LOCATION_CODES };
