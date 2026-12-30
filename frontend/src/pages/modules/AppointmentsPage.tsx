import { useEffect, useState } from 'react';
import { CalendarDays, List, Plus, RefreshCw, Search, XCircle, CheckCircle2, LogIn } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Appointment, Doctor, Patient } from '@/types/hms';
import { AppointmentCalendar, EmptyState, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';

export function AppointmentsPage() {
  const { user, hasRole } = useAuth();
  const { success, error } = useToast();
  const canBook = hasRole('ADMIN', 'RECEPTIONIST', 'PATIENT');
  const isStaff = hasRole('ADMIN', 'RECEPTIONIST', 'DOCTOR');

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [bookOpen, setBookOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);

  const [form, setForm] = useState({
    patientId: '',
    doctorId: '',
    appointmentDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    timeSlot: '',
    reason: 'General Consultation',
  });
  const [slots, setSlots] = useState<Array<{ timeSlot: string; available: boolean }>>([]);
  const [blockedMsg, setBlockedMsg] = useState('');

  const load = () => {
    const qs = new URLSearchParams({ limit: '100' });
    if (search.trim()) qs.set('search', search.trim());
    if (statusFilter) qs.set('status', statusFilter);
    apiRequest<{ data: Appointment[] }>(`/api/appointments?${qs.toString()}`).then((r) => setAppointments(r.data || [])).catch(() => {});
  };

  useEffect(() => { load(); }, [statusFilter]);
  useEffect(() => {
    apiRequest<{ data: Doctor[] }>('/api/doctors?limit=50', { skipAuth: true }).then((r) => setDoctors(r.data || [])).catch(() => {});
    if (hasRole('ADMIN', 'RECEPTIONIST')) {
      apiRequest<{ data: Patient[] }>('/api/patients?limit=100').then((r) => setPatients(r.data || [])).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const docId = rescheduleTarget ? rescheduleTarget.doctorId : Number(form.doctorId);
    if (!docId || !form.appointmentDate) { setSlots([]); return; }
    apiRequest<{ data: { slots?: Array<{ timeSlot: string; available: boolean }>; isBlocked?: boolean; blockedReason?: string } }>(
      `/api/doctors/${docId}/availability?date=${form.appointmentDate}`,
      { skipAuth: true }
    )
      .then((r) => {
        setBlockedMsg(r.data.isBlocked ? r.data.blockedReason || 'Doctor unavailable' : '');
        setSlots(r.data.slots || []);
      })
      .catch(() => setSlots([]));
  }, [form.doctorId, form.appointmentDate, rescheduleTarget]);

  const handleBook = async () => {
    if (!form.doctorId || !form.timeSlot) {
      error('Missing details', 'Please choose a doctor and available time slot.');
      return;
    }
    try {
      await apiRequest('/api/appointments', {
        method: 'POST',
        body: {
          doctorId: Number(form.doctorId),
          patientId: hasRole('PATIENT') && !hasRole('ADMIN', 'RECEPTIONIST') ? user?.patientId : Number(form.patientId),
          appointmentDate: form.appointmentDate,
          timeSlot: form.timeSlot,
          reason: form.reason,
        },
      });
      success('Appointment Booked', 'Slot reserved and confirmation notification dispatched.');
      setBookOpen(false);
      setForm({ ...form, timeSlot: '' });
      load();
    } catch (err: any) {
      error('Booking failed', err.message);
    }
  };

  const updateStatus = async (id: number, status: string) => {
    try {
      await apiRequest(`/api/appointments/${id}`, { method: 'PUT', body: { status } });
      success('Status Updated', `Appointment marked as ${status.replace(/_/g, ' ')}.`);
      load();
    } catch (err: any) {
      error('Update failed', err.message);
    }
  };

  const handleReschedule = async () => {
    if (!rescheduleTarget || !form.timeSlot) return;
    try {
      await apiRequest(`/api/appointments/${rescheduleTarget.id}`, {
        method: 'PUT',
        body: { appointmentDate: form.appointmentDate, timeSlot: form.timeSlot, status: 'CONFIRMED' },
      });
      success('Rescheduled', 'Appointment moved to the new slot.');
      setRescheduleTarget(null);
      load();
    } catch (err: any) {
      error('Reschedule failed', err.message);
    }
  };

  const filtered = appointments.filter((a) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      a.appointmentCode.toLowerCase().includes(q) ||
      a.patientName.toLowerCase().includes(q) ||
      a.doctorName.toLowerCase().includes(q) ||
      a.departmentName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Appointments</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Schedule, reschedule, check in, and track consultations with double-booking prevention.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border bg-card p-1">
            <button onClick={() => setView('list')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${view === 'list' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button onClick={() => setView('calendar')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${view === 'calendar' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
              <CalendarDays className="h-3.5 w-3.5" /> Calendar
            </button>
          </div>
          {canBook && (
            <Button variant="teal" onClick={() => { setRescheduleTarget(null); setBookOpen(true); }}>
              <Plus className="h-4 w-4" /> Book Appointment
            </Button>
          )}
        </div>
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by code, patient, doctor, or department..." className="pl-9" />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-48">
          <option value="">All Statuses</option>
          {['PENDING', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </Select>
        <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4" /></Button>
      </Card>

      {view === 'calendar' ? (
        <AppointmentCalendar appointments={filtered} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No appointments found" description="Try changing your filters or book a new appointment." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="p-4">ID</th>
                <th className="p-4">Patient</th>
                <th className="p-4">Doctor</th>
                <th className="p-4">Date & Slot</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-muted/25">
                  <td className="p-4"><Badge variant="outline">{a.appointmentCode}</Badge></td>
                  <td className="p-4">
                    <p className="font-semibold">{a.patientName}</p>
                    <p className="text-xs text-muted-foreground">{a.reason}</p>
                  </td>
                  <td className="p-4">
                    <p className="font-medium">{a.doctorName}</p>
                    <p className="text-xs text-muted-foreground">{a.departmentName}</p>
                  </td>
                  <td className="p-4">
                    <p className="font-medium">{formatDate(a.appointmentDate)}</p>
                    <p className="text-xs text-teal-700 dark:text-teal-400 font-semibold">{a.timeSlot}</p>
                  </td>
                  <td className="p-4"><StatusBadge status={a.status} /></td>
                  <td className="p-4">
                    <div className="flex items-center justify-end gap-1.5 flex-wrap">
                      {isStaff && ['PENDING', 'CONFIRMED'].includes(a.status) && (
                        <Button size="sm" variant="outline" onClick={() => updateStatus(a.id, 'CHECKED_IN')}>
                          <LogIn className="h-3.5 w-3.5" /> Check In
                        </Button>
                      )}
                      {hasRole('ADMIN', 'DOCTOR') && ['CONFIRMED', 'CHECKED_IN'].includes(a.status) && (
                        <Button size="sm" variant="teal" onClick={() => updateStatus(a.id, 'COMPLETED')}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                        </Button>
                      )}
                      {['PENDING', 'CONFIRMED'].includes(a.status) && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => {
                            setRescheduleTarget(a);
                            setForm({ ...form, doctorId: String(a.doctorId), appointmentDate: a.appointmentDate, timeSlot: '' });
                          }}>
                            Reschedule
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-600 hover:text-red-700" onClick={() => updateStatus(a.id, 'CANCELLED')}>
                            <XCircle className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Book Appointment Modal */}
      <Dialog open={bookOpen} onClose={() => setBookOpen(false)} title="Book New Appointment" description="Select doctor, date, and open time slot.">
        <div className="space-y-4">
          {hasRole('ADMIN', 'RECEPTIONIST') && (
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
                <option value="">Select patient...</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
              </Select>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Doctor *</Label>
              <Select value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value, timeSlot: '' })}>
                <option value="">Select doctor...</option>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} — {d.departmentName}</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Appointment Date *</Label>
              <Input type="date" value={form.appointmentDate} onChange={(e) => setForm({ ...form, appointmentDate: e.target.value, timeSlot: '' })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Available Time Slots *</Label>
            {blockedMsg ? (
              <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">{blockedMsg}</p>
            ) : slots.length === 0 ? (
              <p className="text-xs text-muted-foreground p-3 border rounded-xl">Select a doctor and working day to view live available slots.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto">
                {slots.map((s) => (
                  <button
                    key={s.timeSlot}
                    disabled={!s.available}
                    onClick={() => setForm({ ...form, timeSlot: s.timeSlot })}
                    className={`rounded-lg border py-2 text-xs font-semibold ${
                      !s.available ? 'opacity-40 line-through cursor-not-allowed bg-muted'
                      : form.timeSlot === s.timeSlot ? 'bg-teal-600 text-white border-teal-600'
                      : 'hover:border-primary hover:bg-accent'
                    }`}
                  >
                    {s.timeSlot}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Reason for Visit</Label>
            <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={2} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setBookOpen(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleBook}>Confirm Booking</Button>
          </div>
        </div>
      </Dialog>

      {/* Reschedule Modal */}
      <Dialog open={Boolean(rescheduleTarget)} onClose={() => setRescheduleTarget(null)} title={`Reschedule ${rescheduleTarget?.appointmentCode || ''}`}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>New Date</Label>
            <Input type="date" value={form.appointmentDate} onChange={(e) => setForm({ ...form, appointmentDate: e.target.value, timeSlot: '' })} />
          </div>
          <div className="grid grid-cols-4 gap-2 max-h-48 overflow-y-auto">
            {slots.map((s) => (
              <button
                key={s.timeSlot}
                disabled={!s.available}
                onClick={() => setForm({ ...form, timeSlot: s.timeSlot })}
                className={`rounded-lg border py-2 text-xs font-semibold ${
                  !s.available ? 'opacity-40 line-through cursor-not-allowed bg-muted'
                  : form.timeSlot === s.timeSlot ? 'bg-teal-600 text-white border-teal-600'
                  : 'hover:border-primary'
                }`}
              >
                {s.timeSlot}
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button variant="teal" onClick={handleReschedule}>Save New Slot</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
