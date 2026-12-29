import { useEffect, useState } from 'react';
import { Activity, ShieldCheck, Users } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { SystemHealth, User } from '@/types/hms';
import { StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export function UsersAuditPage() {
  const { success, error } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [tab, setTab] = useState<'services' | 'users' | 'audit'>('services');

  const load = () => {
    apiRequest<SystemHealth>('/api/gateway/health').then(setHealth).catch(() => {});
    apiRequest<{ data: User[] }>('/api/auth/users?limit=100').then((r) => setUsers(r.data || [])).catch(() => {});
    apiRequest<{ data: any[] }>('/api/auth/audit-logs?limit=50').then((r) => setLogs(r.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const toggleActive = async (u: User) => {
    try {
      await apiRequest(`/api/auth/users/${u.id}`, { method: 'PUT', body: { isActive: !u.isActive } });
      success('Account Updated', `${u.email} ${!u.isActive ? 'activated' : 'deactivated'}.`);
      load();
    } catch (err: any) {
      error('Update failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Users, Audit Logs & Microservices</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Monitor all 7 backend services, manage user accounts, and inspect system audit activity.</p>
      </div>

      <div className="inline-flex rounded-xl border bg-card p-1">
        <button onClick={() => setTab('services')} className={`rounded-lg px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${tab === 'services' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
          <Activity className="h-3.5 w-3.5" /> Microservices Health
        </button>
        <button onClick={() => setTab('users')} className={`rounded-lg px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${tab === 'users' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
          <Users className="h-3.5 w-3.5" /> Users ({users.length})
        </button>
        <button onClick={() => setTab('audit')} className={`rounded-lg px-4 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${tab === 'audit' ? 'bg-primary text-white' : 'text-muted-foreground'}`}>
          <ShieldCheck className="h-3.5 w-3.5" /> Audit Logs ({logs.length})
        </button>
      </div>

      {tab === 'services' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(health?.services || []).map((svc) => (
            <Card key={svc.name} className="p-5 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">{svc.name}</h3>
                <StatusBadge status={svc.status} />
              </div>
              <p className="text-xs text-muted-foreground">{svc.responsibilities}</p>
              <div className="flex items-center justify-between pt-2 border-t text-xs">
                <span className="font-mono text-muted-foreground">Port :{svc.port}</span>
                <span className="font-semibold text-teal-600">{svc.latencyMs !== null ? `${svc.latencyMs} ms` : 'Unreachable'}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'users' && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <th className="p-4">Name</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-4 font-semibold">{u.fullName}</td>
                  <td className="p-4 text-xs">{u.email}</td>
                  <td className="p-4"><Badge variant="info">{u.roles.join(', ')}</Badge></td>
                  <td className="p-4"><StatusBadge status={u.isActive ? 'AVAILABLE' : 'OFFLINE'} /></td>
                  <td className="p-4 text-right">
                    <Button size="sm" variant="outline" onClick={() => toggleActive(u)}>
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'audit' && (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b bg-muted/40 text-left uppercase text-muted-foreground">
                <th className="p-3.5">Time</th>
                <th className="p-3.5">Service</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3.5 text-muted-foreground whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                  <td className="p-3.5 font-mono">{l.serviceName}</td>
                  <td className="p-3.5 font-semibold">{l.action}</td>
                  <td className="p-3.5"><Badge variant="outline">{l.actorRole || 'SYS'}</Badge></td>
                  <td className="p-3.5">{l.entityType} #{l.entityId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
