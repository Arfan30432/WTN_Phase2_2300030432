import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Clock, DoorOpen, Globe, Star } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Doctor } from '@/types/hms';
import { DoctorAvatar, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, Label, Input, Skeleton, Textarea } from '@/components/ui/primitives';
import { DAY_NAMES, formatCurrency } from '@/lib/utils';

export function DoctorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { success, error } = useToast();

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<Array<{ timeSlot: string; available: boolean }>>([]);
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockedReason, setBlockedReason] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [reason, setReason] = useState('Specialist Consultation');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ data: Doctor }>(`/api/doctors/${id}`, { skipAuth: true })
      .then((res) => setDoctor(res.data))
      .catch(() => setDoctor(null))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id || !date) return;
    apiRequest<{ data: { slots?: Array<{ timeSlot: string; available: boolean }>; isBlocked?: boolean; blockedReason?: string } }>(
      `/api/doctors/${id}/availability?date=${date}`,
      { skipAuth: true }
    )
      .then((res) => {
        setIsBlocked(Boolean(res.data.isBlocked));
        setBlockedReason(res.data.blockedReason || '');
        setSlots(res.data.slots || []);
        setSelectedSlot('');
      })
      .catch(() => setSlots([]));
  }, [id, date]);

  const handleBook = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!selectedSlot) {
      error('Select a time slot', 'Please pick an open slot before booking.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ data: { appointmentCode: string } }>('/api/appointments', {
        method: 'POST',
        body: {
          doctorId: Number(id),
          appointmentDate: date,
          timeSlot: selectedSlot,
          reason,
        },
      });
      success('Appointment Confirmed!', `Booking ID: ${res.data.appointmentCode}`);
      navigate('/app/appointments');
    } catch (err: any) {
      error('Booking Failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="container py-12"><Skeleton className="h-80" /></div>;
  if (!doctor) {
    return (
      <div className="container py-20 text-center">
        <h1 className="text-2xl font-bold mb-4">Doctor Not Found</h1>
        <Button onClick={() => navigate('/doctors')}>Back to Directory</Button>
      </div>
    );
  }

  return (
    <div className="container py-12 space-y-8">
      <Link to="/doctors" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to Doctor Directory
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row gap-6">
              <DoctorAvatar name={doctor.fullName} avatarUrl={doctor.avatarUrl} size="lg" />
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{doctor.departmentName}</Badge>
                  <StatusBadge status={doctor.availabilityStatus} />
                </div>
                <h1 className="font-display text-3xl font-extrabold">{doctor.fullName}</h1>
                <p className="text-sm font-semibold text-teal-700 dark:text-teal-400">{doctor.specialization}</p>
                <p className="text-sm text-muted-foreground">{doctor.qualification}{doctor.nmcRegNo ? ` · Reg. No: ${doctor.nmcRegNo}` : ''}</p>
                <div className="flex flex-wrap gap-4 pt-2 text-xs font-medium text-muted-foreground">
                  <span className="inline-flex items-center gap-1 text-amber-600 font-bold"><Star className="h-4 w-4 fill-current" /> {doctor.rating.toFixed(1)}</span>
                  <span className="inline-flex items-center gap-1"><Globe className="h-4 w-4" /> {doctor.languages}</span>
                  <span className="inline-flex items-center gap-1"><DoorOpen className="h-4 w-4" /> Room {doctor.roomNumber || 'OPD'}</span>
                </div>
              </div>
            </div>
            <div className="mt-6 pt-6 border-t">
              <h2 className="font-bold text-base mb-2">About Doctor</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">{doctor.bio}</p>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="font-bold text-base mb-4 flex items-center gap-2"><Clock className="h-4 w-4 text-primary" /> Weekly Consultation Hours</h2>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {(doctor.availability || []).map((day) => (
                <div key={day.dayOfWeek} className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm">
                  <span className="font-semibold">{DAY_NAMES[day.dayOfWeek]}</span>
                  {day.isWorking ? (
                    <span className="text-teal-700 dark:text-teal-400 font-medium text-xs">
                      {day.startTime} – {day.endTime}
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-xs">Closed</span>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Appointment Slot Booking Card */}
        <Card className="p-6 h-fit sticky top-24 space-y-5 border-primary/20 shadow-card">
          <div className="flex items-center justify-between border-b pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Consultation Fee</p>
              <p className="font-display text-2xl font-extrabold text-primary">{formatCurrency(doctor.consultationFee)}</p>
            </div>
            <Calendar className="h-6 w-6 text-teal-600" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="book-date">Select Date</Label>
            <Input id="book-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} min={new Date().toISOString().slice(0, 10)} />
          </div>

          <div className="space-y-2">
            <Label>Available Time Slots</Label>
            {isBlocked ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                {blockedReason}
              </div>
            ) : slots.length === 0 ? (
              <div className="rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
                Doctor is not scheduled on this day. Please select another date.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                {slots.map((s) => (
                  <button
                    key={s.timeSlot}
                    disabled={!s.available}
                    onClick={() => setSelectedSlot(s.timeSlot)}
                    className={`rounded-lg border py-2 text-xs font-semibold transition-all ${
                      !s.available
                        ? 'opacity-40 line-through cursor-not-allowed bg-muted'
                        : selectedSlot === s.timeSlot
                        ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                        : 'bg-card hover:border-primary hover:bg-accent'
                    }`}
                  >
                    {s.timeSlot}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="book-reason">Reason for Visit</Label>
            <Textarea id="book-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Brief description of symptoms or checkup..." />
          </div>

          <Button variant="teal" className="w-full" size="lg" disabled={submitting} onClick={handleBook}>
            {user ? (submitting ? 'Booking...' : 'Confirm Appointment') : 'Login to Book Appointment'}
          </Button>
          <p className="text-[11px] text-center text-muted-foreground">
            Atomic slot locking prevents double bookings automatically.
          </p>
        </Card>
      </div>
    </div>
  );
}
