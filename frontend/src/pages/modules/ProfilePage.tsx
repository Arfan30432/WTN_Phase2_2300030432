import React, { useState } from 'react';
import { Lock, Save, UserCircle } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Badge, Button, Card, Input, Label } from '@/components/ui/primitives';

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { success, error } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', { method: 'PUT', body: { fullName, phone } });
      await refreshProfile();
      success('Profile Updated', 'Your personal details have been saved.');
    } catch (err: any) {
      error('Update failed', err.message);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
      success('Password Changed', 'Your new password is active immediately.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      error('Password change failed', err.message);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">My Profile</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Manage your personal details and account security.</p>
      </div>

      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b">
          <UserCircle className="h-8 w-8 text-primary" />
          <div>
            <h2 className="font-bold text-lg">{user?.fullName}</h2>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{user?.email}</span>
              <Badge variant="info">{user?.roles.join(', ')}</Badge>
            </div>
          </div>
        </div>

        <form onSubmit={saveProfile} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Full Name</Label><Input value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Phone Number</Label><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          </div>
          <Button type="submit" variant="teal"><Save className="h-4 w-4" /> Save Profile</Button>
        </form>
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-primary" />
          <h2 className="font-bold text-lg">Change Password</h2>
        </div>
        <form onSubmit={changePassword} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Current Password</Label><Input required type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>New Password (min 6 chars)</Label><Input required minLength={6} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
          </div>
          <Button type="submit" variant="outline">Update Password</Button>
        </form>
      </Card>
    </div>
  );
}
