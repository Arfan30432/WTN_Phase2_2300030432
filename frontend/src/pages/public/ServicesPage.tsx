import { Link } from 'react-router-dom';
import { Activity, FileText, FlaskConical, HeartPulse, Pill, Stethoscope, TestTube2, Video } from 'lucide-react';
import { Button, Card } from '@/components/ui/primitives';

const SERVICES = [
  { icon: Stethoscope, title: 'OPD Consultations', desc: 'Scheduled morning and evening outpatient visits across 10 specialities with fixed INR fees.' },
  { icon: HeartPulse, title: '24×7 Casualty & Emergency', desc: 'Round-the-clock triage, ambulance bay (108 / 112), and rapid specialist escalation.' },
  { icon: Activity, title: 'MRI, CT & Cardiac Imaging', desc: 'Silent 3-Tesla MRI, ECG, 2D Echo, TMT stress testing, and digital radiology reports.' },
  { icon: FlaskConical, title: 'Pathology & Lab Diagnostics', desc: 'Automated hematology, HbA1c, lipid, thyroid, and culture testing with same-day updates.' },
  { icon: TestTube2, title: 'Master Health Checkups', desc: 'Annual executive, senior citizen, women’s wellness, and pediatric screening packages.' },
  { icon: Video, title: 'Specialist Second Opinions', desc: 'Direct consultations with NMC-registered senior consultants across major departments.' },
  { icon: Pill, title: 'ABDM Digital Prescriptions', desc: 'Clear dosage tables with generic & brand names, NMC Reg. No., and instant PDF downloads.' },
  { icon: FileText, title: 'Unified Electronic Records', desc: 'Audit-tracked EMR timeline connecting visits, allergies, prescriptions, and GST-aware bills.' },
];

export function ServicesPage() {
  return (
    <div className="container py-14 space-y-12">
      <div className="grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400">Clinical Facilities</p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1]">
            Diagnostics, emergency care, and everyday OPD under one roof.
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
            Every diagnostic suite, lab desk, and consultation room is connected to the same patient record — reducing repeat paperwork and helping doctors make faster decisions.
          </p>
        </div>
        <Card className="lg:col-span-6 overflow-hidden border shadow-soft">
          <img src="/images/facility-diagnostics.jpg" alt="Minimalist 3-Tesla MRI suite" className="w-full h-[280px] object-cover" />
        </Card>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 border-t border-l rounded-2xl overflow-hidden bg-card">
        {SERVICES.map((svc) => (
          <div key={svc.title} className="p-6 border-r border-b hover:bg-muted/35 transition-colors space-y-3">
            <svc.icon className="h-5 w-5 text-teal-700 dark:text-teal-400" />
            <h2 className="font-semibold text-base">{svc.title}</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">{svc.desc}</p>
          </div>
        ))}
      </div>

      <Card className="p-8 bg-[#0F2942] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-0">
        <div>
          <h3 className="font-editorial text-2xl font-medium">Ready to schedule a consultation?</h3>
          <p className="text-sm text-slate-300 mt-1">Browse live doctor slots across Indiranagar OPD blocks with transparent rupee fees.</p>
        </div>
        <Link to="/doctors"><Button variant="teal" size="lg">Book OPD Slot</Button></Link>
      </Card>
    </div>
  );
}
