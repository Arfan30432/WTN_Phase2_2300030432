import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogIn } from 'lucide-react';
import { useAuth, getDashboardPath } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { MediCareLogo } from '@/components/shared/Common';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

const DEMO_ACCOUNTS = [
  { label: 'Hospital Admin', email: 'admin@medicarehms.demo', pass: 'Admin@123', note: 'Analytics, users & audit' },
  { label: 'Doctor (Cardiology)', email: 'dr.arjun.mehta@medicarehms.demo', pass: 'Doctor@123', note: 'OPD, EMR & prescriptions' },
  { label: 'Patient', email: 'ananya.sharma@medicarehms.demo', pass: 'Patient@123', note: 'Aadhaar, bookings & bills' },
  { label: 'Receptionist', email: 'reception@medicarehms.demo', pass: 'Staff@123', note: 'Registration & check-in' },
  { label: 'Billing Staff', email: 'billing@medicarehms.demo', pass: 'Billing@123', note: 'GST invoices & UPI' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      success('Signed in', `Welcome back, ${user.fullName}`);
      navigate(getDashboardPath(user));
    } catch (err: any) {
      error('Sign-in failed', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-12 lg:py-16">
      <Card className="max-w-5xl mx-auto overflow-hidden grid lg:grid-cols-12 border shadow-editorial">
        {/* Visual Editorial Left Column */}
        <div className="lg:col-span-5 relative hidden lg:flex flex-col justify-between p-8 text-white bg-[#0B1C2E]">
          <img
            src="/images/about-hospital.jpg"
            alt="MediCare consultation room"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1C2E] via-[#0B1C2E]/70 to-[#0B1C2E]/60" />

          <div className="relative [&_div]:text-white [&_span]:text-teal-300">
            <MediCareLogo />
          </div>

          <div className="relative space-y-3">
            <p className="font-editorial text-2xl font-medium leading-snug">
              One secure portal for patients, consultants, reception, and billing.
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              Protected by JWT authentication, scrypt password hashing, and DPDP Act role-based access isolation across 7 backend microservices.
            </p>
          </div>
        </div>

        {/* Form & Demo Role Switcher Right Column */}
        <div className="lg:col-span-7 p-7 sm:p-10 space-y-7">
          <div>
            <h1 className="font-editorial text-3xl font-semibold tracking-tight">Sign in</h1>
            <p className="text-sm text-muted-foreground mt-1">Enter your MediCare account credentials or pick a demo role below.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email Address</Label>
              <Input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@medicarehms.demo"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <Link to="/forgot-password" className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <Input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>
            <Button type="submit" size="lg" variant="teal" className="w-full" disabled={loading}>
              <LogIn className="h-4 w-4" /> {loading ? 'Signing in...' : 'Sign In to Portal'}
            </Button>
          </form>

          <div className="pt-5 border-t space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Quick-Fill Demonstration Accounts (Fictional Data)
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                  }}
                  className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left hover:border-teal-600 hover:bg-muted/40 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{acc.label}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{acc.note}</p>
                  </div>
                  <KeyRound className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-center text-muted-foreground">
            New patient?{' '}
            <Link to="/register" className="font-semibold text-teal-700 dark:text-teal-400 hover:underline">
              Create your patient profile
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
