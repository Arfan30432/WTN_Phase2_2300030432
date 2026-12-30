import React from 'react';
import {
  Baby,
  Bone,
  Brain,
  Ear,
  Eye,
  HeartHandshake,
  HeartPulse,
  Smile,
  Sparkles,
  Stethoscope,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { cn, getInitials } from '@/lib/utils';
import type { Appointment } from '@/types/hms';

export function MediCareLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F2942] dark:bg-teal-600 text-white shadow-sm ring-1 ring-white/10">
        <span className="font-editorial text-lg font-bold leading-none">M</span>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[17px] font-bold tracking-tight text-foreground">
            MediCare <span className="font-normal text-teal-700 dark:text-teal-400">Hospital</span>
          </div>
          <div className="text-[10px] font-medium tracking-[0.14em] uppercase text-muted-foreground mt-0.5">
            Bengaluru · India
          </div>
        </div>
      )}
    </div>
  );
}

const DEPT_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  HeartPulse,
  Brain,
  Bone,
  Sparkles,
  Baby,
  Stethoscope,
  Smile,
  HeartHandshake,
  Eye,
  Ear,
};

export function DepartmentIcon({ icon, className }: { icon?: string; className?: string }) {
  const Icon = (icon && DEPT_ICON_MAP[icon]) || Stethoscope;
  return <Icon className={cn('h-6 w-6', className)} />;
}

const STATUS_STYLE: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info' | 'outline'> = {
  AVAILABLE: 'success',
  CONFIRMED: 'info',
  CHECKED_IN: 'info',
  COMPLETED: 'success',
  PAID: 'success',
  UP: 'success',
  PENDING: 'warning',
  BUSY: 'warning',
  PARTIALLY_PAID: 'warning',
  ON_LEAVE: 'warning',
  CANCELLED: 'danger',
  FAILED: 'danger',
  DOWN: 'danger',
  OFFLINE: 'default',
};

export function StatusBadge({ status }: { status: string }) {
  const normalized = (status || '').toUpperCase();
  const label = normalized.replace(/_/g, ' ');
  return <Badge variant={STATUS_STYLE[normalized] || 'outline'}>{label || 'UNKNOWN'}</Badge>;
}

const DOCTOR_PHOTO_MAP: Array<[string, string]> = [
  ['meenakshi iyer', '/images/doctors/dr-meenakshi.jpg'],
  ['vikramaditya rao', '/images/doctors/dr-vikram.jpg'],
];

export function resolveDoctorPhoto(name?: string, avatarUrl?: string): string | null {
  if (avatarUrl) return avatarUrl;
  const lower = (name || '').toLowerCase();
  const hit = DOCTOR_PHOTO_MAP.find(([key]) => lower.includes(key));
  return hit ? hit[1] : null;
}

export function DoctorAvatar({ name, avatarUrl, size = 'md', className }: { name: string; avatarUrl?: string; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const [imgFailed, setImgFailed] = React.useState(false);
  const src = imgFailed ? null : resolveDoctorPhoto(name, avatarUrl);
  const sizes = {
    sm: 'h-9 w-9 text-xs rounded-full',
    md: 'h-12 w-12 text-sm rounded-xl',
    lg: 'h-20 w-20 text-lg rounded-2xl',
    xl: 'h-28 w-28 text-2xl rounded-2xl',
  };
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgFailed(true)}
        className={cn('object-cover object-top border border-border/80 shadow-sm shrink-0 bg-muted', sizes[size], className)}
      />
    );
  }
  const palettes = [
    'from-[#0F2942] to-[#1E4E6E]',
    'from-[#0B6E69] to-[#148A84]',
    'from-[#1E3A5F] to-[#2B597A]',
    'from-[#165A56] to-[#237A74]',
  ];
  const idx = (name?.length || 0) % palettes.length;
  return (
    <div
      className={cn(
        'flex items-center justify-center bg-gradient-to-br text-white font-semibold shadow-sm shrink-0',
        palettes[idx],
        sizes[size],
        className
      )}
    >
      {getInitials(name)}
    </div>
  );
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'blue',
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'blue' | 'teal' | 'indigo' | 'amber' | 'rose';
}) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
    teal: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400',
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
  };
  return (
    <Card className="p-5 hover:shadow-card transition-all">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tracking-tight truncate">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-muted-foreground truncate">{subtitle}</p>}
        </div>
        <div className={cn('flex h-11 w-11 items-center justify-center rounded-xl shrink-0', tones[tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

export function EmptyState({
  icon: Icon = Calendar,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card/50 py-14 px-6 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground mb-3">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 pt-4 text-sm">
      <p className="text-xs text-muted-foreground">
        Page {page} of {totalPages} ({total} total)
      </p>
      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="h-4 w-4" /> Prev
        </Button>
        <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function AppointmentCalendar({ appointments }: { appointments: Appointment[] }) {
  const [cursor, setCursor] = React.useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const byDate = React.useMemo(() => {
    const map: Record<string, Appointment[]> = {};
    for (const apt of appointments) {
      if (!map[apt.appointmentDate]) map[apt.appointmentDate] = [];
      map[apt.appointmentDate].push(apt);
    }
    return map;
  }, [appointments]);

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold">
          {cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => setCursor(new Date(year, month - 1, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCursor(new Date(year, month + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-muted-foreground mb-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((day, idx) => {
          if (day === null) return <div key={`empty-${idx}`} className="min-h-[76px]" />;
          const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const list = byDate[iso] || [];
          const isToday = iso === todayStr;
          return (
            <div
              key={iso}
              className={cn(
                'min-h-[76px] rounded-xl border p-1.5 text-left transition-colors',
                isToday ? 'border-primary bg-accent/60' : 'bg-card hover:bg-muted/40'
              )}
            >
              <div className={cn('text-xs font-bold mb-1', isToday ? 'text-primary' : 'text-foreground')}>{day}</div>
              <div className="space-y-1">
                {list.slice(0, 2).map((a) => (
                  <div
                    key={a.id}
                    title={`${a.timeSlot} — ${a.patientName} w/ ${a.doctorName}`}
                    className={cn(
                      'truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold',
                      a.status === 'CANCELLED'
                        ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                        : a.status === 'COMPLETED'
                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                    )}
                  >
                    {a.timeSlot} {a.patientName.split(' ')[0]}
                  </div>
                ))}
                {list.length > 2 && (
                  <div className="text-[10px] text-muted-foreground font-medium pl-1">+{list.length - 2} more</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
