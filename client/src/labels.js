// Plain-language names for the API's status codes: [badge colour, label].
export const STATUS = {
  RESERVED: ['amber', 'Held'],
  DISPATCHED: ['green', 'Sent out'],
  CANCELLED: ['grey', 'Cancelled'],
  REQUESTED: ['amber', 'Requested'],
  IN_TRANSIT: ['blue', 'On the way'],
  RECEIVED: ['green', 'Received'],
  DISCREPANCY: ['red', 'Arrived short'],
}

// Plain-language names for stock history movement types.
export const MOVEMENT = {
  PURCHASE_IN: 'Received from supplier',
  RESERVE: 'Held for an order',
  RELEASE: 'Order cancelled, stock freed',
  SALE_OUT: 'Sold (order sent out)',
  TRANSFER_OUT: 'Sent to another location',
  TRANSFER_IN: 'Arrived from another location',
  DAMAGE_WRITE_OFF: 'Written off as damaged',
  CYCLE_COUNT_ADJUSTMENT: 'Corrected after a count',
}
