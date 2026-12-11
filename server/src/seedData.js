const { LOCATIONS, ROLES } = require('./config/constants');
const { Location } = require('./modules/locations/location.model');
const { Sku } = require('./modules/skus/sku.model');
const { InventoryBalance } = require('./modules/inventory/inventoryBalance.model');
const { User } = require('./modules/users/user.model');
const { hashPassword } = require('./modules/auth/auth.service');

const SKUS = [
  { code: 'ATTA-5KG', name: 'Whole Wheat Atta 5kg', category: 'Staples', unit: 'bag', unitPrice: 265 },
  { code: 'RICE-BAS-5KG', name: 'Basmati Rice 5kg', category: 'Staples', unit: 'bag', unitPrice: 540 },
  { code: 'DAL-TOOR-1KG', name: 'Toor Dal 1kg', category: 'Staples', unit: 'pack', unitPrice: 165 },
  { code: 'SUGAR-1KG', name: 'Sugar 1kg', category: 'Staples', unit: 'pack', unitPrice: 48 },
  { code: 'SALT-1KG', name: 'Iodised Salt 1kg', category: 'Staples', unit: 'pack', unitPrice: 28 },
  { code: 'OIL-MUST-1L', name: 'Mustard Oil 1L', category: 'Cooking Oil', unit: 'bottle', unitPrice: 175 },
  { code: 'OIL-SUN-1L', name: 'Sunflower Oil 1L', category: 'Cooking Oil', unit: 'pouch', unitPrice: 155 },
  { code: 'BISC-GLU-250G', name: 'Glucose Biscuits 250g', category: 'Biscuits', unit: 'pack', unitPrice: 30 },
  { code: 'BISC-CRM-100G', name: 'Cream Biscuits 100g', category: 'Biscuits', unit: 'pack', unitPrice: 20 },
  { code: 'TEA-500G', name: 'Assam Tea 500g', category: 'Beverages', unit: 'pack', unitPrice: 260 },
  { code: 'DET-PWD-1KG', name: 'Detergent Powder 1kg', category: 'Household', unit: 'pack', unitPrice: 120 },
  { code: 'DISH-BAR-200G', name: 'Dishwash Bar 200g', category: 'Household', unit: 'bar', unitPrice: 22 },
];

const USERS = [
  { name: 'Asha Verma', email: 'admin@gomtimart.test', role: ROLES.ADMIN },
  {
    name: 'Rohit Srivastava',
    email: 'manager.gomtinagar@gomtimart.test',
    role: ROLES.STORE_MANAGER,
    locationCode: 'STORE_GOMTI_NAGAR',
  },
  {
    name: 'Neha Khan',
    email: 'manager.aliganj@gomtimart.test',
    role: ROLES.STORE_MANAGER,
    locationCode: 'STORE_ALIGANJ',
  },
  { name: 'Order Desk', email: 'orderdesk@gomtimart.test', role: ROLES.ORDER_DESK },
  { name: 'Vikas Gupta', email: 'auditor@gomtimart.test', role: ROLES.AUDITOR },
];

// Starting stock: godown holds bulk, stores hold a little. Some store rows start low on purpose for the demo.
function startingStock(locationCode, index) {
  if (locationCode === 'GODOWN_MAIN') return { availableQty: 400 + index * 25, reorderLevel: 100 };
  return { availableQty: index % 4 === 0 ? 8 : 30 + ((index * 7) % 25), reorderLevel: 12 };
}

// Idempotent: safe to run many times. Never overwrites existing stock levels.
async function seedBasic({ password }) {
  await Location.bulkWrite(
    LOCATIONS.map((l) => ({ updateOne: { filter: { code: l.code }, update: { $setOnInsert: l }, upsert: true } })),
  );
  await Sku.bulkWrite(
    SKUS.map((s) => ({ updateOne: { filter: { code: s.code }, update: { $setOnInsert: s }, upsert: true } })),
  );

  const skus = await Sku.find({ code: { $in: SKUS.map((s) => s.code) } }).lean();
  const balanceOps = [];
  skus.forEach((sku) => {
    const index = SKUS.findIndex((s) => s.code === sku.code);
    LOCATIONS.forEach(({ code }) => {
      balanceOps.push({
        updateOne: {
          filter: { sku: sku._id, location: code },
          update: { $setOnInsert: { sku: sku._id, location: code, reservedQty: 0, ...startingStock(code, index) } },
          upsert: true,
        },
      });
    });
  });
  await InventoryBalance.bulkWrite(balanceOps);

  const passwordHash = await hashPassword(password);
  await User.bulkWrite(
    USERS.map((u) => ({
      updateOne: { filter: { email: u.email }, update: { $setOnInsert: { ...u, passwordHash } }, upsert: true },
    })),
  );
}

module.exports = { seedBasic, SKUS, USERS };
