import React, { useEffect, useState } from 'react';
import { Edit, Plus, Search, Upload, UserX } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Department, Doctor } from '@/types/hms';
import { DoctorAvatar, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { formatCurrency } from '@/lib/utils';

export function ManageDoctorsPage() {
  const { hasRole } = useAuth();
  const { success, error } = useToast();
  const isAdmin = hasRole('ADMIN');

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Doctor | null>(null);
  const [form, setForm] = useState({
    fullName: '', nmcRegNo: '', email: '', phone: '', qualification: '', specialization: '', departmentId: '',
    experienceYears: '5', consultationFee: '700', roomNumber: '', bio: '', languages: 'English, Hindi', availabilityStatus: 'AVAILABLE', password: '',
  });

  const load = () => {
    apiRequest<{ data: Doctor[] }>(`/api/doctors?limit=100${isAdmin ? '&includeInactive=true' : ''}`).then((r) => setDoctors(r.data || [])).catch(() => {});
    apiRequest<{ data: Department[] }>('/api/departments').then((r) => setDepartments(r.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm({ fullName: '', nmcRegNo: '', email: '', phone: '', qualification: 'MBBS, MD', specialization: '', departmentId: String(departments[0]?.id || ''), experienceYears: '5', consultationFee: '700', roomNumber: '', bio: '', languages: 'English, Hindi', availabilityStatus: 'AVAILABLE', password: '' });
    setOpen(true);
  };

  const openEdit = (d: Doctor) => {
    setEditing(d);
    setForm({
      fullName: d.fullName, nmcRegNo: d.nmcRegNo || '', email: d.email, phone: d.phone, qualification: d.qualification, specialization: d.specialization,
      departmentId: String(d.departmentId), experienceYears: String(d.experienceYears), consultationFee: String(d.consultationFee),
      roomNumber: d.roomNumber, bio: d.bio, languages: d.languages, availabilityStatus: d.availabilityStatus, password: '',
    });
    setOpen(true);
  };

  const handleSave = async () => {
    try {
      const payload = {
        ...form,
        departmentId: Number(form.departmentId),
        experienceYears: Number(form.experienceYears),
        consultationFee: Number(form.consultationFee),
      };
      if (editing) {
        await apiRequest(`/api/doctors/${editing.id}`, { method: 'PUT', body: payload });
        success('Doctor Updated', `${form.fullName} updated.`);
      } else {
        await apiRequest('/api/doctors', { method: 'POST', body: payload });
        success('Doctor Added', `${form.fullName} added to directory.`);
      }
      setOpen(false);
      load();
    } catch (err: any) {
      error('Save failed', err.message);
    }
  };

  const handlePhotoUpload = (doctorId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      error('Image too large', 'Please select an image under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiRequest(`/api/doctors/${doctorId}/photo`, { method: 'POST', body: { dataUrl: reader.result } });
        success('Photo Updated', 'Doctor profile photograph saved.');
        load();
      } catch (err: any) {
        error('Upload failed', err.message);
      }
    };
    reader.readAsDataURL(file);
  };

  const deactivate = async (id: number) => {
    try {
      await apiRequest(`/api/doctors/${id}`, { method: 'DELETE' });
      success('Doctor Deactivated', 'Profile marked offline and hidden from public booking.');
      load();
    } catch (err: any) {
      error('Action failed', err.message);
    }
  };

  const filtered = doctors.filter((d) =>
    `${d.fullName} ${d.specialization} ${d.departmentName}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Doctor Directory</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{isAdmin ? 'Add, update, upload photos, and manage doctor profiles.' : 'Browse hospital specialists and availability.'}</p>
        </div>
        {isAdmin && <Button variant="teal" onClick={openAdd}><Plus className="h-4 w-4" /> Add Doctor</Button>}
      </div>

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search doctors..." className="pl-9" />
        </div>
      </Card>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((d) => (
          <Card key={d.id} className="p-5 flex flex-col justify-between">
            <div className="flex items-start gap-4">
              <DoctorAvatar name={d.fullName} avatarUrl={d.avatarUrl} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold truncate">{d.fullName}</h3>
                  <StatusBadge status={d.isActive ? d.availabilityStatus : 'OFFLINE'} />
                </div>
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">{d.departmentName}</p>
                <p className="text-xs text-muted-foreground">{d.qualification}</p>
                <p className="text-xs mt-1.5 font-semibold">{d.experienceYears} yrs · {formatCurrency(d.consultationFee)}</p>
                <Badge variant="outline" className="mt-2 text-[10px]">{d.doctorCode}{d.nmcRegNo ? ` · ${d.nmcRegNo}` : ''}</Badge>
              </div>
            </div>
            {isAdmin && (
              <div className="mt-4 pt-3 border-t flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary cursor-pointer hover:underline">
                  <Upload className="h-3.5 w-3.5" /> Photo
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => handlePhotoUpload(d.id, e)} />
                </label>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => openEdit(d)}><Edit className="h-3.5 w-3.5" /> Edit</Button>
                  {d.isActive && (
                    <Button size="sm" variant="ghost" className="text-red-600" onClick={() => deactivate(d.id)}><UserX className="h-4 w-4" /></Button>
                  )}
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${editing.fullName}` : 'Add New Doctor'}>
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Email *</Label><Input disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Qualification *</Label><Input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Specialization *</Label><Input value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>Department *</Label>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                {departments.map((dep) => <option key={dep.id} value={dep.id}>{dep.name}</option>)}
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Experience (Years)</Label><Input type="number" value={form.experienceYears} onChange={(e) => setForm({ ...form, experienceYears: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Consultation Fee (₹)</Label><Input type="number" value={form.consultationFee} onChange={(e) => setForm({ ...form, consultationFee: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>NMC / Council Reg. No.</Label><Input value={form.nmcRegNo} onChange={(e) => setForm({ ...form, nmcRegNo: e.target.value })} placeholder="KMC-48219 / DMC-50321" /></div>
            <div className="space-y-1.5"><Label>Room Number</Label><Input value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={form.availabilityStatus} onChange={(e) => setForm({ ...form, availabilityStatus: e.target.value })}>
                <option value="AVAILABLE">Available</option><option value="BUSY">Busy</option><option value="ON_LEAVE">On Leave</option><option value="OFFLINE">Offline</option>
              </Select>
            </div>
          </div>
          {!editing && (
            <div className="space-y-1.5"><Label>Login Password (optional, creates Doctor portal login)</Label><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 6 characters" /></div>
          )}
          <div className="space-y-1.5"><Label>Bio</Label><Textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleSave}>{editing ? 'Save Changes' : 'Add Doctor'}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
