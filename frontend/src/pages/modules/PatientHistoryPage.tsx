import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, CreditCard, FileText, History, Pill, Download } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { downloadPrescriptionPdf, downloadInvoicePdf } from '@/lib/pdf';
import { EmptyState, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, Select } from '@/components/ui/primitives';
import { formatDate } from '@/lib/utils';
import type { Patient } from '@/types/hms';

export function PatientHistoryPage() {
  const { user, hasRole } = useAuth();
  const [searchParams] = useSearchParams();
  const isStaff = hasRole('ADMIN', 'DOCTOR');

  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    searchParams.get('patientId') || (user?.patientId ? String(user.patientId) : '')
  );
  const [history, setHistory] = useState<any>(null);

  useEffect(() => {
    if (isStaff) {
      apiRequest<{ data: Patient[] }>('/api/patients?limit=100').then((r) => {
        const list = r.data || [];
        setPatients(list);
        if (!selectedPatientId && list.length > 0) setSelectedPatientId(String(list[0].id));
      }).catch(() => {});
    }
  }, [isStaff]);

  useEffect(() => {
    if (!selectedPatientId) return;
    apiRequest<{ data: any }>(`/api/patients/${selectedPatientId}/history`)
      .then((r) => setHistory(r.data))
      .catch(() => setHistory(null));
  }, [selectedPatientId]);

  const iconFor = (type: string) => {
    if (type === 'APPOINTMENT') return CalendarDays;
    if (type === 'MEDICAL_RECORD') return FileText;
    if (type === 'PRESCRIPTION') return Pill;
    return CreditCard;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Chronological Patient History</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Unified timeline across Appointments, EMR, Prescriptions, Invoices & Payments.</p>
        </div>
        {isStaff && (
          <Select value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)} className="sm:w-72">
            {patients.map((p) => (
              <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
            ))}
          </Select>
        )}
      </div>

      {history?.patient && (
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">{history.patient.fullName}</h2>
              <Badge variant="info">{history.patient.patientCode}</Badge>
              {history.patient.aadhaarId && <Badge variant="outline">Aadhaar: {history.patient.aadhaarId}</Badge>}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {history.patient.gender} · DOB: {formatDate(history.patient.dateOfBirth)} · Blood: {history.patient.bloodGroup || '—'} · Allergies: {history.patient.allergies || 'None reported'}
            </p>
          </div>
          <div className="flex gap-4 text-center text-xs">
            <div><strong className="block text-lg font-extrabold">{history.appointments.length}</strong>Visits</div>
            <div><strong className="block text-lg font-extrabold">{history.medicalRecords.length}</strong>Records</div>
            <div><strong className="block text-lg font-extrabold">{history.prescriptions.length}</strong>Rx</div>
            <div><strong className="block text-lg font-extrabold">{history.invoices.length}</strong>Bills</div>
          </div>
        </Card>
      )}

      {!history || history.timeline.length === 0 ? (
        <EmptyState icon={History} title="No history entries yet" description="Appointments, records, prescriptions, and billing events will appear chronologically here." />
      ) : (
        <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
          {history.timeline.map((ev: any) => {
            const Icon = iconFor(ev.type);
            return (
              <div key={ev.id} className="relative">
                <div className="absolute -left-6 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shadow">
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">{ev.type.replace(/_/g, ' ')}</Badge>
                      <span className="text-xs text-muted-foreground">{formatDate(ev.date)}</span>
                    </div>
                    <h3 className="font-bold text-sm mt-1">{ev.title}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">{ev.subtitle}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={ev.status} />
                    {ev.type === 'PRESCRIPTION' && (
                      <Button size="sm" variant="outline" onClick={() => downloadPrescriptionPdf(ev.meta)}>
                        <Download className="h-3.5 w-3.5" /> PDF
                      </Button>
                    )}
                    {ev.type === 'INVOICE' && (
                      <Button size="sm" variant="outline" onClick={() => downloadInvoicePdf(ev.meta)}>
                        <Download className="h-3.5 w-3.5" /> PDF
                      </Button>
                    )}
                  </div>
                </Card>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
