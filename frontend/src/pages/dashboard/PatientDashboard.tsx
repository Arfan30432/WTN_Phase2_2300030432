import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CreditCard, FileText, Pill, Stethoscope, Download } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { downloadPrescriptionPdf } from '@/lib/pdf';
import { StatCard, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Appointment, Invoice, Patient, Prescription } from '@/types/hms';

export function PatientDashboard() {
  const { user } = useAuth();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  useEffect(() => {
    if (user?.patientId) {
      apiRequest<{ data: Patient }>(`/api/patients/${user.patientId}`).then((r) => setPatient(r.data)).catch(() => {});
      apiRequest<{ data: Prescription[] }>(`/api/prescriptions/${user.patientId}`).then((r) => setPrescriptions(r.data || [])).catch(() => {});
    }
    apiRequest<{ data: Appointment[] }>('/api/appointments').then((r) => setAppointments(r.data || [])).catch(() => {});
    apiRequest<{ data: Invoice[] }>('/api/invoices').then((r) => setInvoices(r.data || [])).catch(() => {});
  }, [user]);

  const upcoming = appointments.filter((a) => !['CANCELLED', 'COMPLETED'].includes(a.status));
  const outstanding = invoices.reduce((sum, i) => sum + Number(i.balanceDue || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="info">{patient?.patientCode || `Patient #${user?.patientId || '—'}`}</Badge>
            <Badge variant="success">Patient Portal</Badge>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome, {user?.fullName}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage appointments, download prescriptions, and review your care history.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/doctors"><Button variant="teal" size="sm"><Stethoscope className="h-4 w-4" /> Book Appointment</Button></Link>
          <Link to="/app/history"><Button variant="outline" size="sm"><FileText className="h-4 w-4" /> Medical History</Button></Link>
          <Link to="/app/billing"><Button variant="outline" size="sm"><CreditCard className="h-4 w-4" /> View Bills</Button></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Upcoming Visits" value={upcoming.length} subtitle="Active appointments" icon={CalendarDays} tone="blue" />
        <StatCard title="Total Appointments" value={appointments.length} icon={Stethoscope} tone="indigo" />
        <StatCard title="Prescriptions" value={prescriptions.length} subtitle="Available for PDF download" icon={Pill} tone="teal" />
        <StatCard title="Outstanding Bills" value={formatCurrency(outstanding)} subtitle={`${invoices.length} total invoices`} icon={CreditCard} tone={outstanding > 0 ? 'amber' : 'teal'} />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Upcoming & Recent Appointments</CardTitle>
            <Link to="/app/appointments" className="text-xs font-semibold text-primary hover:underline">View All</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {appointments.slice(0, 5).map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 rounded-xl border p-3.5">
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{a.doctorName}</p>
                  <p className="text-xs text-muted-foreground">{a.departmentName} · {formatDate(a.appointmentDate)} at {a.timeSlot}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
            {appointments.length === 0 && (
              <p className="text-sm text-muted-foreground py-6 text-center">No appointments yet. Book your first visit!</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Prescriptions</CardTitle>
            <Link to="/app/prescriptions" className="text-xs font-semibold text-primary hover:underline">View All</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {prescriptions.slice(0, 4).map((rx) => (
              <div key={rx.id} className="flex items-center justify-between gap-3 rounded-xl border p-3.5">
                <div className="min-w-0">
                  <p className="font-semibold text-sm">{rx.prescriptionCode} — {rx.diagnosis}</p>
                  <p className="text-xs text-muted-foreground">{rx.doctorName} · {formatDate(rx.consultationDate)} · {rx.medicines.length} medicine(s)</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => downloadPrescriptionPdf(rx)}>
                  <Download className="h-3.5 w-3.5" /> PDF
                </Button>
              </div>
            ))}
            {prescriptions.length === 0 && (
              <p className="text-sm text-muted-foreground py-6 text-center">No prescriptions issued yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
