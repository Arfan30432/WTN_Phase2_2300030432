import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart, Bar, CartesianGrid, Legend, LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Building2, CalendarCheck, DollarSign, Stethoscope, Users, Clock, CheckCircle2, Activity } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { StatCard, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';
import { formatCurrency, formatDate } from '@/lib/utils';
import type { Patient, Payment, SystemHealth } from '@/types/hms';

export function AdminDashboard() {
  const [patientStats, setPatientStats] = useState<any>({ totalPatients: 0, recentPatients: [], registrationsByMonth: [] });
  const [aptStats, setAptStats] = useState<any>({ total: 0, todayCount: 0, pending: 0, completed: 0, byDepartment: [], byDate: [] });
  const [billStats, setBillStats] = useState<any>({ totalCollected: 0, outstandingBalance: 0, monthlyRevenue: [], recentPayments: [] });
  const [docCount, setDocCount] = useState(0);
  const [deptCount, setDeptCount] = useState(0);
  const [health, setHealth] = useState<SystemHealth | null>(null);

  useEffect(() => {
    apiRequest('/api/patients/stats').then(setPatientStats).catch(() => {});
    apiRequest('/api/appointments/stats').then(setAptStats).catch(() => {});
    apiRequest('/api/billing/stats').then(setBillStats).catch(() => {});
    apiRequest('/api/doctors?limit=100').then((r) => setDocCount(r.meta?.total ?? r.data?.length ?? 0)).catch(() => {});
    apiRequest('/api/departments').then((r) => setDeptCount(r.data?.length ?? 0)).catch(() => {});
    apiRequest<SystemHealth>('/api/gateway/health').then(setHealth).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Hospital Admin Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Live hospital operations, revenue, and microservices overview.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/app/doctors"><Button variant="outline" size="sm">Manage Doctors</Button></Link>
          <Link to="/app/departments"><Button variant="outline" size="sm">Departments</Button></Link>
          <Link to="/app/admin-system"><Button variant="teal" size="sm">Users & Audit</Button></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Patients" value={patientStats.totalPatients} subtitle="Active registrations" icon={Users} tone="blue" />
        <StatCard title="Total Doctors" value={docCount} subtitle={`Across ${deptCount} departments`} icon={Stethoscope} tone="teal" />
        <StatCard title="Today's Appointments" value={aptStats.todayCount} subtitle={`${aptStats.total} total · ${aptStats.pending} pending`} icon={CalendarCheck} tone="indigo" />
        <StatCard title="Total Revenue" value={formatCurrency(billStats.totalCollected)} subtitle={`Outstanding: ${formatCurrency(billStats.outstandingBalance)}`} icon={DollarSign} tone="teal" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Departments" value={deptCount} icon={Building2} tone="blue" />
        <StatCard title="Pending Appointments" value={aptStats.pending} icon={Clock} tone="amber" />
        <StatCard title="Completed Consults" value={aptStats.completed} icon={CheckCircle2} tone="teal" />
        <StatCard title="Microservices Status" value={health ? `${health.services.filter((s) => s.status === 'UP').length}/${health.services.length}` : '—'} subtitle={health?.status || 'Checking...'} icon={Activity} tone="indigo" />
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Revenue Analytics</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={billStats.monthlyRevenue || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v: any) => formatCurrency(Number(v))} />
                <Legend />
                <Line type="monotone" dataKey="revenue" name="Revenue (₹)" stroke="#0d9488" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appointments by Department</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={aptStats.byDepartment || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="department" fontSize={11} interval={0} angle={-20} textAnchor="end" height={55} />
                <YAxis fontSize={12} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" name="Appointments" fill="#0284c7" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Patient Registrations</CardTitle>
            <Link to="/app/patients" className="text-xs font-semibold text-primary hover:underline">View All</Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Gender</th>
                  <th className="py-2">Registered</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(patientStats.recentPatients || []).slice(0, 5).map((p: Patient) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-medium">{p.fullName}</td>
                    <td className="py-2.5 pr-3"><Badge variant="outline">{p.patientCode}</Badge></td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{p.gender}</td>
                    <td className="py-2.5 text-xs text-muted-foreground">{formatDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent Transactions</CardTitle>
            <Link to="/app/billing" className="text-xs font-semibold text-primary hover:underline">View Billing</Link>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(billStats.recentPayments || []).slice(0, 5).map((pay: Payment) => (
                  <tr key={pay.id}>
                    <td className="py-2.5 pr-3 font-medium">{pay.patientName}</td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{pay.paymentMethod}</td>
                    <td className="py-2.5 pr-3 font-semibold">{formatCurrency(pay.amount)}</td>
                    <td className="py-2.5"><StatusBadge status={pay.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
