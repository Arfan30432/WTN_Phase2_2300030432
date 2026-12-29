import { useEffect, useState } from 'react';
import { CalendarOff, Plus, Save, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { BlockedDate, Doctor, DoctorScheduleDay } from '@/types/hms';
import { Button, Card, Input, Label, Select } from '@/components/ui/primitives';
import { DAY_NAMES, formatDate } from '@/lib/utils';

export function AvailabilityPage() {
  const { user, hasRole } = useAuth();
  const { success, error } = useToast();
  const isAdmin = hasRole('ADMIN');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctorId] = useState<string>(user?.doctorId ? String(user.doctorId) : '');
  const [schedule, setSchedule] = useState<DoctorScheduleDay[]>([]);
  const [blocked, setBlocked] = useState<BlockedDate[]>([]);
  const [status, setStatus] = useState('AVAILABLE');
  const [newBlockDate, setNewBlockDate] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('Conference / Holiday');

  useEffect(() => {
    if (isAdmin) {
      apiRequest<{ data: Doctor[] }>('/api/doctors?limit=50').then((r) => {
        const list = r.data || [];
        setDoctors(list);
        if (!doctorId && list.length > 0) setDoctorId(String(list[0].id));
      }).catch(() => {});
    }
  }, [isAdmin]);

  const loadSchedule = () => {
    if (!doctorId) return;
    apiRequest<{ data: { weeklySchedule: DoctorScheduleDay[]; blockedDates: BlockedDate[]; availabilityStatus: string } }>(`/api/doctors/${doctorId}/availability`)
      .then((r) => {
        setSchedule(r.data.weeklySchedule || []);
        setBlocked(r.data.blockedDates || []);
        setStatus(r.data.availabilityStatus || 'AVAILABLE');
      })
      .catch(() => {});
  };

  useEffect(() => { loadSchedule(); }, [doctorId]);

  const updateDay = (dayOfWeek: number, patch: Partial<DoctorScheduleDay>) => {
    setSchedule((prev) => prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d)));
  };

  const saveSchedule = async () => {
    try {
      await apiRequest(`/api/doctors/${doctorId}/availability`, {
        method: 'PUT',
        body: { weeklySchedule: schedule, availabilityStatus: status },
      });
      success('Availability Saved', 'Weekly hours and automatic slot generation updated.');
    } catch (err: any) {
      error('Save failed', err.message);
    }
  };

  const addBlocked = async () => {
    if (!newBlockDate) return;
    try {
      await apiRequest(`/api/doctors/${doctorId}/blocked-dates`, {
        method: 'POST',
        body: { blockedDate: newBlockDate, reason: newBlockReason },
      });
      success('Date Blocked', `${newBlockDate} marked unavailable.`);
      setNewBlockDate('');
      loadSchedule();
    } catch (err: any) {
      error('Block failed', err.message);
    }
  };

  const removeBlocked = async (dateId: number) => {
    try {
      await apiRequest(`/api/doctors/${doctorId}/blocked-dates/${dateId}`, { method: 'DELETE' });
      success('Removed', 'Date is open again.');
      loadSchedule();
    } catch (err: any) {
      error('Remove failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Doctor Availability Scheduling</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Configure weekly consultation hours, break timings, slot intervals, and holidays.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="w-56">
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName}</option>)}
            </Select>
          )}
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
            <option value="AVAILABLE">Available</option>
            <option value="BUSY">Busy</option>
            <option value="ON_LEAVE">On Leave</option>
            <option value="OFFLINE">Offline</option>
          </Select>
          <Button variant="teal" onClick={saveSchedule}><Save className="h-4 w-4" /> Save Schedule</Button>
        </div>
      </div>

      <Card className="p-5 overflow-x-auto">
        <table className="w-full text-sm min-w-[680px]">
          <thead>
            <tr className="border-b text-left text-xs uppercase text-muted-foreground">
              <th className="py-2.5 pr-3">Day</th>
              <th className="py-2.5 pr-3">Working</th>
              <th className="py-2.5 pr-3">Start</th>
              <th className="py-2.5 pr-3">End</th>
              <th className="py-2.5 pr-3">Break Start</th>
              <th className="py-2.5 pr-3">Break End</th>
              <th className="py-2.5">Slot (min)</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {schedule.map((d) => (
              <tr key={d.dayOfWeek}>
                <td className="py-3 pr-3 font-semibold">{DAY_NAMES[d.dayOfWeek]}</td>
                <td className="py-3 pr-3">
                  <input type="checkbox" checked={d.isWorking} onChange={(e) => updateDay(d.dayOfWeek, { isWorking: e.target.checked })} className="h-4 w-4 accent-teal-600" />
                </td>
                <td className="py-3 pr-3"><Input type="time" disabled={!d.isWorking} value={d.startTime} onChange={(e) => updateDay(d.dayOfWeek, { startTime: e.target.value })} className="h-8.5 w-32" /></td>
                <td className="py-3 pr-3"><Input type="time" disabled={!d.isWorking} value={d.endTime} onChange={(e) => updateDay(d.dayOfWeek, { endTime: e.target.value })} className="h-8.5 w-32" /></td>
                <td className="py-3 pr-3"><Input type="time" disabled={!d.isWorking} value={d.breakStart || ''} onChange={(e) => updateDay(d.dayOfWeek, { breakStart: e.target.value })} className="h-8.5 w-32" /></td>
                <td className="py-3 pr-3"><Input type="time" disabled={!d.isWorking} value={d.breakEnd || ''} onChange={(e) => updateDay(d.dayOfWeek, { breakEnd: e.target.value })} className="h-8.5 w-32" /></td>
                <td className="py-3">
                  <Select disabled={!d.isWorking} value={String(d.slotDurationMinutes)} onChange={(e) => updateDay(d.dayOfWeek, { slotDurationMinutes: Number(e.target.value) })} className="h-8.5 w-24">
                    <option value="15">15</option><option value="20">20</option><option value="30">30</option><option value="45">45</option><option value="60">60</option>
                  </Select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarOff className="h-5 w-5 text-amber-600" />
          <h2 className="font-bold text-lg">Blocked Dates & Holidays</h2>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="sm:w-48"><Label>Date</Label><Input type="date" value={newBlockDate} onChange={(e) => setNewBlockDate(e.target.value)} /></div>
          <div className="flex-1"><Label>Reason</Label><Input value={newBlockReason} onChange={(e) => setNewBlockReason(e.target.value)} /></div>
          <div className="flex items-end"><Button variant="outline" onClick={addBlocked}><Plus className="h-4 w-4" /> Block Date</Button></div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {blocked.map((b) => (
            <div key={b.id} className="flex items-center justify-between rounded-xl border p-3 text-sm">
              <div>
                <p className="font-bold">{formatDate(b.blockedDate)}</p>
                <p className="text-xs text-muted-foreground">{b.reason}</p>
              </div>
              <Button size="sm" variant="ghost" className="text-red-600" onClick={() => removeBlocked(b.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
