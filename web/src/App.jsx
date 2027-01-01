import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useSubdomain } from './context/SubdomainContext.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { env } from './config/env.js';
import { Navbar } from './components/Navbar.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { Footer } from './components/Footer.jsx';

// Super Admin
import { SuperAdminLogin } from './pages/superAdmin/SuperAdminLogin.jsx';
import { SuperAdminDashboard } from './pages/superAdmin/SuperAdminDashboard.jsx';
import { SuperAdminSchools } from './pages/superAdmin/SuperAdminSchools.jsx';
import { SuperAdminPlans } from './pages/superAdmin/SuperAdminPlans.jsx';
import { SuperAdminPayments } from './pages/superAdmin/SuperAdminPayments.jsx';
import { SuperAdminAuditLogs } from './pages/superAdmin/SuperAdminAuditLogs.jsx';
import { SuperAdminSettings } from './pages/superAdmin/SuperAdminSettings.jsx';

// Public Onboarding & Multi-Page Website
import { HomeLandingPage } from './pages/public/HomeLandingPage.jsx';
import { FeaturesPage } from './pages/public/FeaturesPage.jsx';
import { PricingPage } from './pages/public/PricingPage.jsx';
import { SecurityPage } from './pages/public/SecurityPage.jsx';
import { ContactPage } from './pages/public/ContactPage.jsx';
import { RegisterLanding } from './pages/public/RegisterLanding.jsx';
import { CheckoutSuccess } from './pages/public/CheckoutSuccess.jsx';

// School Auth
import { RoleLogin } from './pages/auth/RoleLogin.jsx';
import { ForceChangePassword } from './pages/auth/ForceChangePassword.jsx';
import { SetPassword } from './pages/auth/SetPassword.jsx';

// School Roles
import { AdminDashboard } from './pages/school/admin/AdminDashboard.jsx';
import { StudentsPage } from './pages/school/admin/StudentsPage.jsx';
import { TeachersPage } from './pages/school/admin/TeachersPage.jsx';
import { AcademicsPage } from './pages/school/admin/AcademicsPage.jsx';
import { AttendancePage } from './pages/school/admin/AttendancePage.jsx';
import { FeesPage } from './pages/school/admin/FeesPage.jsx';
import { PaymentSettingsPage } from './pages/school/admin/PaymentSettingsPage.jsx';
import { SubscriptionPage } from './pages/school/admin/SubscriptionPage.jsx';
import { SettingsPage } from './pages/school/admin/SettingsPage.jsx';
import { NoticesPage } from './pages/school/admin/NoticesPage.jsx';
import { TimetablePage } from './pages/school/admin/TimetablePage.jsx';
import { ExamsPage } from './pages/school/admin/ExamsPage.jsx';
import { SalaryPage } from './pages/school/admin/SalaryPage.jsx';
import { LibraryPage } from './pages/school/admin/LibraryPage.jsx';

import { TeacherDashboard } from './pages/school/teacher/TeacherDashboard.jsx';
import { HomeworkPage } from './pages/school/teacher/HomeworkPage.jsx';
import { StudentDashboard } from './pages/school/student/StudentDashboard.jsx';
import { StudentAttendancePage } from './pages/school/student/StudentAttendancePage.jsx';
import { StudentResultsPage } from './pages/school/student/StudentResultsPage.jsx';
import { StudentFeesPage } from './pages/school/student/StudentFeesPage.jsx';
import { StudentProfilePage } from './pages/school/student/StudentProfilePage.jsx';
import { ParentDashboard } from './pages/school/parent/ParentDashboard.jsx';
import { AccountantDashboard } from './pages/school/accountant/AccountantDashboard.jsx';

function InvalidSchoolPage({ slug }) {
  const [nextSlug, setNextSlug] = useState('');
  const handleJump = (e) => {
    e.preventDefault();
    const clean = nextSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    const proto = window.location.protocol;
    const port = window.location.port ? `:${window.location.port}` : '';
    window.location.href = `${proto}//${clean}.${env.ROOT_DOMAIN}${port}/login`;
  };
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-12">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-rose-100 text-rose-700 font-bold text-2xl flex items-center justify-center">
            !
          </div>
          <h1 className="text-xl font-bold text-slate-900">Invalid School Code</h1>
          <p className="text-sm text-slate-600 mt-2">
            No registered school was found for <span className="font-mono font-semibold text-slate-900">{slug}.{env.ROOT_DOMAIN}</span>.
          </p>
          <form onSubmit={handleJump} className="mt-6 space-y-3 text-left">
            <label className="block text-xs font-medium text-slate-700">Enter Valid School Code</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={nextSlug}
                onChange={(e) => setNextSlug(e.target.value)}
                placeholder="e.g. greenwood"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold bg-primary-600 text-white rounded-lg hover:bg-primary-700"
              >
                Go
              </button>
            </div>
          </form>
          <a
            href={`${window.location.protocol}//${env.ROOT_DOMAIN}`}
            className="inline-block mt-6 text-xs font-semibold text-primary-600 hover:underline"
          >
            ← Back to {env.APP_NAME} Home
          </a>
        </div>
      </div>
      <Footer />
    </div>
  );
}

function NeutralNotFoundPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center px-4">
      <div className="text-center">
        <p className="text-3xl font-bold text-slate-200">404</p>
        <p className="text-sm mt-1">Page not found.</p>
      </div>
    </div>
  );
}

export default function App() {
  const { type, slug, schoolNotFound, schoolLoading } = useSubdomain();
  const { user, mustChangePassword, isAuthenticated, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading || schoolLoading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Initializing {env.APP_NAME}...</div>;
  }

  // Public Root Multi-Page Website (No SuperAdmin links or routes exposed)
  if (type === 'ROOT') {
    return (
      <Routes>
        <Route path="/" element={<HomeLandingPage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/pricing" element={<PricingPage />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/register" element={<RegisterLanding />} />
        <Route path="/success" element={<CheckoutSuccess />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // 1. SUPER ADMIN REALM (Non-guessable secret portal route)
  const saBase = `/${env.SUPER_ADMIN_PORTAL_PATH}`;
  if (type === 'SUPER_ADMIN') {
    if (!user || user.role !== 'super_admin') {
      return (
        <Routes>
          <Route path={saBase} element={<SuperAdminLogin />} />
          <Route path={`${saBase}/*`} element={<SuperAdminLogin />} />
          <Route path="*" element={<NeutralNotFoundPage />} />
        </Routes>
      );
    }

    const navItems = [
      { label: 'Overview', path: saBase, icon: '📊' },
      { label: 'Schools', path: `${saBase}/schools`, icon: '🏫' },
      { label: 'Plans & Pricing', path: `${saBase}/plans`, icon: '🏷️' },
      { label: 'Payments', path: `${saBase}/payments`, icon: '💳' },
      { label: 'Email Controls', path: `${saBase}/settings`, icon: '✉️' },
      { label: 'Audit Logs', path: `${saBase}/audit-logs`, icon: '🛡️' },
    ];

    return (
      <div className="flex min-h-screen lg:h-screen bg-slate-50 overflow-x-clip lg:overflow-hidden">
        <Sidebar items={navItems} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="flex-1 flex flex-col justify-between min-w-0 lg:overflow-y-auto">
          <div>
            <Navbar title={`${env.APP_NAME} — SaaS Owner`} onMenuClick={() => setSidebarOpen(true)} />
            <main className="p-4 sm:p-6 lg:p-8">
              <Routes>
                <Route path={saBase} element={<SuperAdminDashboard />} />
                <Route path={`${saBase}/schools`} element={<SuperAdminSchools />} />
                <Route path={`${saBase}/plans`} element={<SuperAdminPlans />} />
                <Route path={`${saBase}/payments`} element={<SuperAdminPayments />} />
                <Route path={`${saBase}/settings`} element={<SuperAdminSettings />} />
                <Route path={`${saBase}/audit-logs`} element={<SuperAdminAuditLogs />} />
                <Route path="*" element={<Navigate to={saBase} replace />} />
              </Routes>
            </main>
          </div>
          <Footer />
        </div>
      </div>
    );
  }

  // 2. PUBLIC REGISTRATION REALM
  if (type === 'REGISTER') {
    return (
      <Routes>
        <Route path="/" element={<RegisterLanding />} />
        <Route path="/success" element={<CheckoutSuccess />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // 3. INVALID SCHOOL SUBDOMAIN
  if (type === 'SCHOOL' && schoolNotFound) {
    return <InvalidSchoolPage slug={slug} />;
  }

  // 3. SCHOOL REALM
  if (mustChangePassword) {
    return (
      <Routes>
        <Route path="/change-password" element={<ForceChangePassword />} />
        <Route path="*" element={<Navigate to="/change-password" replace />} />
      </Routes>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login/:roleKey" element={<RoleLogin />} />
        <Route path="/login" element={<Navigate to="/login/admin" replace />} />
        <Route path="/set-password" element={<SetPassword />} />
        <Route path="/reset-password" element={<SetPassword />} />
        <Route path="/change-password" element={<ForceChangePassword />} />
        <Route path="*" element={<Navigate to="/login/admin" replace />} />
      </Routes>
    );
  }

  let navItems = [];
  let dashboardRoute = <AdminDashboard />;

  if (user?.role === 'school_admin') {
    navItems = [
      { label: 'Dashboard', path: '/', icon: '📊' },
      { label: 'Students', path: '/students', icon: '🎓' },
      { label: 'Faculty', path: '/teachers', icon: '🧑‍🏫' },
      { label: 'Salary & Payroll', path: '/salary', icon: '💼' },
      { label: 'Academics', path: '/academics', icon: '📚' },
      { label: 'Timetable', path: '/timetable', icon: '🕒' },
      { label: 'Attendance', path: '/attendance', icon: '📅' },
      { label: 'Homework', path: '/homework', icon: '📖' },
      { label: 'Examinations', path: '/exams', icon: '📝' },
      { label: 'Library', path: '/library', icon: '🏛️' },
      { label: 'Notice Board', path: '/notices', icon: '📢' },
      { label: 'Fees & Billing', path: '/fees', icon: '💳' },
      { label: 'Razorpay Gateway', path: '/settings/payment', icon: '⚙️' },
      { label: 'ERP Subscription', path: '/subscription', icon: '🧾' },
      { label: 'School Profile', path: '/settings', icon: '🏫' },
    ];
    dashboardRoute = <AdminDashboard />;
  } else if (user?.role === 'teacher') {
    navItems = [
      { label: 'Dashboard', path: '/', icon: '📊' },
      { label: 'Attendance', path: '/attendance', icon: '📅' },
      { label: 'Homework', path: '/homework', icon: '📖' },
      { label: 'Exams & Marks', path: '/exams', icon: '📝' },
      { label: 'Library', path: '/library', icon: '🏛️' },
      { label: 'My Salary Slips', path: '/salary', icon: '💼' },
      { label: 'Notices', path: '/notices', icon: '📢' },
      { label: 'Timetable', path: '/timetable', icon: '🕒' },
    ];
    dashboardRoute = <TeacherDashboard />;
  } else if (user?.role === 'student') {
    navItems = [
      { label: 'Dashboard', path: '/', icon: '📊' },
      { label: 'Attendance', path: '/attendance', icon: '📅' },
      { label: 'Exam Results', path: '/results', icon: '🎓' },
      { label: 'Homework', path: '/homework', icon: '📖' },
      { label: 'Library', path: '/library', icon: '🏛️' },
      { label: 'Fees & Receipts', path: '/fees', icon: '💳' },
      { label: 'Profile & ID Card', path: '/profile', icon: '🪪' },
    ];
    dashboardRoute = <StudentDashboard />;
  } else if (user?.role === 'parent') {
    navItems = [
      { label: 'Dashboard', path: '/', icon: '📊' },
      { label: 'Attendance', path: '/attendance', icon: '📅' },
      { label: 'Exam Results', path: '/results', icon: '🎓' },
      { label: 'Homework', path: '/homework', icon: '📖' },
      { label: 'Library', path: '/library', icon: '🏛️' },
      { label: 'Fees & Receipts', path: '/fees', icon: '💳' },
      { label: 'Child ID Card', path: '/profile', icon: '🪪' },
    ];
    dashboardRoute = <ParentDashboard />;
  } else if (user?.role === 'accountant') {
    navItems = [
      { label: 'Dashboard', path: '/', icon: '📊' },
      { label: 'Fees & Receipts', path: '/fees', icon: '💳' },
      { label: 'Teacher Salary', path: '/salary', icon: '💼' },
    ];
    dashboardRoute = <AccountantDashboard />;
  }

  return (
    <div className="flex min-h-screen lg:h-screen bg-slate-50 overflow-x-clip lg:overflow-hidden">
      <Sidebar items={navItems} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col justify-between min-w-0 lg:overflow-y-auto">
        <div>
          <Navbar
            title={slug ? `${slug.toUpperCase()} — ${env.APP_NAME}` : env.APP_NAME}
            onMenuClick={() => setSidebarOpen(true)}
          />
          <main className="p-4 sm:p-6 lg:p-8">
            <Routes>
              <Route path="/" element={dashboardRoute} />
              <Route path="/students" element={<StudentsPage />} />
              <Route path="/teachers" element={<TeachersPage />} />
              <Route path="/academics" element={<AcademicsPage />} />
              <Route path="/timetable" element={<TimetablePage />} />
              <Route
                path="/attendance"
                element={user?.role === 'student' || user?.role === 'parent' ? <StudentAttendancePage /> : <AttendancePage />}
              />
              <Route path="/homework" element={<HomeworkPage />} />
              <Route path="/exams" element={<ExamsPage />} />
              <Route path="/results" element={<StudentResultsPage />} />
              <Route path="/profile" element={<StudentProfilePage />} />
              <Route path="/salary" element={<SalaryPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/notices" element={<NoticesPage />} />
              <Route
                path="/fees"
                element={user?.role === 'student' || user?.role === 'parent' ? <StudentFeesPage /> : <FeesPage />}
              />
              <Route path="/settings/payment" element={<PaymentSettingsPage />} />
              <Route
                path="/subscription"
                element={user?.role === 'school_admin' ? <SubscriptionPage /> : <Navigate to="/" replace />}
              />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
        <Footer />
      </div>
    </div>
  );
}
