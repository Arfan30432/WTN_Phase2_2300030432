import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, PieChart, Pie, Cell } from 'recharts';
import { AlertCircle, CheckCircle2, CreditCard, DollarSign, FileText } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { StatCard, StatusBadge } from '@/components/shared/Common';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Payment } from '@/types/hms';

const COLORS = ['#0284c7', '#0d9488', '#6366f1', '#f59e0b'];

export function BillingDashboard() {
  const [stats, setStats] = useState<any>({
    totalInvoices: 0,
    totalCollected: 0,
    outstandingBalance: 0,
    todayCollections: 0,
    pendingCount: 0,
    paidCount: 0,
    monthlyRevenue: [],
    byMethod: [],
    recentPayments: [],
  });

  useEffect(() => {
    apiRequest('/api/billing/stats').then(setStats).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Billing Staff Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track hospital collections, pending invoices, and test-mode transactions.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/app/billing"><Button variant="teal" size="sm"><FileText className="h-4 w-4" /> Generate Invoice / Record Payment</Button></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Today's Collections" value={formatCurrency(stats.todayCollections)} icon={DollarSign} tone="teal" />
        <StatCard title="Total Invoices" value={stats.totalInvoices} subtitle={`${stats.paidCount} paid`} icon={FileText} tone="blue" />
        <StatCard title="Outstanding Balances" value={formatCurrency(stats.outstandingBalance)} subtitle={`${stats.pendingCount} pending/partial`} icon={AlertCircle} tone="amber" />
        <StatCard title="Total Collected" value={formatCurrency(stats.totalCollected)} icon={CheckCircle2} tone="teal" />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Monthly Revenue Report</CardTitle></CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.monthlyRevenue || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v: any) => formatCurrency(Number(v))} />
                <Bar dataKey="revenue" name="Collected" fill="#0d9488" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Payment Methods</CardTitle></CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats.byMethod || []} dataKey="total" nameKey="method" cx="50%" cy="50%" outerRadius={78} label>
                  {(stats.byMethod || []).map((_: any, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: any) => formatCurrency(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>Recent Payment Transactions</CardTitle>
          <Link to="/app/billing" className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1">
            <CreditCard className="h-3.5 w-3.5" /> Open Billing Console
          </Link>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3">Transaction ID</th>
                <th className="py-2 pr-3">Invoice</th>
                <th className="py-2 pr-3">Patient</th>
                <th className="py-2 pr-3">Method</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(stats.recentPayments || []).map((p: Payment) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 font-mono text-xs">{p.transactionId}</td>
                  <td className="py-2.5 pr-3 text-xs font-semibold">{p.invoiceCode}</td>
                  <td className="py-2.5 pr-3">{p.patientName}</td>
                  <td className="py-2.5 pr-3 text-xs">{p.paymentMethod}</td>
                  <td className="py-2.5 pr-3 font-semibold">{formatCurrency(p.amount)}</td>
                  <td className="py-2.5 pr-3 text-xs text-muted-foreground">{formatDate(p.paidAt)}</td>
                  <td className="py-2.5"><StatusBadge status={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
