import { useEffect, useState } from 'react';
import { CreditCard, Download, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { downloadInvoicePdf } from '@/lib/pdf';
import type { Invoice, InvoiceItem, Patient, Payment } from '@/types/hms';
import { EmptyState, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Select } from '@/components/ui/primitives';
import { exportToCsv, formatCurrency, formatDate } from '@/lib/utils';

export function BillingPage() {
  const { hasRole } = useAuth();
  const { success, error } = useToast();
  const canCreateInvoice = hasRole('ADMIN', 'BILLING_STAFF');

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [tab, setTab] = useState<'invoices' | 'payments'>('invoices');
  const [search, setSearch] = useState('');

  const [invModal, setInvModal] = useState(false);
  const [payTarget, setPayTarget] = useState<Invoice | null>(null);

  const [invForm, setInvForm] = useState({ patientId: '', discount: '0', taxRate: '0', notes: '' });
  const [invItems, setInvItems] = useState<InvoiceItem[]>([
    { category: 'CONSULTATION', description: 'OPD Specialist Consultation Fee', quantity: 1, unitPrice: 800 },
  ]);
  const [payForm, setPayForm] = useState({ amount: '', paymentMethod: 'UPI', referenceLast4: '', simulateFailure: false });

  const load = () => {
    apiRequest<{ data: Invoice[] }>('/api/invoices').then((r) => setInvoices(r.data || [])).catch(() => {});
    apiRequest<{ data: Payment[] }>('/api/payments').then((r) => setPayments(r.data || [])).catch(() => {});
  };
  useEffect(() => {
    load();
    if (canCreateInvoice) {
      apiRequest<{ data: Patient[] }>('/api/patients?limit=100').then((r) => setPatients(r.data || [])).catch(() => {});
    }
  }, [canCreateInvoice]);

  const handleCreateInvoice = async () => {
    try {
      await apiRequest('/api/invoices', {
        method: 'POST',
        body: {
          patientId: Number(invForm.patientId),
          discount: Number(invForm.discount || 0),
          taxRate: Number(invForm.taxRate || 0),
          notes: invForm.notes,
          items: invItems.map((i) => ({ ...i, quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })),
        },
      });
      success('Invoice Generated', 'Totals calculated securely on server.');
      setInvModal(false);
      load();
    } catch (err: any) {
      error('Invoice creation failed', err.message);
    }
  };

  const handleRecordPayment = async () => {
    if (!payTarget) return;
    try {
      const res = await apiRequest<{ data: Payment; message: string }>('/api/payments', {
        method: 'POST',
        body: {
          invoiceId: payTarget.id,
          amount: Number(payForm.amount),
          paymentMethod: payForm.paymentMethod,
          referenceLast4: payForm.referenceLast4,
          simulateFailure: payForm.simulateFailure,
        },
      });
      success('Payment Processed', `${res.data.transactionId} (${res.data.status})`);
      setPayTarget(null);
      load();
    } catch (err: any) {
      error('Payment failed', err.message);
    }
  };

  const filteredInvoices = invoices.filter((i) =>
    `${i.invoiceCode} ${i.patientName} ${i.status}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Billing & Payments</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage invoices, itemized charges, discounts, and simulated test-mode payments.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToCsv('medicare-invoices.csv', invoices.map((i) => ({ Invoice: i.invoiceCode, Patient: i.patientName, Total: i.totalAmount, Paid: i.amountPaid, Balance: i.balanceDue, Status: i.status })))}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {canCreateInvoice && (
            <Button variant="teal" size="sm" onClick={() => {
              setInvForm({ patientId: String(patients[0]?.id || ''), discount: '0', taxRate: '0', notes: '' });
              setInvModal(true);
            }}>
              <Plus className="h-4 w-4" /> Generate Invoice
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border bg-card p-1 w-fit">
          <button onClick={() => setTab('invoices')} className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === 'invoices' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
            Invoices ({invoices.length})
          </button>
          <button onClick={() => setTab('payments')} className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${tab === 'payments' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
            Payment History ({payments.length})
          </button>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice or patient..." className="pl-9" />
        </div>
      </div>

      {tab === 'invoices' ? (
        filteredInvoices.length === 0 ? (
          <EmptyState icon={Receipt} title="No invoices found" description="Generated hospital invoices will appear here." />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <th className="p-4">Invoice</th>
                  <th className="p-4">Patient</th>
                  <th className="p-4">Total</th>
                  <th className="p-4">Paid</th>
                  <th className="p-4">Balance</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-muted/25">
                    <td className="p-4">
                      <Badge variant="outline">{inv.invoiceCode}</Badge>
                      <div className="text-[11px] text-muted-foreground mt-0.5">{formatDate(inv.createdAt)}</div>
                    </td>
                    <td className="p-4 font-semibold">{inv.patientName}</td>
                    <td className="p-4 font-bold">{formatCurrency(inv.totalAmount)}</td>
                    <td className="p-4 text-teal-700 dark:text-teal-400 font-semibold">{formatCurrency(inv.amountPaid)}</td>
                    <td className="p-4 font-semibold text-red-600 dark:text-red-400">{formatCurrency(inv.balanceDue)}</td>
                    <td className="p-4"><StatusBadge status={inv.status} /></td>
                    <td className="p-4">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => downloadInvoicePdf(inv)}>
                          <Download className="h-3.5 w-3.5" /> PDF
                        </Button>
                        {inv.balanceDue > 0 && (
                          <Button size="sm" variant="teal" onClick={() => {
                            setPayTarget(inv);
                            setPayForm({ amount: String(inv.balanceDue), paymentMethod: 'UPI', referenceLast4: '', simulateFailure: false });
                          }}>
                            <CreditCard className="h-3.5 w-3.5" /> Pay
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <th className="p-4">Transaction ID</th>
                <th className="p-4">Invoice</th>
                <th className="p-4">Patient</th>
                <th className="p-4">Method</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Date</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="p-4 font-mono text-xs">{p.transactionId}</td>
                  <td className="p-4 font-semibold text-xs">{p.invoiceCode}</td>
                  <td className="p-4">{p.patientName}</td>
                  <td className="p-4 text-xs">{p.paymentMethod} {p.referenceLast4 ? `(•••• ${p.referenceLast4})` : ''}</td>
                  <td className="p-4 font-bold">{formatCurrency(p.amount)}</td>
                  <td className="p-4 text-xs text-muted-foreground">{formatDate(p.paidAt)}</td>
                  <td className="p-4"><StatusBadge status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Generate Invoice Modal */}
      <Dialog open={invModal} onClose={() => setInvModal(false)} title="Generate Patient Invoice" maxWidth="max-w-3xl">
        <div className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Patient *</Label>
              <Select value={invForm.patientId} onChange={(e) => setInvForm({ ...invForm, patientId: e.target.value })}>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Discount (₹)</Label>
              <Input type="number" min="0" value={invForm.discount} onChange={(e) => setInvForm({ ...invForm, discount: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>GST Rate (CGST+SGST)</Label>
              <Select value={invForm.taxRate} onChange={(e) => setInvForm({ ...invForm, taxRate: e.target.value })}>
                <option value="0">0% (Clinical Exempt)</option>
                <option value="0.05">5% (2.5% + 2.5%)</option>
                <option value="0.12">12% (6% + 6%)</option>
                <option value="0.18">18% (9% + 9%)</option>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Line Items</Label>
              <Button size="sm" variant="outline" onClick={() => setInvItems([...invItems, { category: 'DIAGNOSTIC', description: '', quantity: 1, unitPrice: 400 }])}>
                <Plus className="h-3.5 w-3.5" /> Add Charge
              </Button>
            </div>
            {invItems.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <Select className="col-span-3 h-9" value={item.category} onChange={(e) => setInvItems(invItems.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))}>
                  <option value="CONSULTATION">Consultation</option>
                  <option value="DIAGNOSTIC">Diagnostic</option>
                  <option value="SERVICE">Service</option>
                  <option value="PHARMACY">Pharmacy</option>
                </Select>
                <Input className="col-span-5 h-9" placeholder="Description" value={item.description} onChange={(e) => setInvItems(invItems.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))} />
                <Input className="col-span-1 h-9" type="number" min="1" value={item.quantity} onChange={(e) => setInvItems(invItems.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))} />
                <Input className="col-span-2 h-9" type="number" min="0" value={item.unitPrice} onChange={(e) => setInvItems(invItems.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))} />
                <Button size="icon" variant="ghost" className="col-span-1 text-red-600" onClick={() => setInvItems(invItems.filter((_, i) => i !== idx))} disabled={invItems.length === 1}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setInvModal(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleCreateInvoice}>Generate Invoice</Button>
          </div>
        </div>
      </Dialog>

      {/* Record Simulated Payment Modal */}
      <Dialog open={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={`Record Payment — ${payTarget?.invoiceCode || ''}`} description="Simulated test-mode gateway. Never enter real card numbers or CVV.">
        <div className="space-y-4">
          <div className="rounded-xl bg-muted/50 p-3.5 text-sm flex justify-between">
            <span>Remaining Balance Due</span>
            <strong className="text-red-600">{formatCurrency(payTarget?.balanceDue)}</strong>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Payment Amount (₹)</Label>
              <Input type="number" step="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
              <Select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}>
                <option value="UPI">UPI (BHIM / PhonePe / GPay)</option>
                <option value="CASH">Cash (OPD Counter)</option>
                <option value="DEBIT_CARD">Debit Card / RuPay (Test)</option>
                <option value="CREDIT_CARD">Credit Card (Test)</option>
                <option value="NET_BANKING">Net Banking (Test)</option>
                <option value="AYUSHMAN_PMJAY">Ayushman Bharat PM-JAY</option>
                <option value="INSURANCE_TPA">Health Insurance / TPA</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Optional Reference (Last 4 Digits Only)</Label>
            <Input maxLength={4} value={payForm.referenceLast4} onChange={(e) => setPayForm({ ...payForm, referenceLast4: e.target.value })} placeholder="4242" />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={payForm.simulateFailure} onChange={(e) => setPayForm({ ...payForm, simulateFailure: e.target.checked })} />
            Simulate failed payment (test-mode check)
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button variant="teal" onClick={handleRecordPayment}>Process Payment</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
