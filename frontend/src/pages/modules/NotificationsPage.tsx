import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { NotificationItem } from '@/types/hms';
import { EmptyState } from '@/components/shared/Common';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

export function NotificationsPage() {
  const { user } = useAuth();
  const { success } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = () => {
    if (!user) return;
    const path = user.roles.includes('ADMIN') ? '/api/notifications' : `/api/notifications/${user.id}`;
    apiRequest<{ data: NotificationItem[] }>(path).then((r) => setItems(r.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, [user]);

  const markRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PUT' });
    load();
  };

  const markAll = async () => {
    await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
    success('All Caught Up', 'All notifications marked as read.');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Notifications Center</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Appointment confirmations, prescription alerts, billing receipts, and reminders.</p>
        </div>
        <Button variant="outline" size="sm" onClick={markAll}><CheckCheck className="h-4 w-4" /> Mark All Read</Button>
      </div>

      {items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" description="You are all caught up." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n.id} className={`p-4 flex items-start justify-between gap-4 ${!n.isRead ? 'border-primary/40 bg-accent/30' : ''}`}>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-teal-500" />}
                  <Badge variant="outline" className="text-[10px]">{n.type.replace(/_/g, ' ')}</Badge>
                  <Badge variant="info" className="text-[10px]">{n.channel}</Badge>
                  <span className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</span>
                </div>
                <h3 className="font-bold text-sm">{n.title}</h3>
                <p className="text-xs text-muted-foreground">{n.message}</p>
              </div>
              {!n.isRead && (
                <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>Mark Read</Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
