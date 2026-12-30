import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone, Clock } from 'lucide-react';
import { MediCareLogo } from '@/components/shared/Common';

export function PublicFooter() {
  return (
    <footer className="bg-[#0B1C2E] text-slate-300 mt-24 border-t border-white/10">
      <div className="container py-16 grid gap-10 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-4">
          <div className="[&_div]:text-white [&_span]:text-teal-400">
            <MediCareLogo />
          </div>
          <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
            A multi-specialty hospital and digital outpatient system built for Bengaluru families — pairing NMC-registered consultants with paperless ABDM-ready records and transparent INR billing.
          </p>
          <p className="text-[11px] text-slate-500 leading-relaxed max-w-sm">
            Demonstration notice: all patient profiles, Aadhaar numbers, prescriptions, invoices, and reviews displayed here are fictional sample data.
          </p>
        </div>

        <div className="lg:col-span-2">
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-200 mb-4">Hospital</h4>
          <ul className="space-y-2.5 text-sm text-slate-400">
            <li><Link to="/" className="hover:text-teal-300 transition-colors">Home</Link></li>
            <li><Link to="/about" className="hover:text-teal-300 transition-colors">About Campus</Link></li>
            <li><Link to="/services" className="hover:text-teal-300 transition-colors">Clinical Facilities</Link></li>
            <li><Link to="/doctors" className="hover:text-teal-300 transition-colors">Consultants</Link></li>
            <li><Link to="/contact" className="hover:text-teal-300 transition-colors">Contact & Directions</Link></li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-200 mb-4">Specialities</h4>
          <ul className="grid grid-cols-1 gap-2.5 text-sm text-slate-400">
            {['cardiology', 'neurology', 'orthopedics', 'dermatology', 'pediatrics', 'general-medicine'].map((slug) => (
              <li key={slug}>
                <Link to={`/departments/${slug}`} className="capitalize hover:text-teal-300 transition-colors">
                  {slug.replace('-', ' ')}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-3">
          <h4 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-200 mb-4">Indiranagar Campus</h4>
          <ul className="space-y-3 text-sm text-slate-400">
            <li className="flex gap-2.5"><MapPin className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" /> 42, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038</li>
            <li className="flex gap-2.5"><Phone className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" /> 108 / 112 · +91 80 4567 8108 (24×7)</li>
            <li className="flex gap-2.5"><Mail className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" /> care@medicarehms.demo</li>
            <li className="flex gap-2.5"><Clock className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" /> OPD: Mon–Sat, 9:00 AM – 8:00 PM IST</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} MediCare Hospital Indiranagar (Sample Project Brand).</p>
          <div className="flex gap-6">
            <Link to="/privacy" className="hover:text-teal-300">Privacy Policy (DPDP Act)</Link>
            <Link to="/terms" className="hover:text-teal-300">Terms & Billing Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
