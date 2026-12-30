import { useEffect, useState } from 'react';
import { Download, Pill, Plus, Printer, Trash2, Search } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { downloadPrescriptionPdf } from '@/lib/pdf';
import type { Patient, Prescription, PrescriptionMedicine } from '@/types/hms';
import { EmptyState } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';

const EMPTY_MED: PrescriptionMedicine = { medicineName: '', dosage: '500 mg', frequency: 'Twice daily after meal', duration: '5 days', notes: '' };

export function PrescriptionsPage() {
  const { hasRole } = useAuth();
  const { success, error } = useToast();
  const canCreate = hasRole('DOCTOR', 'ADMIN');

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    patientId: '', diagnosis: '', instructions: 'Take medications as directed with water.', precautions: 'Consult physician if symptoms persist.',
  });
  const [medicines, setMedicines] = useState<PrescriptionMedicine[]>([{ ...EMPTY_MED }]);

  const load = () => {
    apiRequest<{ data: Prescription[] }>('/api/prescriptions').then((r) => setPrescriptions(r.data || [])).catch(() => {});
  };
  useEffect(() => {
    load();
    if (canCreate) {
      apiRequest<{ data: Patient[] }>('/api/patients?limit=100').then((r) => setPatients(r.data || [])).catch(() => {});
    }
  }, [canCreate]);

  const handleSave = async () => {
    const cleanMeds = medicines.filter((m) => m.medicineName.trim());
    if (!form.diagnosis.trim() || cleanMeds.length === 0) {
      error('Missing details', 'Provide a diagnosis and at least one medicine.');
      return;
    }
    try {
      await apiRequest('/api/prescriptions', {
        method: 'POST',
        body: { ...form, patientId: Number(form.patientId), medicines: cleanMeds },
      });
      success('Prescription Generated', 'Patient can now view and download the PDF prescription.');
      setOpen(false);
      load();
    } catch (err: any) {
      error('Generation failed', err.message);
    }
  };

  const filtered = prescriptions.filter((rx) =>
    `${rx.prescriptionCode} ${rx.patientName} ${rx.diagnosis} ${rx.doctorName}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Digital Prescriptions</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Issue structured prescriptions, view audit history, print, or download as PDF.</p>
        </div>
        {canCreate && (
          <Button variant="teal" onClick={() => {
            setForm({ patientId: String(patients[0]?.id || ''), diagnosis: '', instructions: 'Take medications as directed with water.', precautions: 'Consult physician if symptoms persist.' });
            setMedicines([{ ...EMPTY_MED }]);
            setOpen(true);
          }}>
            <Plus className="h-4 w-4" /> Create Prescription
          </Button>
        )}
      </div>

      <Card className="p-4 no-print">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search prescriptions..." className="pl-9" />
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={Pill} title="No prescriptions available" description="Issued digital prescriptions will appear here for download and printing." />
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
          {filtered.map((rx) => (
            <Card key={rx.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="success">{rx.prescriptionCode}</Badge>
                    <span className="text-xs text-muted-foreground">{formatDate(rx.consultationDate)}</span>
                  </div>
                  <h3 className="font-bold text-base mt-1.5">{rx.diagnosis}</h3>
                  <p className="text-xs text-muted-foreground">
                    Patient: <strong>{rx.patientName}</strong>{rx.patientAadhaarId ? ` (Aadhaar: ${rx.patientAadhaarId})` : ''} · By {rx.doctorName}{rx.doctorNmcRegNo ? ` (${rx.doctorNmcRegNo})` : ''}
                  </p>
                </div>
                <div className="flex gap-1.5 no-print">
                  <Button size="sm" variant="outline" onClick={() => downloadPrescriptionPdf(rx)}>
                    <Download className="h-3.5 w-3.5" /> PDF
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => window.print()} aria-label="Print">
                    <Printer className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left text-muted-foreground">
                    <tr>
                      <th className="p-2.5">Medicine</th>
                      <th className="p-2.5">Dosage</th>
                      <th className="p-2.5">Frequency</th>
                      <th className="p-2.5">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rx.medicines.map((m, idx) => (
                      <tr key={idx}>
                        <td className="p-2.5 font-semibold">{m.medicineName}</td>
                        <td className="p-2.5">{m.dosage}</td>
                        <td className="p-2.5">{m.frequency}</td>
                        <td className="p-2.5">{m.duration}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(rx.instructions || rx.precautions) && (
                <div className="text-xs space-y-1 text-muted-foreground">
                  {rx.instructions && <p><strong className="text-foreground">Instructions:</strong> {rx.instructions}</p>}
                  {rx.precautions && <p><strong className="text-foreground">Precautions:</strong> {rx.precautions}</p>}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title="Generate Digital Prescription" maxWidth="max-w-3xl">
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Diagnosis *</Label>
              <Input value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} placeholder="Primary diagnosis" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Medicines *</Label>
              <Button size="sm" variant="outline" onClick={() => setMedicines([...medicines, { ...EMPTY_MED }])}>
                <Plus className="h-3.5 w-3.5" /> Add Medicine
              </Button>
            </div>
            {medicines.map((m, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center rounded-xl border p-2.5">
                <Input className="col-span-2 sm:col-span-4 h-9" placeholder="Medicine name" value={m.medicineName} onChange={(e) => setMedicines(medicines.map((x, i) => (i === idx ? { ...x, medicineName: e.target.value } : x)))} />
                <Input className="sm:col-span-2 h-9" placeholder="Dosage" value={m.dosage} onChange={(e) => setMedicines(medicines.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))} />
                <Input className="sm:col-span-3 h-9" placeholder="Frequency" value={m.frequency} onChange={(e) => setMedicines(medicines.map((x, i) => (i === idx ? { ...x, frequency: e.target.value } : x)))} />
                <Input className="sm:col-span-2 h-9" placeholder="Duration" value={m.duration} onChange={(e) => setMedicines(medicines.map((x, i) => (i === idx ? { ...x, duration: e.target.value } : x)))} />
                <Button size="icon" variant="ghost" className="text-red-600 sm:col-span-1" onClick={() => setMedicines(medicines.filter((_, i) => i !== idx))} disabled={medicines.length === 1}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Instructions</Label><Textarea rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Precautions</Label><Textarea rows={2} value={form.precautions} onChange={(e) => setForm({ ...form, precautions: e.target.value })} /></div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleSave}>Generate Prescription</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
