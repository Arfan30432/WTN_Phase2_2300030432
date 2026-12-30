import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { MediCareLogo } from '@/components/shared/Common';
import { Button, Card, Input, Label, Select, Textarea } from '@/components/ui/primitives';

export function RegisterPage() {
  const { register } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    dateOfBirth: '1996-01-15',
    gender: 'FEMALE',
    email: '',
    phone: '',
    aadhaarId: '',
    bloodGroup: 'O+',
    address: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    pinCode: '560038',
    insuranceScheme: 'Self-Pay',
    emergencyContactName: '',
    emergencyContactPhone: '',
    password: '',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(form);
      success('Registration Successful', 'Your unique Patient ID has been generated.');
      navigate('/dashboard/patient');
    } catch (err: any) {
      error('Registration Failed', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-12 max-w-3xl">
      <Card className="p-7 sm:p-9 shadow-card">
        <div className="mb-6">
          <MediCareLogo />
          <h1 className="font-display text-2xl font-extrabold mt-5">Patient Registration</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Register once to book appointments, access prescriptions, and view invoices online.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Full Name *</Label>
              <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Jane Doe" />
            </div>
            <div className="space-y-1.5">
              <Label>Email Address *</Label>
              <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="jane@example.com" />
            </div>
            <div className="space-y-1.5">
              <Label>Mobile Number (India) *</Label>
              <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98450 00000" />
            </div>
            <div className="space-y-1.5">
              <Label>Aadhaar ID (Optional · 12 digits)</Label>
              <Input maxLength={14} value={form.aadhaarId} onChange={(e) => setForm({ ...form, aadhaarId: e.target.value })} placeholder="XXXX XXXX XXXX" />
            </div>
            <div className="space-y-1.5">
              <Label>Date of Birth *</Label>
              <Input required type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Gender *</Label>
              <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Blood Group</Label>
              <Select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Home Address</Label>
            <Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Street, city, postal code" />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Bengaluru" />
            </div>
            <div className="space-y-1.5">
              <Label>State</Label>
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Karnataka" />
            </div>
            <div className="space-y-1.5">
              <Label>PIN Code</Label>
              <Input maxLength={6} value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} placeholder="560038" />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Insurance / PM-JAY Scheme</Label>
              <Input value={form.insuranceScheme} onChange={(e) => setForm({ ...form, insuranceScheme: e.target.value })} placeholder="Self-Pay / Ayushman PM-JAY / CGHS" />
            </div>
            <div className="space-y-1.5">
              <Label>Emergency Contact Name</Label>
              <Input value={form.emergencyContactName} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} placeholder="Contact person name" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Emergency Contact Phone</Label>
            <Input value={form.emergencyContactPhone} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} placeholder="+91 98450 11111" />
          </div>

          <div className="space-y-1.5">
            <Label>Password * (min 6 characters)</Label>
            <Input required type="password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Create a secure password" />
          </div>

          <Button type="submit" variant="teal" size="lg" className="w-full" disabled={loading}>
            <UserPlus className="h-4 w-4" /> {loading ? 'Creating Account...' : 'Create Patient Account'}
          </Button>
        </form>

        <p className="text-xs text-center text-muted-foreground mt-6">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">Sign in here</Link>
        </p>
      </Card>
    </div>
  );
}
