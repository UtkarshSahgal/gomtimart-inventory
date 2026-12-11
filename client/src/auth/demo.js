// Demo accounts created by `npm run seed`. The password is the public demo password from the README,
// so visitors can try every role with one click. A real deployment would remove this file.
export const DEMO_PASSWORD = 'GomtiMart@Demo1'

export const DEMO_ACCOUNTS = [
  {
    email: 'admin@gomtimart.test',
    label: 'Admin',
    can: 'Can do everything at every location, including the live overselling test on the Orders page.',
  },
  {
    email: 'manager.gomtinagar@gomtimart.test',
    label: 'Store manager · Gomti Nagar',
    can: 'Can receive stock, place orders and request transfers, but only for the Gomti Nagar store.',
  },
  {
    email: 'orderdesk@gomtimart.test',
    label: 'Order desk',
    can: 'Can place, send out and cancel orders at any store. Cannot change stock directly.',
  },
  {
    email: 'auditor@gomtimart.test',
    label: 'Auditor (read-only)',
    can: 'Can look at everything but change nothing. All action buttons are hidden.',
  },
]

export const demoAccount = (email) => DEMO_ACCOUNTS.find((a) => a.email === email)
