import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Clock,
  Mail,
  MapPin,
  PhoneCall,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { Department, Doctor } from '@/types/hms';
import { DepartmentIcon, DoctorAvatar, resolveDoctorPhoto } from '@/components/shared/Common';
import { Button, Card, Input, Select } from '@/components/ui/primitives';
import { formatCurrency } from '@/lib/utils';

const HIGHLIGHTS = [
  { num: '01', title: 'NMC-Registered Consultants', desc: 'Every prescription displays the attending doctor’s State Medical Council registration number and qualification.' },
  { num: '02', title: 'Aadhaar-Linked Digital Records', desc: 'Patients can attach their 12-digit Aadhaar ID and keep every diagnosis, lab note, and Rx in one timeline.' },
  { num: '03', title: 'Zero Double-Booking Guarantee', desc: 'Live consultation slot locking prevents overlapping bookings — even when two desks reserve at the exact same second.' },
  { num: '04', title: 'Transparent INR & GST Billing', desc: 'Clinical services stay GST-exempt per Indian tax notification, with itemized CGST/SGST splits only where applicable.' },
  { num: '05', title: 'UPI, Card & PM-JAY Friendly', desc: 'Supports UPI (BHIM, GPay, PhonePe), cash counter receipts, RuPay cards, net banking, CGHS, and TPA claims.' },
  { num: '06', title: 'DPDP Act Privacy Controls', desc: 'Role-based isolation ensures patients view only their own files and doctors modify only authorized records.' },
];

const JOURNEY = [
  { step: '1', title: 'Register once', desc: 'Get a unique Patient ID (PAT-#####) and link your optional 12-digit Aadhaar ID in under a minute.' },
  { step: '2', title: 'Pick a specialist', desc: 'Filter 10 departments by specialty, languages spoken, years of practice, and consultation fee.' },
  { step: '3', title: 'Reserve your slot', desc: 'Choose a real-time open window for morning or evening OPD — instant confirmation via notification.' },
  { step: '4', title: 'Consult & download', desc: 'Leave with a legible PDF prescription, follow-up timeline, and itemized hospital receipt.' },
];

const STORIES = [
  {
    quote: 'Booking with Dr. Mehta took two minutes from my phone. By evening, both the ECG note and prescription PDF were waiting in my portal — no chasing paper slips across counters.',
    name: 'Swati Kulkarni',
    detail: 'Cardiology OPD · Indiranagar',
    tag: 'Sample Demo Review',
  },
  {
    quote: 'My father uses Ayushman Bharat records along with regular checkups. Seeing his past medicines, dates, and UPI receipts in one chronological view saved us so much stress.',
    name: 'Arvind Narayanan',
    detail: 'Orthopedics · Mysuru',
    tag: 'Sample Demo Review',
  },
  {
    quote: 'The pediatric desk is calm, punctual, and kind. Checking Dr. Kulkarni’s available afternoon slots before stepping out of the house made bringing a toddler effortless.',
    name: 'Meera Joshi',
    detail: 'Pediatrics OPD · Pune',
    tag: 'Sample Demo Review',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ totalDoctors: 10, totalPatients: 20, totalDepartments: 10, successfulConsultations: 10 });
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);

  const [finderQuery, setFinderQuery] = useState('');
  const [finderDept, setFinderDept] = useState('');

  useEffect(() => {
    apiRequest<typeof stats>('/api/public/stats', { skipAuth: true })
      .then((res) => res && setStats(res))
      .catch(() => {});
    apiRequest<{ data: Department[] }>('/api/departments', { skipAuth: true })
      .then((res) => setDepartments(res.data || []))
      .catch(() => {});
    apiRequest<{ data: Doctor[] }>('/api/doctors?limit=20', { skipAuth: true })
      .then((res) => setDoctors(res.data || []))
      .catch(() => {});
  }, []);

  const handleFinder = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (finderQuery.trim()) qs.set('search', finderQuery.trim());
    if (finderDept) qs.set('departmentId', finderDept);
    navigate(`/doctors?${qs.toString()}`);
  };

  // Spotlight doctors with real studio portrait photos first!
  const featuredDoctors = doctors.filter((d) => Boolean(resolveDoctorPhoto(d.fullName, d.avatarUrl)));
  const moreDoctors = doctors.filter((d) => !resolveDoctorPhoto(d.fullName, d.avatarUrl)).slice(0, 4);

  return (
    <div>
      {/* 1. Architectural Editorial Hero */}
      <section className="relative bg-[#0B1C2E] text-white overflow-hidden">
        <img
          src="/images/hero-hospital.jpg"
          alt="Inside MediCare Hospital Indiranagar atrium"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1C2E]/95 via-[#0F2942]/78 to-[#0B1C2E]/20" />

        <div className="container relative pt-20 pb-28 lg:pt-28 lg:pb-36">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl space-y-6"
          >
            <div className="flex items-center gap-3 text-xs font-medium tracking-[0.14em] uppercase text-teal-300">
              <span className="h-px w-8 bg-teal-400" />
              Indiranagar, Bengaluru · Est. Multi-Specialty Care
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[62px] font-semibold tracking-tight leading-[1.06] text-white">
              Your Health, <br className="hidden sm:block" />
              <span className="italic font-medium text-teal-200">Our Priority.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-200/95 leading-relaxed max-w-xl font-normal">
              Quiet confidence in every consultation — senior Indian specialists, calm outpatient suites, digital prescriptions, and honest rupee billing under one roof.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button size="lg" variant="teal" onClick={() => navigate('/doctors')}>
                Book an OPD Slot <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="bg-white/10 text-white border-white/25 hover:bg-white/20 hover:text-white backdrop-blur-sm"
                onClick={() => navigate('/departments')}
              >
                Explore Specialities
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Overlapping Quick Specialist Finder Bar (real Apollo/Fortis-style utility) */}
      <section className="container relative z-20 -mt-14">
        <Card className="p-4 sm:p-5 shadow-editorial border border-border/90 bg-card rounded-2xl">
          <form onSubmit={handleFinder} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                value={finderQuery}
                onChange={(e) => setFinderQuery(e.target.value)}
                placeholder="Search doctor, symptom, or qualification..."
                className="pl-10 h-11 bg-muted/40 border-transparent focus:border-ring focus:bg-card"
              />
            </div>
            <div className="md:col-span-4">
              <Select
                value={finderDept}
                onChange={(e) => setFinderDept(e.target.value)}
                className="h-11 bg-muted/40 border-transparent focus:border-ring focus:bg-card"
              >
                <option value="">All 10 Specialities</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-3">
              <Button type="submit" size="lg" className="w-full h-11 bg-[#0F2942] hover:bg-[#173B5E] text-white dark:bg-teal-600 dark:hover:bg-teal-700">
                <CalendarDays className="h-4 w-4" /> Find Open Slots
              </Button>
            </div>
          </form>

          {/* Grounded clinical hairline stats strip */}
          <div className="mt-4 pt-4 border-t grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y-0 lg:divide-x divide-border">
            {[
              { label: 'Active Consultants', value: `${stats.totalDoctors}+` },
              { label: 'Clinical Specialities', value: `${stats.totalDepartments}` },
              { label: 'Registered Patients', value: `${stats.totalPatients}+` },
              { label: 'Consultations Completed', value: `${stats.successfulConsultations}+` },
            ].map((s, idx) => (
              <div key={s.label} className={idx > 0 ? 'lg:pl-5' : ''}>
                <p className="font-editorial text-2xl sm:text-3xl font-semibold text-foreground tabular-nums">{s.value}</p>
                <p className="text-xs text-muted-foreground font-medium mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* 3. Editorial Campus Showcase (real photography!) */}
      <section className="container py-20 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400 mb-2">Inside Our Campus</p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
              Built to feel calm, bright, and genuinely human.
            </h2>
          </div>
          <Link to="/services" className="text-sm font-semibold text-[#0F2942] dark:text-teal-300 hover:underline inline-flex items-center gap-1 shrink-0">
            View all facilities <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          <figure className="lg:col-span-7 group relative overflow-hidden rounded-2xl border bg-card shadow-soft">
            <img
              src="/images/facility-diagnostics.jpg"
              alt="Modern MRI and diagnostic imaging suite"
              className="w-full h-[320px] sm:h-[400px] object-cover group-hover:scale-[1.03] transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1C2E]/85 via-transparent to-transparent" />
            <figcaption className="absolute bottom-0 left-0 right-0 p-6 text-white">
              <p className="text-[11px] uppercase tracking-[0.14em] text-teal-300 font-semibold">Diagnostics Wing · Block B</p>
              <h3 className="font-editorial text-2xl font-medium mt-1">Silent 3-Tesla MRI & Cardiac Imaging</h3>
              <p className="text-sm text-slate-200 mt-1 max-w-lg">Warm timber acoustics, daylight clerestories, and same-day radiologist reporting linked directly to your EMR.</p>
            </figcaption>
          </figure>

          <figure className="lg:col-span-5 group relative overflow-hidden rounded-2xl border bg-card shadow-soft">
            <img
              src="/images/about-hospital.jpg"
              alt="Doctor consulting a patient with a digital tablet"
              className="w-full h-[320px] sm:h-[400px] object-cover group-hover:scale-[1.03] transition-transform duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1C2E]/85 via-transparent to-transparent" />
            <figcaption className="absolute bottom-0 left-0 right-0 p-6 text-white">
              <p className="text-[11px] uppercase tracking-[0.14em] text-teal-300 font-semibold">OPD Consultation Suites</p>
              <h3 className="font-editorial text-2xl font-medium mt-1">Paperless, unhurried visits</h3>
              <p className="text-sm text-slate-200 mt-1">Doctors review your full history on tablet so more time stays focused on listening to you.</p>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* 4. Senior Consultants — REAL Studio Portrait Photography */}
      <section className="bg-muted/45 border-y py-20 lg:py-24">
        <div className="container space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400 mb-2">Medical Faculty</p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight">
                Meet our senior consultants
              </h2>
              <p className="text-sm text-muted-foreground mt-2">
                NMC-registered specialists with decades of combined clinical practice across Karnataka, Tamil Nadu, Maharashtra, and Delhi.
              </p>
            </div>
            <Button variant="outline" onClick={() => navigate('/doctors')}>
              Full Doctor Directory <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Spotlight 2-column portrait cards with 3:4 photography */}
          {featuredDoctors.length > 0 && (
            <div className="grid md:grid-cols-2 gap-6">
              {featuredDoctors.map((doc) => (
                <Card key={doc.id} className="overflow-hidden border bg-card hover:shadow-card transition-all grid sm:grid-cols-12">
                  <div className="sm:col-span-5 relative bg-muted min-h-[280px]">
                    <img
                      src={resolveDoctorPhoto(doc.fullName, doc.avatarUrl) || ''}
                      alt={doc.fullName}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <div className="sm:col-span-7 p-6 flex flex-col justify-between">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-400">
                        {doc.departmentName}
                      </p>
                      <h3 className="font-editorial text-2xl font-semibold mt-1">{doc.fullName}</h3>
                      <p className="text-xs font-medium text-muted-foreground mt-0.5">{doc.qualification}</p>
                      {doc.nmcRegNo && (
                        <p className="text-[11px] font-mono text-muted-foreground mt-1">Reg. {doc.nmcRegNo}</p>
                      )}
                      <p className="text-sm text-foreground/80 mt-3 leading-relaxed line-clamp-3">{doc.bio}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-4 text-xs text-muted-foreground">
                        <span>{doc.experienceYears} yrs experience</span>
                        <span>·</span>
                        <span>{doc.languages}</span>
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">OPD Fee</span>
                        <span className="text-lg font-bold tabular-nums">{formatCurrency(doc.consultationFee)}</span>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => navigate(`/doctors/${doc.id}`)}>Profile</Button>
                        <Button variant="teal" size="sm" onClick={() => navigate(`/doctors/${doc.id}?book=1`)}>Book Slot</Button>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Compact Faculty Row */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {moreDoctors.map((doc) => (
              <Card key={doc.id} className="p-5 flex flex-col justify-between hover:shadow-card transition-all">
                <div className="flex items-start gap-3.5">
                  <DoctorAvatar name={doc.fullName} avatarUrl={doc.avatarUrl} size="md" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-sm truncate">{doc.fullName}</h3>
                    <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">{doc.departmentName}</p>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">{doc.qualification}</p>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t flex items-center justify-between text-xs">
                  <span className="font-bold tabular-nums">{formatCurrency(doc.consultationFee)}</span>
                  <Link to={`/doctors/${doc.id}`} className="font-semibold text-[#0F2942] dark:text-teal-300 hover:underline inline-flex items-center gap-0.5">
                    Book <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 5. 10 Clinical Specialities — Clean Editorial Grid */}
      <section className="container py-20 lg:py-24 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400 mb-2">Departments</p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight">Ten clinical specialities, coordinated around one record</h2>
          </div>
          <Link to="/departments" className="text-sm font-semibold text-[#0F2942] dark:text-teal-300 hover:underline inline-flex items-center gap-1">
            Browse all departments <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 border-t border-l rounded-2xl overflow-hidden bg-card">
          {departments.map((dept) => (
            <Link
              key={dept.id}
              to={`/departments/${dept.slug}`}
              className="group p-6 border-r border-b hover:bg-muted/45 transition-colors flex flex-col justify-between min-h-[196px]"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <DepartmentIcon icon={dept.icon} className="h-5 w-5 text-teal-700 dark:text-teal-400" />
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <h3 className="font-semibold text-base group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                  {dept.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 leading-relaxed">
                  {dept.description}
                </p>
              </div>
              <p className="text-[11px] font-medium text-muted-foreground mt-4">
                {dept.location} · {dept.doctorCount} {dept.doctorCount === 1 ? 'doctor' : 'doctors'}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* 6. Why Families Choose MediCare — Asymmetric Editorial Split (NO generic gradient card!) */}
      <section className="border-y bg-card subtle-grid py-20 lg:py-24">
        <div className="container grid lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400">Built for India</p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.15]">
              Hospital software that respects both the patient’s time and the doctor’s craft.
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Designed specifically for Indian outpatient clinics, diagnostic centers, and multi-specialty hospitals — from Aadhaar-linked profiles to GST-aware receipts.
            </p>
            <div className="inline-flex items-center gap-2 rounded-lg border bg-muted/40 px-3.5 py-2 text-xs font-medium text-foreground">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              DPDP Act, 2023 & ABDM Sample Architecture
            </div>
          </div>

          <div className="lg:col-span-7 divide-y divide-border border-t border-b">
            {HIGHLIGHTS.map((h) => (
              <div key={h.num} className="py-6 flex gap-6 items-start">
                <span className="font-editorial text-lg font-medium text-teal-700 dark:text-teal-400 tabular-nums shrink-0 mt-0.5">
                  {h.num}
                </span>
                <div>
                  <h3 className="font-semibold text-base">{h.title}</h3>
                  <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{h.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. How Your Visit Works */}
      <section className="container py-20 lg:py-24 space-y-10">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400 mb-2">Patient Journey</p>
          <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight">Four calm steps from signup to prescription</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {JOURNEY.map((item) => (
            <div key={item.step} className="border-t-2 border-[#0F2942] dark:border-teal-500 pt-5 space-y-2">
              <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-400">STEP 0{item.step}</span>
              <h3 className="font-semibold text-lg">{item.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Editorial Patient Stories (clearly labeled sample demos) */}
      <section className="bg-[#0B1C2E] text-white py-20 lg:py-24">
        <div className="container space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300 mb-2">Patient Voices</p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight">What visits feel like</h2>
            </div>
            <p className="text-xs text-slate-400">Fictional sample reviews for demonstration only</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {STORIES.map((s) => (
              <div key={s.name} className="flex flex-col justify-between border-t border-white/15 pt-6">
                <div>
                  <div className="flex gap-0.5 text-amber-400 mb-4">
                    {Array.from({ length: 5 }).map((_, i) => <Star key={i} className="h-3.5 w-3.5 fill-current" />)}
                  </div>
                  <p className="font-editorial text-lg leading-relaxed text-slate-100">“{s.quote}”</p>
                </div>
                <div className="mt-6">
                  <p className="font-semibold text-sm text-white">{s.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Campus Directions & Emergency Contact */}
      <section className="container pt-20 lg:pt-24">
        <div className="grid lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-400 mb-2">Visit Campus</p>
              <h2 className="font-editorial text-3xl font-semibold tracking-tight">Indiranagar, Bengaluru</h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Steps from 100 Feet Road with dedicated ambulance bay, underground parking, and 24×7 pharmacy desk.
              </p>
            </div>

            <div className="space-y-3.5 text-sm">
              <div className="flex gap-3">
                <MapPin className="h-4 w-4 text-teal-700 shrink-0 mt-1" />
                <span>42, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038, India</span>
              </div>
              <div className="flex gap-3">
                <PhoneCall className="h-4 w-4 text-teal-700 shrink-0 mt-1" />
                <span>Emergency: <strong>108 / 112</strong> · Casualty Desk: <strong>+91 80 4567 8108</strong></span>
              </div>
              <div className="flex gap-3">
                <Mail className="h-4 w-4 text-teal-700 shrink-0 mt-1" />
                <span>care@medicarehms.demo</span>
              </div>
              <div className="flex gap-3">
                <Clock className="h-4 w-4 text-teal-700 shrink-0 mt-1" />
                <span>OPD: Mon–Sat, 9:00 AM – 8:00 PM IST · Casualty: 24×7</span>
              </div>
            </div>

            <div className="pt-2">
              <Button variant="teal" onClick={() => navigate('/register')}>
                Register as a New Patient <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Card className="lg:col-span-7 overflow-hidden min-h-[340px] border shadow-soft">
            <iframe
              title="MediCare Hospital Indiranagar Location"
              src="https://www.openstreetmap.org/export/embed.html?bbox=77.625%2C12.960%2C77.655%2C12.985&layer=mapnik&marker=12.9716%2C77.6412"
              className="w-full h-full min-h-[340px] border-0"
              loading="lazy"
            />
          </Card>
        </div>
      </section>
    </div>
  );
}
