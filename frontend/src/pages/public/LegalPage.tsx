import { Card } from '@/components/ui/primitives';

export function LegalPage({ type }: { type: 'privacy' | 'terms' }) {
  const isPrivacy = type === 'privacy';
  return (
    <div className="container py-12 max-w-4xl">
      <Card className="p-8 space-y-5">
        <h1 className="font-display text-3xl font-extrabold">
          {isPrivacy ? 'Privacy Policy (DPDP Act, 2023)' : 'Terms & Conditions'}
        </h1>
        <p className="text-sm text-muted-foreground">Effective Date: 2026 · MediCare India HMS (Sample Demonstration Brand · Bengaluru, India)</p>
        <div className="space-y-4 text-sm leading-relaxed text-foreground/90">
          <p>
            All patient profiles, Aadhaar IDs (12-digit fictional), NMC registration numbers, doctor profiles, prescriptions, diagnoses, invoices, and payment histories preloaded in MediCare India HMS are entirely synthetic and fictional, created solely for software demonstration and academic evaluation.
          </p>
          <p>
            {isPrivacy
              ? 'MediCare India HMS is designed around India’s Digital Personal Data Protection (DPDP) Act, 2023 and Ayushman Bharat Digital Mission (ABDM) principles. Strict role-based access control (RBAC) ensures patients can access only their own records while NMC-registered clinicians view authorized clinical data.'
              : 'All INR billing uses test-mode payment simulation (UPI, Cash, RuPay/Debit, Credit, Net Banking, Ayushman Bharat PM-JAY, TPA Insurance). Clinical healthcare services are shown as GST-exempt under Notification No. 12/2017-Central Tax (Rate). MediCare India HMS never accepts or stores raw card numbers or CVV codes.'}
          </p>
        </div>
      </Card>
    </div>
  );
}
