import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Edit, History, Plus, Search } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Patient } from '@/types/hms';
import { EmptyState, PaginationBar } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { exportToCsv, formatDate } from '@/lib/utils';

export function PatientsPage() {
  const { hasRole } = useAuth();
  const { success, error } = useToast();
  const [searchParams] = useSearchParams();
  const canEdit = hasRole('ADMIN', 'RECEPTIONIST', 'DOCTOR');
  const canCreate = hasRole('ADMIN', 'RECEPTIONIST');

  const [patients, setPatients] = useState<Patient[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', aadhaarId: '', dateOfBirth: '1992-05-10', gender: 'FEMALE',
    bloodGroup: 'O+', address: '', city: 'Bengaluru', state: 'Karnataka', pinCode: '560038',
    insuranceScheme: 'Self-Pay', allergies: '', emergencyContactName: '', emergencyContactPhone: '',
  });

  const load = (p = page) => {
    const qs = new URLSearchParams({ page: String(p), limit: '15' });
    if (search.trim()) qs.set('search', search.trim());
    apiRequest<{ data: Patient[]; meta: any }>(`/api/patients?${qs.toString()}`)
      .then((res) => {
        setPatients(res.data || []);
        if (res.meta) setMeta(res.meta);
      })
      .catch(() => {});
  };

  useEffect(() => { load(page); }, [page]);

  const openCreate = () => {
    setEditing(null);
    setForm({ fullName: '', email: '', phone: '', aadhaarId: '', dateOfBirth: '1992-05-10', gender: 'FEMALE', bloodGroup: 'O+', address: '', city: 'Bengaluru', state: 'Karnataka', pinCode: '560038', insuranceScheme: 'Self-Pay', allergies: '', emergencyContactName: '', emergencyContactPhone: '' });
    setModalOpen(true);
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm({
      fullName: p.fullName, email: p.email, phone: p.phone, aadhaarId: p.aadhaarId || '', dateOfBirth: p.dateOfBirth, gender: p.gender,
      bloodGroup: p.bloodGroup || 'O+', address: p.address, city: p.city || '', state: p.state || 'Karnataka', pinCode: p.pinCode || '',
      insuranceScheme: p.insuranceScheme || 'Self-Pay', allergies: p.allergies,
      emergencyContactName: p.emergencyContactName, emergencyContactPhone: p.emergencyContactPhone,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      if (editing) {
        await apiRequest(`/api/patients/${editing.id}`, { method: 'PUT', body: form });
        success('Patient Updated', `${form.fullName} profile saved.`);
      } else {
        await apiRequest('/api/patients', { method: 'POST', body: form });
        success('Patient Registered', 'Unique Patient ID generated.');
      }
      setModalOpen(false);
      load(1);
    } catch (err: any) {
      error('Save failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Patient Management</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Search, register, update patient records, and view complete medical histories.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToCsv('medicare-patients.csv', patients.map((p) => ({ Code: p.patientCode, Name: p.fullName, Email: p.email, Phone: p.phone, Gender: p.gender, BloodGroup: p.bloodGroup })))}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canCreate && <Button variant="teal" size="sm" onClick={openCreate}><Plus className="h-4 w-4" /> Register Patient</Button>}
        </div>
      </div>

      <Card className="p-4 flex gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load(1)} placeholder="Search by name, patient ID, email, or phone..." className="pl-9" />
        </div>
        <Button onClick={() => { setPage(1); load(1); }}>Search</Button>
      </Card>

      {patients.length === 0 ? (
        <EmptyState title="No patients found" description="Register a new patient or adjust your search query." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="p-4">Patient ID</th>
                <th className="p-4">Name & Email</th>
                <th className="p-4">Phone</th>
                <th className="p-4">DOB / Gender</th>
                <th className="p-4">Blood</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {patients.map((p) => (
                <tr key={p.id} className="hover:bg-muted/25">
                  <td className="p-4">
                    <Badge variant="info">{p.patientCode}</Badge>
                    {p.aadhaarId && <div className="text-[10px] font-mono text-muted-foreground mt-1">Aadhaar: {p.aadhaarId}</div>}
                  </td>
                  <td className="p-4">
                    <p className="font-semibold">{p.fullName}</p>
                    <p className="text-xs text-muted-foreground">{p.email}</p>
                  </td>
                  <td className="p-4 text-xs">{p.phone}</td>
                  <td className="p-4 text-xs">
                    <div>{formatDate(p.dateOfBirth)}</div>
                    <div className="text-muted-foreground">{p.gender}</div>
                  </td>
                  <td className="p-4"><Badge variant="outline">{p.bloodGroup || '—'}</Badge></td>
                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      {hasRole('ADMIN', 'DOCTOR') && (
                        <Link to={`/app/history?patientId=${p.id}`}>
                          <Button size="sm" variant="outline"><History className="h-3.5 w-3.5" /> History</Button>
                        </Link>
                      )}
                      {canEdit && (
                        <Button size="sm" variant="ghost" onClick={() => openEdit(p)}><Edit className="h-4 w-4" /></Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 pb-4">
            <PaginationBar page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
          </div>
        </Card>
      )}

      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Patient ${editing.patientCode}` : 'Register New Patient'}>
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Email *</Label><Input disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Phone *</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91-98XXXXXXXX" /></div>
            <div className="space-y-1.5"><Label>Aadhaar ID (12 digits)</Label><Input maxLength={14} value={form.aadhaarId} onChange={(e) => setForm({ ...form, aadhaarId: e.target.value })} placeholder="XXXX XXXX XXXX" /></div>
            <div className="space-y-1.5"><Label>Date of Birth</Label><Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
            <div className="space-y-1.5">
              <Label>Gender</Label>
              <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Blood Group</Label><Input value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>City</Label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Bengaluru" /></div>
            <div className="space-y-1.5"><Label>State</Label><Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Karnataka" /></div>
            <div className="space-y-1.5"><Label>PIN Code</Label><Input maxLength={6} value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} placeholder="560038" /></div>
            <div className="space-y-1.5"><Label>Insurance / PM-JAY Scheme</Label><Input value={form.insuranceScheme} onChange={(e) => setForm({ ...form, insuranceScheme: e.target.value })} placeholder="Self-Pay / Ayushman PM-JAY / CGHS" /></div>
          </div>
          <div className="space-y-1.5"><Label>Allergies</Label><Input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="e.g. Penicillin, Peanuts" /></div>
          <div className="space-y-1.5"><Label>Address</Label><Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Emergency Contact Name</Label><Input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Emergency Contact Phone</Label><Input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleSave}>{editing ? 'Save Changes' : 'Register Patient'}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
