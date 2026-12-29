import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, Phone, Search } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { Department } from '@/types/hms';
import { DepartmentIcon } from '@/components/shared/Common';
import { Badge, Card, Input, Skeleton } from '@/components/ui/primitives';

export function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ data: Department[] }>('/api/departments', { skipAuth: true })
      .then((res) => setDepartments(res.data || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = departments.filter(
    (d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="container py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <Badge variant="info" className="mb-2">10 Clinical Specialties</Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">Hospital Departments</h1>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Explore specialized medical departments, available services, and dedicated physicians.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search departments..." className="pl-9" />
        </div>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-52" />)}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((dept) => (
            <Card key={dept.id} className="p-6 flex flex-col justify-between hover:shadow-card transition-all">
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
                    <DepartmentIcon icon={dept.icon} className="h-6 w-6" />
                  </div>
                  <Badge variant="success">{dept.doctorCount} Doctors</Badge>
                </div>
                <h2 className="text-xl font-bold">{dept.name}</h2>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{dept.description}</p>
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {dept.services.slice(0, 3).map((s) => (
                    <span key={s} className="rounded-lg bg-muted px-2.5 py-1 text-[11px] font-medium">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div className="mt-5 pt-4 border-t flex items-center justify-between text-xs">
                <div className="space-y-0.5 text-muted-foreground">
                  <div className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {dept.location}</div>
                  {dept.phone && <div className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {dept.phone}</div>}
                </div>
                <Link to={`/departments/${dept.slug}`} className="font-semibold text-primary hover:underline inline-flex items-center gap-1">
                  View Doctors <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
