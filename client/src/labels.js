// Plain-language names for appointment statuses: [badge colour, label].
export const STATUS = {
  BOOKED: ['blue', 'Booked'],
  ARRIVED: ['amber', 'Arrived'],
  COMPLETED: ['green', 'Done'],
  NO_SHOW: ['grey', 'No-show'], // a missed visit is grey, never an alarm
  CANCELLED: ['grey', 'Cancelled'],
}

export const ROLE_LABEL = { RECEPTIONIST: 'Receptionist', DOCTOR: 'Doctor', PATIENT: 'Patient' }
