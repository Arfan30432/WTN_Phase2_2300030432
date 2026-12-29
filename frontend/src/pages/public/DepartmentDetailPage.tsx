import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MapPin, Phone } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { Department } from '@/types/hms';
import { DepartmentIcon, DoctorAvatar, StatusBadge } from '@/components/shared/Common';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';
import { formatCurrency } from '@/lib/utils';

export function DepartmentDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [department, setDepartment] = useState<Department | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ data: Department }>(`/api/departments/${slug}`, { skipAuth: true })
      .then((res) => setDepartment(res.data))
      .catch(() => setDepartment(null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return <div className="container py-12"><Skeleton className="h-64" /></div>;
  }

  if (!department) {
    return (
      <div className="container py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold">Department Not Found</h1>
        <Button onClick={() => navigate('/departments')}>Back to Departments</Button>
      </div>
    );
  }

  return (
    <div className="container py-12 space-y-10">
      <Link to="/departments" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to All Departments
      </Link>

      <Card className="p-8 bg-gradient-to-br from-blue-600/5 via-card to-teal-500/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-md shrink-0">
              <DepartmentIcon icon={department.icon} className="h-8 w-8" />
            </div>
            <div>
              <Badge variant="info" className="mb-2">Hospital Department</Badge>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">{department.name}</h1>
              <p className="text-muted-foreground mt-2 max-w-2xl leading-relaxed">{department.description}</p>
              <div className="flex flex-wrap gap-4 mt-4 text-xs font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-primary" /> {department.location}</span>
                {department.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4 text-teal-600" /> {department.phone}</span>}
              </div>
            </div>
          </div>
          <Button variant="teal" size="lg" onClick={() => navigate(`/doctors?departmentId=${department.id}`)}>
            Book Consultation
          </Button>
        </div>

        {department.services?.length > 0 && (
          <div className="mt-8 pt-6 border-t">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Clinical Services Offered</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {department.services.map((svc) => (
                <div key={svc} className="flex items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5 text-sm font-medium">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0" /> {svc}
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <div className="space-y-4">
        <h2 className="font-display text-2xl font-bold">Doctors in {department.name}</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {(department.doctors || []).map((doc) => (
            <Card key={doc.id} className="p-5 flex flex-col justify-between">
              <div className="flex items-start gap-4">
                <DoctorAvatar name={doc.fullName} avatarUrl={doc.avatarUrl} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold">{doc.fullName}</h3>
                    <StatusBadge status={doc.availabilityStatus} />
                  </div>
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">{doc.specialization}</p>
                  <p className="text-xs text-muted-foreground">{doc.qualification}</p>
                  <p className="text-xs mt-2 font-semibold">
                    {doc.experienceYears} yrs experience · {formatCurrency(doc.consultationFee)}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-5 pt-4 border-t">
                <Button variant="outline" size="sm" onClick={() => navigate(`/doctors/${doc.id}`)}>View Profile</Button>
                <Button variant="teal" size="sm" onClick={() => navigate(`/doctors/${doc.id}?book=1`)}>Book Slot</Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
