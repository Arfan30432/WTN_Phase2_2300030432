import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, Clock, FileText, Pill, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiRequest } from '@/lib/api';
import { StatCard, StatusBadge } from '@/components/shared/Common';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Appointment, Doctor, MedicalRecord } from '@/types/hms';

export function DoctorDashboard() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [stats, setStats] = useState<any>({ todayCount: 0, completed: 0, pending: 0, total: 0 });

  useEffect(() => {
    apiRequest<{ data: Appointment[] }>('/api/appointments?limit=50').then((r) => setAppointments(r.data || [])).catch(() => {});
    apiRequest<{ data: MedicalRecord[] }>('/api/medical-records').then((r) => setRecords(r.data || [])).catch(() => {});
    apiRequest('/api/appointments/stats').then(setStats).catch(() => {});
    if (user?.doctorId) {
      apiRequest<{ data: Doctor }>(`/api/doctors/${user.doctorId}`).then((r) => setDoctor(r.data)).catch(() => {});
    }
  }, [user]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayApts = appointments.filter((a) => a.appointmentDate === todayStr && a.status !== 'CANCELLED');
  const upcomingApts = appointments.filter((a) => a.appointmentDate > todayStr && a.status !== 'CANCELLED');
  const uniquePatients = new Set(appointments.map((a) => a.patientId)).size;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome, {user?.fullName}
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-sm text-muted-foreground">{doctor?.departmentName || 'Clinical Portal'}</span>
            {doctor && <StatusBadge status={doctor.availabilityStatus} />}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/availability"><Button variant="outline" size="sm"><Clock className="h-4 w-4" /> Manage Availability</Button></Link>
          <Link to="/app/medical-records"><Button variant="outline" size="sm"><FileText className="h-4 w-4" /> Add Medical Record</Button></Link>
          <Link to="/app/prescriptions"><Button variant="teal" size="sm"><Pill className="h-4 w-4" /> Create Prescription</Button></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today's Appointments" value={todayApts.length} subtitle="Scheduled for today" icon={CalendarDays} tone="blue" />
        <StatCard title="Upcoming Visits" value={upcomingApts.length} subtitle="Next scheduled dates" icon={Clock} tone="indigo" />
        <StatCard title="Assigned Patients" value={uniquePatients} subtitle="Unique patients consulted" icon={Users} tone="teal" />
        <StatCard title="Completed Consults" value={stats.completed} subtitle={`${stats.pending} pending`} icon={CheckCircle2} tone="teal" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Today & Upcoming Appointments</CardTitle>
            <Link to="/app/appointments" className="text-xs font-semibold text-primary hover:underline">Manage All</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {[...todayApts, ...upcomingApts].slice(0, 6).map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 rounded-xl border p-3.5">
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{a.patientName}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(a.appointmentDate)} · {a.timeSlot} · {a.reason}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
            {todayApts.length + upcomingApts.length === 0 && (
              <p className="text-sm text-muted-foreground py-6 text-center">No upcoming consultations scheduled.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Patient Records</CardTitle>
            <Link to="/app/medical-records" className="text-xs font-semibold text-primary hover:underline">Open EMR</Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {records.slice(0, 5).map((r) => (
              <div key={r.id} className="rounded-xl border p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm">{r.patientName}</p>
                  <span className="text-xs text-muted-foreground">{formatDate(r.consultationDate)}</span>
                </div>
                <p className="text-xs text-teal-700 dark:text-teal-400 font-medium mt-0.5">{r.diagnosis}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
