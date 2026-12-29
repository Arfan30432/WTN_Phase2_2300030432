import { Link } from 'react-router-dom';
import { Award, CheckCircle2, HeartHandshake, ShieldCheck, Users } from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';

export function AboutPage() {
  return (
    <div className="container py-14 space-y-20">
      <div className="grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400">About MediCare Hospital</p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1]">
            Modern Indian medicine built on calm, transparent care.
          </h1>
          <p className="text-muted-foreground leading-relaxed">
            Located on 100 Feet Road, Indiranagar, MediCare brings together 10 clinical specialities, NMC-registered consultants, digital diagnostics, and a paperless ABDM-ready outpatient workflow designed specifically for Indian families.
          </p>
          <div className="space-y-2.5 text-sm pt-1">
            {[
              '7 separated backend microservices behind a single API Gateway',
              'Role-based access across Admin, Doctor, Patient, Receptionist & Billing',
              'Atomic consultation slot locking preventing double bookings',
              '12-digit Aadhaar ID, NMC Reg. No., INR billing & GST-exempt clinical receipts',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                <span>{item}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 pt-3">
            <Link to="/doctors"><Button variant="teal">Meet Our Consultants</Button></Link>
            <Link to="/departments"><Button variant="outline">Browse Specialities</Button></Link>
          </div>
        </div>

        <div className="lg:col-span-6 grid grid-cols-12 gap-4">
          <Card className="col-span-12 overflow-hidden border shadow-soft">
            <img src="/images/about-hospital.jpg" alt="Doctor consulting with patient using digital tablet" className="w-full h-[270px] object-cover" />
          </Card>
          <Card className="col-span-7 overflow-hidden border shadow-soft">
            <img src="/images/facility-diagnostics.jpg" alt="Modern 3-Tesla MRI diagnostic suite" className="w-full h-[180px] object-cover" />
          </Card>
          <Card className="col-span-5 overflow-hidden border shadow-soft">
            <img src="/images/hero-hospital.jpg" alt="Hospital main atrium" className="w-full h-[180px] object-cover" />
          </Card>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-l rounded-2xl overflow-hidden bg-card">
        {[
          { icon: Award, title: 'Clinical Rigor', desc: 'Evidence-based outpatient notes, vitals, and structured prescriptions.' },
          { icon: ShieldCheck, title: 'DPDP Act Privacy', desc: 'Strict role-based isolation protecting every patient’s records.' },
          { icon: HeartHandshake, title: 'Human-First OPD', desc: 'Clear schedules, transparent INR pricing, and calm waiting lounges.' },
          { icon: Users, title: 'One Care Team', desc: 'Reception, doctors, labs, and billing synchronized on live data.' },
        ].map((v) => (
          <div key={v.title} className="p-6 border-r border-b space-y-3">
            <v.icon className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            <h3 className="font-semibold text-base">{v.title}</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">{v.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
