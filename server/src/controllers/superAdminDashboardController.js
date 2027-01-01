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
        const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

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
          monthlyRevenueAgg,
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
          SubscriptionPayment.aggregate([
            { $match: { status: { $in: ['captured', 'manual'] }, createdAt: { $gte: sixMonthsAgo } } },
            {
              $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                amount: { $sum: '$amount' },
                count: { $sum: 1 },
              },
            },
          ]),
        ]);

        // Build continuous 6-month revenue series
        const monthMap = new Map(
          monthlyRevenueAgg.map((r) => [`${r._id.year}-${String(r._id.month).padStart(2, '0')}`, r])
        );
        const monthlyRevenue = [];
        for (let i = 5; i >= 0; i -= 1) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const row = monthMap.get(key);
          monthlyRevenue.push({
            label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
            value: row?.amount || 0,
            count: row?.count || 0,
          });
        }

        const schoolStatusBreakdown = [
          { label: 'Active', value: activeSchools, color: '#10b981' },
          { label: 'Paused', value: pausedSchools, color: '#f59e0b' },
          { label: 'Expired', value: expiredSchools, color: '#ef4444' },
          { label: 'Suspended', value: suspendedSchools, color: '#64748b' },
        ];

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
          charts: {
            monthlyRevenue,
            schoolStatusBreakdown,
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
