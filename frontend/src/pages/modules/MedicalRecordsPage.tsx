import { useEffect, useState } from 'react';
import { Edit, FileText, History, Plus, Search } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { MedicalRecord, Patient } from '@/types/hms';
import { EmptyState } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { formatDate, formatDateTime } from '@/lib/utils';

export function MedicalRecordsPage() {
  const { hasRole } = useAuth();
  const { success, error } = useToast();
  const canEdit = hasRole('DOCTOR', 'ADMIN');

  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MedicalRecord | null>(null);
  const [auditTarget, setAuditTarget] = useState<MedicalRecord | null>(null);
  const [form, setForm] = useState({
    patientId: '', symptoms: '', diagnosis: '', treatment: '', allergies: '', vitalsSummary: '', doctorNotes: '',
  });

  const load = () => {
    apiRequest<{ data: MedicalRecord[] }>('/api/medical-records').then((r) => setRecords(r.data || [])).catch(() => {});
  };
  useEffect(() => {
    load();
    if (canEdit) {
      apiRequest<{ data: Patient[] }>('/api/patients?limit=100').then((r) => setPatients(r.data || [])).catch(() => {});
    }
  }, [canEdit]);

  const handleSave = async () => {
    if (!form.diagnosis.trim()) {
      error('Diagnosis required');
      return;
    }
    try {
      const payload = {
        patientId: Number(form.patientId),
        symptoms: form.symptoms,
        diagnosis: form.diagnosis,
        treatment: form.treatment,
        allergies: form.allergies,
        vitals: { summary: form.vitalsSummary },
        doctorNotes: form.doctorNotes,
      };
      if (editing) {
        await apiRequest(`/api/medical-records/${editing.id}`, { method: 'PUT', body: payload });
        success('Record Updated', 'Modification recorded in EMR audit trail.');
      } else {
        await apiRequest('/api/medical-records', { method: 'POST', body: payload });
        success('Medical Record Created', 'Saved securely to patient EMR.');
      }
      setOpen(false);
      load();
    } catch (err: any) {
      error('Save failed', err.message);
    }
  };

  const filtered = records.filter((r) =>
    `${r.recordCode} ${r.patientName} ${r.diagnosis} ${r.doctorName}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Electronic Medical Records (EMR)</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Protected clinical consultations, diagnoses, allergies, and full modification audit trail.</p>
        </div>
        {canEdit && (
          <Button variant="teal" onClick={() => {
            setEditing(null);
            setForm({ patientId: String(patients[0]?.id || ''), symptoms: '', diagnosis: '', treatment: '', allergies: '', vitalsSummary: '', doctorNotes: '' });
            setOpen(true);
          }}>
            <Plus className="h-4 w-4" /> Add Medical Record
          </Button>
        )}
      </div>

      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by EMR ID, patient, or diagnosis..." className="pl-9" />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={FileText} title="No medical records found" description="Authorized doctors can record consultation diagnoses here." />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((r) => (
            <Card key={r.id} className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="info">{r.recordCode}</Badge>
                    <span className="text-xs text-muted-foreground">{formatDate(r.consultationDate)}</span>
                  </div>
                  <h3 className="font-bold text-base mt-1.5">{r.diagnosis}</h3>
                  <p className="text-xs text-muted-foreground">Patient: <strong>{r.patientName}</strong> · By {r.doctorName}</p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setAuditTarget(r)} title="Audit trail"><History className="h-4 w-4" /></Button>
                  {canEdit && (
                    <Button size="sm" variant="ghost" onClick={() => {
                      setEditing(r);
                      setForm({
                        patientId: String(r.patientId),
                        symptoms: r.symptoms,
                        diagnosis: r.diagnosis,
                        treatment: r.treatment,
                        allergies: r.allergies,
                        vitalsSummary: r.vitals?.summary || '',
                        doctorNotes: r.doctorNotes,
                      });
                      setOpen(true);
                    }}><Edit className="h-4 w-4" /></Button>
                  )}
                </div>
              </div>
              <div className="text-xs space-y-1.5 bg-muted/40 rounded-xl p-3">
                {r.symptoms && <p><strong>Symptoms:</strong> {r.symptoms}</p>}
                {r.treatment && <p><strong>Treatment:</strong> {r.treatment}</p>}
                {r.allergies && <p className="text-red-600 dark:text-red-400"><strong>Allergies:</strong> {r.allergies}</p>}
                {r.vitals?.summary && <p><strong>Vitals:</strong> {r.vitals.summary}</p>}
                {r.doctorNotes && <p className="text-muted-foreground"><strong>Notes:</strong> {r.doctorNotes}</p>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title={editing ? `Update ${editing.recordCode}` : 'Create Medical Record'}>
        <div className="space-y-4">
          {!editing && (
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
              </Select>
            </div>
          )}
          <div className="space-y-1.5"><Label>Diagnosis *</Label><Input value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} placeholder="Clinical diagnosis" /></div>
          <div className="space-y-1.5"><Label>Symptoms</Label><Textarea rows={2} value={form.symptoms} onChange={(e) => setForm({ ...form, symptoms: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Treatment Plan</Label><Textarea rows={2} value={form.treatment} onChange={(e) => setForm({ ...form, treatment: e.target.value })} /></div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Allergies</Label><Input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Vitals Summary</Label><Input value={form.vitalsSummary} onChange={(e) => setForm({ ...form, vitalsSummary: e.target.value })} placeholder="BP 120/80 · HR 72 bpm" /></div>
          </div>
          <div className="space-y-1.5"><Label>Doctor's Notes</Label><Textarea rows={2} value={form.doctorNotes} onChange={(e) => setForm({ ...form, doctorNotes: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleSave}>{editing ? 'Save Update' : 'Create Record'}</Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={Boolean(auditTarget)} onClose={() => setAuditTarget(null)} title={`Audit Trail — ${auditTarget?.recordCode || ''}`}>
        <div className="space-y-2.5">
          {(auditTarget?.auditTrail || []).map((a) => (
            <div key={a.id} className="rounded-xl border p-3 text-xs">
              <div className="flex items-center justify-between">
                <Badge variant="outline">{a.action}</Badge>
                <span className="text-muted-foreground">{formatDateTime(a.createdAt)}</span>
              </div>
              <p className="mt-1 font-medium">By: {a.changedByName}</p>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
