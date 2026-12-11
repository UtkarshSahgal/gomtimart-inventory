// Demo accounts created by `npm run seed`. The password is the public demo password from the README,
// so visitors can try every role with one click. A real deployment would remove this file.
export const DEMO_PASSWORD = 'GomtiMart@Demo1'

export const DEMO_ACCOUNTS = [
  {
    email: 'reception@gomticare.test',
    label: 'Receptionist',
    can: 'Books appointments for any patient, checks people in when they arrive, and marks no-shows. Cannot read medical notes.',
  },
  {
    email: 'dr.mehra@gomticare.test',
    label: 'Doctor · Dr. Anjali Mehra',
    can: 'Sees her own appointments, writes visit notes, and reads the past records of patients she has seen.',
  },
  {
    email: 'patient@gomticare.test',
    label: 'Patient · Priya Sharma',
    can: 'Books and cancels her own appointments and reads her own medical history. Sees nobody else.',
  },
]

export const demoAccount = (email) => DEMO_ACCOUNTS.find((a) => a.email === email)
