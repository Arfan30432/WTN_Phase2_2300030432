import React, { useState } from 'react';
import { Clock, HeartPulse, Mail, MapPin, PhoneCall, Send } from 'lucide-react';
import { Badge, Button, Card, Input, Label, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/context/ToastContext';

export function ContactPage() {
  const { success } = useToast();
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    success('Message Received', 'Our hospital reception desk will respond shortly (demo mode).');
    setForm({ name: '', email: '', phone: '', message: '' });
  };

  return (
    <div className="container py-12 space-y-10">
      <div>
        <Badge variant="info" className="mb-2">Get In Touch</Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">Contact MediCare HMS</h1>
        <p className="text-muted-foreground mt-1">We are available 24/7 for emergency support and Mon–Sat for outpatient scheduling.</p>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-3 p-6 sm:p-8">
          <h2 className="text-xl font-bold mb-5">Send an Inquiry</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" />
              </div>
              <div className="space-y-1.5">
                <Label>Email Address</Label>
                <Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Phone Number</Label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98450 00000" />
            </div>
            <div className="space-y-1.5">
              <Label>Message</Label>
              <Textarea required rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="How can our care team assist you?" />
            </div>
            <Button type="submit" variant="teal" size="lg"><Send className="h-4 w-4" /> Send Message</Button>
          </form>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          {[
            { icon: MapPin, title: 'Hospital Address', text: '42, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038, India' },
            { icon: HeartPulse, title: '24×7 Emergency Helpline', text: '108 / 112 · +91 80 4567 8108' },
            { icon: PhoneCall, title: 'OPD Appointment Desk', text: '+91 80 4567 8000' },
            { icon: Mail, title: 'Email Support', text: 'care@medicarehms.demo' },
            { icon: Clock, title: 'Working Hours', text: 'OPD: Mon–Sat, 9:00 AM – 8:00 PM IST · Emergency: 24×7' },
          ].map((item) => (
            <Card key={item.title} className="p-4 flex items-start gap-3.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary shrink-0">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">{item.title}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{item.text}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden h-[360px]">
        <iframe
          title="MediCare India HMS Location Map"
          src="https://www.openstreetmap.org/export/embed.html?bbox=77.625%2C12.960%2C77.655%2C12.985&layer=mapnik&marker=12.9716%2C77.6412"
          className="w-full h-full border-0"
          loading="lazy"
        />
      </Card>
    </div>
  );
}
