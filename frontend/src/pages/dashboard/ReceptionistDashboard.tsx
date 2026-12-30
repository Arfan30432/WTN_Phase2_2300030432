import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Clock, UserPlus, Users, Stethoscope } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { StatCard, StatusBadge } from '@/components/shared/Common';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Appointment, Doctor } from '@/types/hms';

export function ReceptionistDashboard() {
  const { success, error } = useToast();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patientCount, setPatientCount] = useState(0);

  const load = () => {
    apiRequest<{ data: Appointment[] }>('/api/appointments?limit=50').then((r) => setAppointments(r.data || [])).catch(() => {});
    apiRequest<{ data: Doctor[] }>('/api/doctors?limit=20').then((r) => setDoctors(r.data || [])).catch(() => {});
    apiRequest('/api/patients/stats').then((r) => setPatientCount(r.totalPatients || 0)).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const today = new Date().toISOString().slice(0, 10);
  const todayApts = appointments.filter((a) => a.appointmentDate === today);
  const checkedIn = appointments.filter((a) => a.status === 'CHECKED_IN').length;
  const pending = appointments.filter((a) => a.status === 'PENDING').length;

  const checkIn = async (aptId: number) => {
    try {
      await apiRequest(`/api/appointments/${aptId}`, { method: 'PUT', body: { status: 'CHECKED_IN' } });
      success('Patient Checked In', 'Appointment status updated to CHECKED IN.');
      load();
    } catch (err: any) {
      error('Check-in failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Receptionist Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage patient registrations, bookings, and front-desk check-ins.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/patients"><Button variant="outline" size="sm"><UserPlus className="h-4 w-4" /> Register Patient</Button></Link>
          <Link to="/app/appointments"><Button variant="teal" size="sm"><CalendarCheck className="h-4 w-4" /> Book Appointment</Button></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today's Appointments" value={todayApts.length} icon={CalendarCheck} tone="blue" />
        <StatCard title="Registered Patients" value={patientCount} icon={Users} tone="teal" />
        <StatCard title="Pending Confirmations" value={pending} icon={Clock} tone="amber" />
        <StatCard title="Checked In Patients" value={checkedIn} icon={Stethoscope} tone="indigo" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Front-Desk Check-In Queue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {appointments.filter((a) => !['CANCELLED', 'COMPLETED'].includes(a.status)).slice(0, 8).map((a) => (
              <div key={a.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5">
                <div>
                  <p className="font-semibold text-sm">{a.patientName} <span className="text-xs text-muted-foreground">({a.appointmentCode})</span></p>
                  <p className="text-xs text-muted-foreground">{a.doctorName} · {formatDate(a.appointmentDate)} at {a.timeSlot}</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.status} />
                  {a.status !== 'CHECKED_IN' && (
                    <Button size="sm" variant="teal" onClick={() => checkIn(a.id)}>Check In</Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Doctor Availability</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {doctors.slice(0, 8).map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{d.fullName}</p>
                  <p className="text-xs text-muted-foreground truncate">{d.departmentName}</p>
                </div>
                <StatusBadge status={d.availabilityStatus} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
