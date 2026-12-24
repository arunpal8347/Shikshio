import School from '../models/School.js';
import SubscriptionPayment from '../models/SubscriptionPayment.js';
import { successResponse } from '../utils/apiResponse.js';

export function createDashboardController(env) {
  return {
    /**
     * GET /api/v1/super-admin/dashboard
     */
    async getDashboard(req, res, next) {
      try {
        const now = new Date();
        const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfYear = new Date(now.getFullYear(), 0, 1);

        const [
          totalSchools,
          activeSchools,
          pausedSchools,
          expiredSchools,
          suspendedSchools,
          pendingSchools,
          upcomingExpiries,
          recentSignups,
          revenueTotal,
          revenueThisMonth,
          revenueThisYear,
          recentPayments,
        ] = await Promise.all([
          School.countDocuments({}),
          School.countDocuments({ status: 'active' }),
          School.countDocuments({ status: 'paused' }),
          School.countDocuments({ status: 'expired' }),
          School.countDocuments({ status: 'suspended' }),
          School.countDocuments({ status: 'pending_payment' }),
          School.find({
            status: 'active',
            subscriptionEndsAt: { $lte: thirtyDaysFromNow, $gte: now },
          })
            .select('name slug subscriptionEndsAt adminEmail')
            .sort('subscriptionEndsAt')
            .limit(10),
          School.find({})
            .sort('-createdAt')
            .select('name slug status createdAt adminEmail')
            .limit(10),
          SubscriptionPayment.aggregate([
            { $match: { status: { $in: ['captured', 'manual'] } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ]),
          SubscriptionPayment.aggregate([
            { $match: { status: { $in: ['captured', 'manual'] }, createdAt: { $gte: startOfMonth } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ]),
          SubscriptionPayment.aggregate([
            { $match: { status: { $in: ['captured', 'manual'] }, createdAt: { $gte: startOfYear } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
          ]),
          SubscriptionPayment.find({ status: { $in: ['captured', 'manual'] } })
            .sort('-createdAt')
            .limit(10)
            .populate('schoolId', 'name slug'),
        ]);

        return successResponse(res, {
          schools: {
            total: totalSchools,
            active: activeSchools,
            paused: pausedSchools,
            expired: expiredSchools,
            suspended: suspendedSchools,
            pending: pendingSchools,
          },
          revenue: {
            total: revenueTotal[0]?.total || 0,
            thisMonth: revenueThisMonth[0]?.total || 0,
            thisYear: revenueThisYear[0]?.total || 0,
          },
          upcomingExpiries,
          recentSignups,
          recentPayments,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
