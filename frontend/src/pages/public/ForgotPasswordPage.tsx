import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { Button, Card, Input, Label } from '@/components/ui/primitives';

export function ForgotPasswordPage() {
  const { success, error } = useToast();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [demoHint, setDemoHint] = useState('');

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ demoResetToken?: string; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
        skipAuth: true,
      });
      if (res.demoResetToken) {
        setDemoHint(res.demoResetToken);
        setToken(res.demoResetToken);
      }
      success('Reset Token Created', res.message);
      setStep('reset');
    } catch (err: any) {
      error('Request failed', err.message);
    }
  };

  const completeReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
        skipAuth: true,
      });
      success('Password Reset Complete', 'You can now sign in with your new password.');
    } catch (err: any) {
      error('Reset failed', err.message);
    }
  };

  return (
    <div className="container py-16 max-w-md">
      <Card className="p-8 space-y-5 shadow-card">
        <h1 className="font-display text-2xl font-extrabold">Reset Password</h1>
        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Registered Email</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@medicarehms.demo" />
            </div>
            <Button type="submit" className="w-full">Generate Reset Token</Button>
          </form>
        ) : (
          <form onSubmit={completeReset} className="space-y-4">
            {demoHint && (
              <div className="rounded-xl border border-teal-200 bg-teal-50 dark:bg-teal-950/30 p-3 text-xs">
                <strong>Demo Reset Token:</strong> <code className="break-all">{demoHint}</code>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Reset Token</Label>
              <Input required value={token} onChange={(e) => setToken(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>New Password</Label>
              <Input required type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <Button type="submit" variant="teal" className="w-full">Reset Password</Button>
          </form>
        )}
        <p className="text-xs text-center text-muted-foreground">
          <Link to="/login" className="font-semibold text-primary hover:underline">Back to Login</Link>
        </p>
      </Card>
    </div>
  );
}
