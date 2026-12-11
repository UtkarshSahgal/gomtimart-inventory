const { InventoryBalance } = require('../inventory/inventoryBalance.model');

const WINDOW_DAYS = 30;
const COVER_TARGET_DAYS = 14; // reorder enough for two weeks of sales on top of the safety level
const ALERT_DAYS = 7;

/**
 * One aggregation over InventoryBalance: joins the last 30 days of SALE_OUT rows for each
 * (sku, location), then derives burn rate, days of cover and a suggested reorder quantity.
 */
async function lowStock({ location } = {}) {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const match = location ? { location } : {};

  return InventoryBalance.aggregate([
    { $match: match },
    {
      $lookup: {
        from: 'stockmovements',
        let: { sku: '$sku', location: '$location' },
        pipeline: [
          {
            $match: {
              type: 'SALE_OUT',
              createdAt: { $gte: since },
              $expr: { $and: [{ $eq: ['$sku', '$$sku'] }, { $eq: ['$location', '$$location'] }] },
            },
          },
          { $group: { _id: null, sold: { $sum: { $abs: '$qty' } } } },
        ],
        as: 'sales',
      },
    },
    { $addFields: { soldLast30Days: { $ifNull: [{ $first: '$sales.sold' }, 0] } } },
    { $addFields: { burnRate: { $round: [{ $divide: ['$soldLast30Days', WINDOW_DAYS] }, 2] } } },
    {
      $addFields: {
        daysOfCover: {
          $cond: [{ $gt: ['$burnRate', 0] }, { $round: [{ $divide: ['$availableQty', '$burnRate'] }, 1] }, null],
        },
        suggestedQty: {
          $max: [
            0,
            {
              $ceil: {
                $subtract: [
                  { $add: [{ $multiply: ['$burnRate', COVER_TARGET_DAYS] }, '$reorderLevel'] },
                  '$availableQty',
                ],
              },
            },
          ],
        },
      },
    },
    {
      $match: {
        $or: [{ $expr: { $lte: ['$availableQty', '$reorderLevel'] } }, { daysOfCover: { $ne: null, $lt: ALERT_DAYS } }],
      },
    },
    { $lookup: { from: 'skus', localField: 'sku', foreignField: '_id', as: 'sku' } },
    { $unwind: '$sku' },
    {
      $project: {
        _id: 1,
        location: 1,
        availableQty: 1,
        reservedQty: 1,
        reorderLevel: 1,
        soldLast30Days: 1,
        burnRate: 1,
        daysOfCover: 1,
        suggestedQty: 1,
        sku: { _id: '$sku._id', code: '$sku.code', name: '$sku.name', category: '$sku.category', unit: '$sku.unit' },
      },
    },
    // Most urgent first. Rows with no sales have no days-of-cover figure; MongoDB would sort null first, so put them last.
    { $addFields: { _urgency: { $ifNull: ['$daysOfCover', Number.MAX_SAFE_INTEGER] } } },
    { $sort: { _urgency: 1, availableQty: 1 } },
    { $project: { _urgency: 0 } },
  ]);
}

module.exports = { lowStock };
