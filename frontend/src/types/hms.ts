export type Role = 'ADMIN' | 'DOCTOR' | 'PATIENT' | 'RECEPTIONIST' | 'BILLING_STAFF';

export interface User {
  id: number;
  email: string;
  fullName: string;
  phone?: string;
  isActive: boolean;
  patientId?: number | null;
  doctorId?: number | null;
  roles: Role[];
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface Department {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  location: string;
  phone: string;
  services: string[];
  doctorCount: number;
  isActive: boolean;
  doctors?: Doctor[];
}

export interface DoctorScheduleDay {
  id?: number;
  dayOfWeek: number;
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
  slotDurationMinutes: number;
}

export interface BlockedDate {
  id: number;
  blockedDate: string;
  reason: string;
}

export interface Doctor {
  id: number;
  doctorCode: string;
  nmcRegNo?: string;
  userId?: number | null;
  fullName: string;
  email: string;
  phone: string;
  qualification: string;
  specialization: string;
  departmentId: number;
  departmentName: string;
  departmentSlug: string;
  experienceYears: number;
  consultationFee: number;
  bio: string;
  languages: string;
  roomNumber: string;
  avatarUrl: string;
  availabilityStatus: 'AVAILABLE' | 'BUSY' | 'ON_LEAVE' | 'OFFLINE';
  rating: number;
  isActive: boolean;
  workingDays?: number[];
  availability?: DoctorScheduleDay[];
  blockedDates?: BlockedDate[];
}

export interface Patient {
  id: number;
  patientCode: string;
  aadhaarId?: string;
  userId?: number | null;
  fullName: string;
  dateOfBirth: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER';
  email: string;
  phone: string;
  address: string;
  city?: string;
  state?: string;
  pinCode?: string;
  bloodGroup: string;
  insuranceScheme?: string;
  allergies: string;
  medicalNotes: string;
  isActive: boolean;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  createdAt: string;
}

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED';

export interface Appointment {
  id: number;
  appointmentCode: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  patientEmail: string;
  doctorId: number;
  doctorName: string;
  departmentId: number;
  departmentName: string;
  consultationFee: number;
  appointmentDate: string;
  timeSlot: string;
  status: AppointmentStatus;
  reason: string;
  notes: string;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  action: string;
  changedByName: string;
  snapshot?: Record<string, unknown> | null;
  createdAt: string;
}

export interface MedicalRecord {
  id: number;
  recordCode: string;
  patientId: number;
  patientName: string;
  doctorId: number;
  doctorName: string;
  appointmentId?: number | null;
  consultationDate: string;
  symptoms: string;
  diagnosis: string;
  treatment: string;
  allergies: string;
  vitals: Record<string, string>;
  doctorNotes: string;
  auditTrail: AuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionMedicine {
  id?: number;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration: string;
  notes?: string;
}

export interface Prescription {
  id: number;
  prescriptionCode: string;
  medicalRecordId?: number | null;
  patientId: number;
  patientName: string;
  patientCode: string;
  patientAadhaarId?: string;
  doctorId: number;
  doctorName: string;
  doctorNmcRegNo?: string;
  doctorQualification: string;
  departmentName: string;
  appointmentId?: number | null;
  consultationDate: string;
  diagnosis: string;
  instructions: string;
  precautions: string;
  medicines: PrescriptionMedicine[];
  auditTrail: AuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceItem {
  id?: number;
  category: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
}

export interface Payment {
  id: number;
  transactionId: string;
  invoiceId: number;
  invoiceCode: string;
  patientId: number;
  patientName: string;
  amount: number;
  paymentMethod: 'UPI' | 'CASH' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'NET_BANKING' | 'AYUSHMAN_PMJAY' | 'INSURANCE_TPA';
  status: 'PAID' | 'PENDING' | 'FAILED' | 'PARTIALLY_PAID';
  referenceLast4: string;
  gatewayNote: string;
  paidAt: string;
}

export interface Invoice {
  id: number;
  invoiceCode: string;
  patientId: number;
  patientName: string;
  patientCode: string;
  patientEmail: string;
  appointmentId?: number | null;
  doctorId?: number | null;
  doctorName: string;
  subtotal: number;
  discount: number;
  cgst?: number;
  sgst?: number;
  tax: number;
  gstin?: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  status: 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'FAILED';
  dueDate: string;
  notes: string;
  items: InvoiceItem[];
  payments: Payment[];
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  userId?: number | null;
  type: string;
  title: string;
  message: string;
  channel: string;
  isRead: boolean;
  deliveryStatus: string;
  createdAt: string;
}

export interface SystemHealth {
  status: string;
  gateway: string;
  port: number;
  timestamp: string;
  services: Array<{
    name: string;
    port: number;
    status: 'UP' | 'DEGRADED' | 'DOWN';
    latencyMs: number | null;
    responsibilities: string;
  }>;
}

export interface ApiListResponse<T> {
  data: T[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
