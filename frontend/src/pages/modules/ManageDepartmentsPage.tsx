import { useEffect, useState } from 'react';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import type { Department } from '@/types/hms';
import { DepartmentIcon } from '@/components/shared/Common';
import { Badge, Button, Card, Dialog, Input, Label, Textarea } from '@/components/ui/primitives';

export function ManageDepartmentsPage() {
  const { success, error } = useToast();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [form, setForm] = useState({ name: '', description: '', location: '', phone: '', icon: 'Stethoscope', servicesText: '' });

  const load = () => {
    apiRequest<{ data: Department[] }>('/api/departments').then((r) => setDepartments(r.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const handleSave = async () => {
    const payload = {
      name: form.name,
      description: form.description,
      location: form.location,
      phone: form.phone,
      icon: form.icon,
      services: form.servicesText.split(',').map((s) => s.trim()).filter(Boolean),
    };
    try {
      if (editing) {
        await apiRequest(`/api/departments/${editing.id}`, { method: 'PUT', body: payload });
        success('Department Updated', form.name);
      } else {
        await apiRequest('/api/departments', { method: 'POST', body: payload });
        success('Department Created', form.name);
      }
      setOpen(false);
      load();
    } catch (err: any) {
      error('Save failed', err.message);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/departments/${id}`, { method: 'DELETE' });
      success('Department Deactivated');
      load();
    } catch (err: any) {
      error('Cannot delete department', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Department Management</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Configure hospital departments and review doctor assignments.</p>
        </div>
        <Button variant="teal" onClick={() => { setEditing(null); setForm({ name: '', description: '', location: 'Wing A', phone: '', icon: 'Stethoscope', servicesText: '' }); setOpen(true); }}>
          <Plus className="h-4 w-4" /> Add Department
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {departments.map((d) => (
          <Card key={d.id} className="p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary">
                  <DepartmentIcon icon={d.icon} className="h-5 w-5" />
                </div>
                <Badge variant="success">{d.doctorCount} Doctors</Badge>
              </div>
              <h3 className="font-bold text-lg">{d.name}</h3>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-3">{d.description}</p>
              <p className="text-xs text-muted-foreground mt-3">{d.location} {d.phone ? `· ${d.phone}` : ''}</p>
            </div>
            <div className="mt-4 pt-3 border-t flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => {
                setEditing(d);
                setForm({ name: d.name, description: d.description, location: d.location, phone: d.phone, icon: d.icon, servicesText: (d.services || []).join(', ') });
                setOpen(true);
              }}>
                <Edit className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button size="sm" variant="ghost" className="text-red-600" onClick={() => handleDelete(d.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${editing.name}` : 'Create Department'}>
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Department Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Location</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Contact Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Icon Name</Label><Input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="HeartPulse, Brain, Bone..." /></div>
          </div>
          <div className="space-y-1.5"><Label>Description</Label><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Services (comma-separated)</Label><Input value={form.servicesText} onChange={(e) => setForm({ ...form, servicesText: e.target.value })} placeholder="ECG, Echocardiography, Stress Testing" /></div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="teal" onClick={handleSave}>Save Department</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
