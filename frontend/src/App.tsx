import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';

import { HomePage } from '@/pages/public/HomePage';
import { AboutPage } from '@/pages/public/AboutPage';
import { DepartmentsPage } from '@/pages/public/DepartmentsPage';
import { DepartmentDetailPage } from '@/pages/public/DepartmentDetailPage';
import { DoctorsPage } from '@/pages/public/DoctorsPage';
import { DoctorDetailPage } from '@/pages/public/DoctorDetailPage';
import { ServicesPage } from '@/pages/public/ServicesPage';
import { ContactPage } from '@/pages/public/ContactPage';
import { LegalPage } from '@/pages/public/LegalPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { RegisterPage } from '@/pages/public/RegisterPage';
import { ForgotPasswordPage } from '@/pages/public/ForgotPasswordPage';

import { AdminDashboard } from '@/pages/dashboard/AdminDashboard';
import { DoctorDashboard } from '@/pages/dashboard/DoctorDashboard';
import { PatientDashboard } from '@/pages/dashboard/PatientDashboard';
import { ReceptionistDashboard } from '@/pages/dashboard/ReceptionistDashboard';
import { BillingDashboard } from '@/pages/dashboard/BillingDashboard';

import { AppointmentsPage } from '@/pages/modules/AppointmentsPage';
import { PatientsPage } from '@/pages/modules/PatientsPage';
import { PatientHistoryPage } from '@/pages/modules/PatientHistoryPage';
import { ManageDoctorsPage } from '@/pages/modules/ManageDoctorsPage';
import { ManageDepartmentsPage } from '@/pages/modules/ManageDepartmentsPage';
import { AvailabilityPage } from '@/pages/modules/AvailabilityPage';
import { MedicalRecordsPage } from '@/pages/modules/MedicalRecordsPage';
import { PrescriptionsPage } from '@/pages/modules/PrescriptionsPage';
import { BillingPage } from '@/pages/modules/BillingPage';
import { NotificationsPage } from '@/pages/modules/NotificationsPage';
import { UsersAuditPage } from '@/pages/modules/UsersAuditPage';
import { ProfilePage } from '@/pages/modules/ProfilePage';

function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PublicNavbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <PublicFooter />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      {/* Public Hospital Website */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/departments" element={<DepartmentsPage />} />
        <Route path="/departments/:slug" element={<DepartmentDetailPage />} />
        <Route path="/doctors" element={<DoctorsPage />} />
        <Route path="/doctors/:id" element={<DoctorDetailPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy" element={<LegalPage type="privacy" />} />
        <Route path="/terms" element={<LegalPage type="terms" />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Role-Based Protected Dashboards & Modules */}
      <Route
        element={
          <ProtectedRoute>
            <DashboardShell />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/doctor" element={<ProtectedRoute roles={['DOCTOR']}><DoctorDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/patient" element={<ProtectedRoute roles={['PATIENT']}><PatientDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/receptionist" element={<ProtectedRoute roles={['RECEPTIONIST']}><ReceptionistDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/billing" element={<ProtectedRoute roles={['BILLING_STAFF']}><BillingDashboard /></ProtectedRoute>} />

        <Route path="/app/appointments" element={<ProtectedRoute roles={['ADMIN', 'DOCTOR', 'PATIENT', 'RECEPTIONIST']}><AppointmentsPage /></ProtectedRoute>} />
        <Route path="/app/patients" element={<ProtectedRoute roles={['ADMIN', 'DOCTOR', 'RECEPTIONIST', 'BILLING_STAFF']}><PatientsPage /></ProtectedRoute>} />
        <Route path="/app/history" element={<ProtectedRoute roles={['ADMIN', 'DOCTOR', 'PATIENT']}><PatientHistoryPage /></ProtectedRoute>} />
        <Route path="/app/doctors" element={<ProtectedRoute roles={['ADMIN', 'RECEPTIONIST', 'PATIENT']}><ManageDoctorsPage /></ProtectedRoute>} />
        <Route path="/app/departments" element={<ProtectedRoute roles={['ADMIN']}><ManageDepartmentsPage /></ProtectedRoute>} />
        <Route path="/app/availability" element={<ProtectedRoute roles={['ADMIN', 'DOCTOR']}><AvailabilityPage /></ProtectedRoute>} />
        <Route path="/app/medical-records" element={<ProtectedRoute roles={['ADMIN', 'DOCTOR', 'PATIENT']}><MedicalRecordsPage /></ProtectedRoute>} />
        <Route path="/app/prescriptions" element={<ProtectedRoute roles={['ADMIN', 'DOCTOR', 'PATIENT']}><PrescriptionsPage /></ProtectedRoute>} />
        <Route path="/app/billing" element={<ProtectedRoute roles={['ADMIN', 'BILLING_STAFF', 'PATIENT']}><BillingPage /></ProtectedRoute>} />
        <Route path="/app/notifications" element={<NotificationsPage />} />
        <Route path="/app/admin-system" element={<ProtectedRoute roles={['ADMIN']}><UsersAuditPage /></ProtectedRoute>} />
        <Route path="/app/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
