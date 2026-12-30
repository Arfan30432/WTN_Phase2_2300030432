import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Star } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { Department, Doctor } from '@/types/hms';
import { DoctorAvatar, EmptyState, resolveDoctorPhoto, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Select, Skeleton } from '@/components/ui/primitives';
import { formatCurrency } from '@/lib/utils';

export function DoctorsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [deptId, setDeptId] = useState(searchParams.get('departmentId') || '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ data: Department[] }>('/api/departments', { skipAuth: true }).then((r) => setDepartments(r.data || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (deptId) qs.set('departmentId', deptId);
    qs.set('limit', '50');
    apiRequest<{ data: Doctor[] }>(`/api/doctors?${qs.toString()}`, { skipAuth: true })
      .then((res) => {
        const list = res.data || [];
        // Show doctors with studio portraits first for a cohesive editorial grid
        list.sort((a, b) => Number(Boolean(resolveDoctorPhoto(b.fullName, b.avatarUrl))) - Number(Boolean(resolveDoctorPhoto(a.fullName, a.avatarUrl))));
        setDoctors(list);
      })
      .finally(() => setLoading(false));
  }, [search, deptId]);

  return (
    <div className="container py-14 space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400">Medical Faculty</p>
        <h1 className="font-editorial text-4xl font-semibold tracking-tight">Find a Consultant</h1>
        <p className="text-sm text-muted-foreground">
          Filter NMC-registered specialists by department, name, or clinical focus and reserve an open OPD time slot.
        </p>
      </div>

      <Card className="p-3.5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doctors by name, qualification, or specialization..."
            className="pl-9 bg-muted/40 border-transparent focus:bg-card focus:border-ring"
          />
        </div>
        <Select value={deptId} onChange={(e) => setDeptId(e.target.value)} className="sm:w-64 bg-muted/40 border-transparent focus:bg-card focus:border-ring">
          <option value="">All 10 Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </Select>
      </Card>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-60" />)}
        </div>
      ) : doctors.length === 0 ? (
        <EmptyState title="No consultants match your search" description="Try clearing your filters or selecting another department." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {doctors.map((doc) => (
            <Card key={doc.id} className="p-5 flex flex-col justify-between hover:shadow-card transition-all">
              <div>
                <div className="flex items-start gap-4">
                  <DoctorAvatar name={doc.fullName} avatarUrl={doc.avatarUrl} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-base leading-snug">{doc.fullName}</h2>
                      <StatusBadge status={doc.availabilityStatus} />
                    </div>
                    <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 mt-0.5">{doc.departmentName}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{doc.qualification}</p>
                    {doc.nmcRegNo && <p className="text-[11px] font-mono text-muted-foreground mt-0.5">Reg. {doc.nmcRegNo}</p>}
                    <div className="flex items-center gap-1 mt-1.5 text-xs text-amber-600 font-medium">
                      <Star className="h-3.5 w-3.5 fill-current" /> {doc.rating.toFixed(1)} · {doc.experienceYears} yrs
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-3.5 line-clamp-2 leading-relaxed">{doc.bio}</p>
              </div>
              <div className="mt-5 pt-4 border-t flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">OPD Fee</span>
                  <span className="text-base font-bold tabular-nums">{formatCurrency(doc.consultationFee)}</span>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => navigate(`/doctors/${doc.id}`)}>Profile</Button>
                  <Button variant="teal" size="sm" onClick={() => navigate(`/doctors/${doc.id}?book=1`)}>Book Slot</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
