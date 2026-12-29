import { getAuthDb, assignRole, writeAudit } from '../backend/services/auth-service/db.mjs';
import { getPatientDb } from '../backend/services/patient-service/db.mjs';
import { getDoctorDb } from '../backend/services/doctor-service/db.mjs';
import { getAppointmentDb } from '../backend/services/appointment-service/db.mjs';
import { getMedicalRecordDb } from '../backend/services/medical-record-service/db.mjs';
import { getBillingDb, recalculateInvoice } from '../backend/services/billing-service/db.mjs';
import { getNotificationDb } from '../backend/services/notification-service/db.mjs';
import { hashPassword, generateCode, generateTransactionId } from '../backend/shared/crypto.mjs';
import { addDaysDateString, nowIso, todayDateString } from '../backend/shared/db.mjs';
import { ROLES } from '../backend/shared/env.mjs';

const authDb = getAuthDb();
const patientDb = getPatientDb();
const doctorDb = getDoctorDb();
const aptDb = getAppointmentDb();
const emrDb = getMedicalRecordDb();
const billDb = getBillingDb();
const notifDb = getNotificationDb();

const existingUsers = authDb.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
if (existingUsers > 0 && !process.argv.includes('--force')) {
  console.log('[seed] Databases already contain data. Skipping (pass --force to reset/reseed).');
  process.exit(0);
}

if (process.argv.includes('--force')) {
  console.log('[seed] Clearing existing tables for clean Indian HMS reseed...');
  for (const [db, tables] of [
    [authDb, ['audit_logs', 'password_resets', 'refresh_tokens', 'user_roles', 'users']],
    [patientDb, ['patient_emergency_contacts', 'patients']],
    [doctorDb, ['doctor_blocked_dates', 'doctor_availability', 'doctor_departments', 'doctors', 'departments']],
    [aptDb, ['appointment_slots', 'appointments']],
    [emrDb, ['record_audit_logs', 'prescription_medicines', 'prescriptions', 'consultations', 'medical_records']],
    [billDb, ['payments', 'invoice_items', 'invoices']],
    [notifDb, ['notifications']],
  ]) {
    for (const t of tables) db.exec(`DELETE FROM ${t};`);
    try { db.exec('DELETE FROM sqlite_sequence;'); } catch {}
  }
}

const ts = nowIso();
const today = todayDateString();

// 1. 10 Hospital Departments (Indian Hospital Wing Layout & Bengaluru STD +91-80)
const departments = [
  ['Cardiology', 'cardiology', 'Comprehensive cardiac care including ECG, 2D Echo, TMT, interventional cardiology, and preventive heart screening.', 'HeartPulse', 'Block A, Floor 2', '+91-80-4567-8101', ['ECG & TMT Stress Test', '2D Echocardiography', 'Heart Failure Clinic', 'Preventive Cardiac Package']],
  ['Neurology', 'neurology', 'Advanced diagnosis and care for brain, spine, stroke, epilepsy, migraine, and peripheral nerve disorders.', 'Brain', 'Block B, Floor 3', '+91-80-4567-8102', ['EEG & NCV Studies', 'Stroke Rehabilitation', 'Migraine Clinic', 'Neuromuscular Care']],
  ['Orthopedics', 'orthopedics', 'Bone, joint replacement, sports injury, accident trauma, and physiotherapy rehabilitation programs.', 'Bone', 'Block A, Floor 1', '+91-80-4567-8103', ['Knee & Hip Replacement', 'Arthroscopy & Sports Care', 'Fracture Trauma Unit', 'Spine Orthopedics']],
  ['Dermatology', 'dermatology', 'Clinical skin, hair, and nail care covering allergies, eczema, psoriasis, vitiligo, and dermatoscopy.', 'Sparkles', 'Block C, Floor 2', '+91-80-4567-8104', ['Skin Allergy Testing', 'Acne & Eczema Care', 'Hair & Scalp Clinic', 'Dermatoscopy']],
  ['Pediatrics', 'pediatrics', 'Child-friendly care for newborns, infants, and adolescents including UIP & IAP immunization schedules.', 'Baby', 'Block C, Floor 1', '+91-80-4567-8105', ['Newborn & NICU Care', 'Immunization Clinic', 'Growth & Milestone Check', 'Adolescent Health']],
  ['General Medicine', 'general-medicine', 'Primary internal medicine consultations for fevers, diabetes, hypertension, thyroid, and master health checkups.', 'Stethoscope', 'OPD Ground Floor', '+91-80-4567-8106', ['Master Health Checkup', 'Diabetes & Thyroid Clinic', 'Hypertension Care', 'Viral & Tropical Fever Care']],
  ['Dentistry', 'dentistry', 'Modern restorative, endodontic, pediatric, and preventive dental care with digital RVG X-ray imaging.', 'Smile', 'Block D, Floor 1', '+91-80-4567-8107', ['Digital Dental X-Ray (RVG)', 'Painless Root Canal', 'Orthodontics & Braces', 'Scaling & Polishing']],
  ['Gynecology', 'gynecology', 'Comprehensive women’s healthcare including antenatal/prenatal care, PCOS clinic, and minimally invasive care.', 'HeartHandshake', 'Block B, Floor 2', '+91-80-4567-8108', ['Antenatal Consultations', 'PCOS & Hormonal Care', 'Cervical Screening', 'Postnatal Wellness']],
  ['Ophthalmology', 'ophthalmology', 'Precision eye exams, phaco cataract evaluation, glaucoma screening, diabetic retinopathy, and LASIK counseling.', 'Eye', 'Block D, Floor 2', '+91-80-4567-8109', ['Refraction & Eye Exam', 'Cataract Screening', 'Glaucoma Monitoring', 'Retinal Fundus Imaging']],
  ['ENT', 'ent', 'Specialized ear, nose, throat, sinus endoscopy, audiometry, allergy rhinitis, and vertigo management.', 'Ear', 'Block C, Floor 3', '+91-80-4567-8110', ['Pure Tone Audiometry', 'Sinus Endoscopy', 'Allergic Rhinitis Clinic', 'Voice & Throat Care']],
];

const deptIds = {};
const insDept = doctorDb.prepare(
  'INSERT INTO departments (name, slug, description, icon, location, phone, services_json, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)'
);
for (const [name, slug, desc, icon, loc, phone, services] of departments) {
  const info = insDept.run(name, slug, desc, icon, loc, phone, JSON.stringify(services), ts, ts);
  deptIds[name] = Number(info.lastInsertRowid);
}

// 2. 10 Indian Doctors with NMC / State Medical Council Registration Numbers & INR Consultation Fees
const doctorsData = [
  ['Dr. Arjun Mehta', 'KMC-48219', 'dr.arjun.mehta@medicarehms.demo', '+91-98450-11001', 'MBBS, MD, DM (Cardiology)', 'Interventional Cardiology', 'Cardiology', 15, 1000, 'Senior Consultant Cardiologist specializing in preventive heart care, arrhythmias, coronary angiography, and 2D Echo.', 'English, Hindi, Kannada', 'A-204', 4.9],
  ['Dr. Meenakshi Iyer', 'TNMC-72310', 'dr.meenakshi.iyer@medicarehms.demo', '+91-98450-11002', 'MBBS, MD, DM (Neurology)', 'Clinical Neurology', 'Neurology', 12, 950, 'Specializes in migraine disorders, stroke thrombolysis follow-up, epilepsy management, and nerve conduction studies.', 'English, Tamil, Hindi', 'B-312', 4.8],
  ['Dr. Vikramaditya Rao', 'KMC-51804', 'dr.vikram.rao@medicarehms.demo', '+91-98450-11003', 'MBBS, MS (Ortho), DNB', 'Joint Replacement & Sports Injury', 'Orthopedics', 14, 900, 'Experienced in knee/hip replacement, arthroscopic ligament reconstruction, trauma care, and rehabilitation.', 'English, Kannada, Telugu, Hindi', 'A-118', 4.9],
  ['Dr. Priya Nair', 'TCMC-39102', 'dr.priya.nair@medicarehms.demo', '+91-98450-11004', 'MBBS, MD (Dermatology)', 'Clinical Dermatology & Cosmetology', 'Dermatology', 9, 700, 'Evidence-based management for eczema, psoriasis, fungal infections, acne, hair fall, and skin allergy testing.', 'English, Malayalam, Hindi', 'C-205', 4.8],
  ['Dr. Siddharth Kulkarni', 'MMC-61205', 'dr.siddharth.kulkarni@medicarehms.demo', '+91-98450-11005', 'MBBS, MD (Pediatrics), DCH', 'Pediatric & Adolescent Care', 'Pediatrics', 11, 650, 'Trusted pediatrician focused on newborn care, IAP/UIP vaccinations, asthma, and developmental milestone tracking.', 'English, Marathi, Hindi', 'C-109', 4.9],
  ['Dr. Anjali Chatterjee', 'WBMC-44780', 'dr.anjali.chatterjee@medicarehms.demo', '+91-98450-11006', 'MBBS, MD (General Medicine)', 'Internal Medicine & Diabetology', 'General Medicine', 13, 550, 'Primary care physician managing diabetes, hypertension, thyroid disorders, seasonal fevers, and preventive health.', 'English, Bengali, Hindi', 'M-102', 4.7],
  ['Dr. Rohan Deshmukh', 'MDC-28914', 'dr.rohan.deshmukh@medicarehms.demo', '+91-98450-11007', 'BDS, MDS (Endodontics)', 'Conservative Dentistry', 'Dentistry', 10, 600, 'Specialist in painless single-sitting root canal treatment, digital RVG diagnostics, crowns, and scaling.', 'English, Marathi, Hindi', 'D-104', 4.8],
  ['Dr. Kavita Sharma', 'DMC-50321', 'dr.kavita.sharma@medicarehms.demo', '+91-98450-11008', 'MBBS, MS (OBG), DGO', 'Obstetrics & Gynecology', 'Gynecology', 16, 850, 'Women’s health specialist focused on high-risk antenatal care, PCOS management, and preventive gynecology.', 'English, Hindi, Punjabi', 'B-210', 4.9],
  ['Dr. Karthik Reddy', 'TSMC-63490', 'dr.karthik.reddy@medicarehms.demo', '+91-98450-11009', 'MBBS, MS (Ophthalmology)', 'Cataract & Retina Care', 'Ophthalmology', 11, 750, 'Focused on phaco cataract evaluation, diabetic retinopathy screening, glaucoma control, and computer vision syndrome.', 'English, Telugu, Hindi', 'D-211', 4.8],
  ['Dr. Farhan Siddiqui', 'UPMC-58712', 'dr.farhan.siddiqui@medicarehms.demo', '+91-98450-11010', 'MBBS, MS (ENT)', 'Rhinology & Audiology', 'ENT', 8, 650, 'Treats chronic sinusitis, allergic rhinitis, tonsillitis, vertigo, tinnitus, and hearing impairment.', 'English, Hindi, Urdu', 'C-308', 4.7],
];

const insDoc = doctorDb.prepare(
  `INSERT INTO doctors (doctor_code, nmc_reg_no, user_id, full_name, email, phone, qualification, specialization, department_id, experience_years, consultation_fee, bio, languages, room_number, avatar_url, availability_status, is_active, rating, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'AVAILABLE', 1, ?, ?, ?)`
);
const insDocDept = doctorDb.prepare('INSERT OR IGNORE INTO doctor_departments (doctor_id, department_id, is_primary) VALUES (?, ?, 1)');
const insAvail = doctorDb.prepare(
  `INSERT INTO doctor_availability (doctor_id, day_of_week, is_working, start_time, end_time, break_start, break_end, slot_duration_minutes, updated_at)
   VALUES (?, ?, ?, '09:30', '17:30', '13:00', '14:00', 30, ?)`
);
const insUser = authDb.prepare(
  `INSERT INTO users (email, password_hash, full_name, phone, is_active, patient_id, doctor_id, created_at, updated_at)
   VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
);

const doctorHash = hashPassword('Doctor@123');
const doctorList = [];

for (let i = 0; i < doctorsData.length; i++) {
  const [fullName, nmcReg, email, phone, qual, spec, deptName, exp, fee, bio, langs, room, rating] = doctorsData[i];
  const deptId = deptIds[deptName];
  const docCode = generateCode('DOC', i + 1, 4);
  const info = insDoc.run(docCode, nmcReg, null, fullName, email, phone, qual, spec, deptId, exp, fee, bio, langs, room, rating, ts, ts);
  const docId = Number(info.lastInsertRowid);
  insDocDept.run(docId, deptId);
  for (let d = 0; d <= 6; d++) {
    insAvail.run(docId, d, d === 0 ? 0 : 1, ts);
  }
  const uInfo = insUser.run(email, doctorHash, fullName, phone, null, docId, ts, ts);
  const userId = Number(uInfo.lastInsertRowid);
  assignRole(authDb, userId, ROLES.DOCTOR);
  doctorDb.prepare('UPDATE doctors SET user_id = ? WHERE id = ?').run(userId, docId);
  doctorList.push({ id: docId, userId, fullName, nmcReg, email, qual, deptId, deptName, fee });
}

// 3. 20 Fictional Indian Patients (with 12-digit demo Aadhaar IDs, Indian cities/states, PIN codes & Insurance/PM-JAY)
const patientsData = [
  ['Ananya Sharma', '2345 6789 0123', '1994-05-14', 'FEMALE', 'ananya.sharma@medicarehms.demo', '+91-98451-20001', '14, 12th Main Road, Indiranagar', 'Bengaluru', 'Karnataka', '560038', 'O+', 'Star Health TPA', 'Penicillin', 'Rohan Sharma', '+91-98451-30001', 'Spouse'],
  ['Rajesh Gupta', '3456 7890 1234', '1982-11-03', 'MALE', 'rajesh.gupta@medicarehms.demo', '+91-98201-20002', 'B-402, Sea View Residency, Bandra West', 'Mumbai', 'Maharashtra', '400050', 'A+', 'Self-Pay', 'None known', 'Sunita Gupta', '+91-98201-30002', 'Wife'],
  ['Lakshmi Subramanian', '4567 8901 2345', '1990-02-22', 'FEMALE', 'lakshmi.s@medicarehms.demo', '+91-98401-20003', '27, TTK Road, Alwarpet', 'Chennai', 'Tamil Nadu', '600018', 'B+', 'CGHS', 'Sulfa drugs', 'Karthik Subramanian', '+91-98401-30003', 'Brother'],
  ['Mohammad Irfan', '5678 9012 3456', '1975-08-19', 'MALE', 'mohammad.irfan@medicarehms.demo', '+91-98490-20004', '8-2-293, Banjara Hills Road 12', 'Hyderabad', 'Telangana', '500034', 'O-', 'Ayushman Bharat PM-JAY', 'None known', 'Sana Irfan', '+91-98490-30004', 'Spouse'],
  ['Aisha Patel', '6789 0123 4567', '1998-12-07', 'FEMALE', 'aisha.patel@medicarehms.demo', '+91-98250-20005', '19, Satellite Road, Prahlad Nagar', 'Ahmedabad', 'Gujarat', '380015', 'AB+', 'ICICI Lombard TPA', 'Aspirin', 'Vikram Patel', '+91-98250-30005', 'Father'],
  ['Aarav Nair', '7890 1234 5678', '2016-03-30', 'MALE', 'aarav.nair@medicarehms.demo', '+91-98470-20006', '55, Panampilly Nagar', 'Kochi', 'Kerala', '682036', 'A+', 'Self-Pay', 'Peanuts', 'Divya Nair', '+91-98470-30006', 'Mother'],
  ['Neha Malhotra', '8901 2345 6789', '1987-07-11', 'FEMALE', 'neha.malhotra@medicarehms.demo', '+91-98110-20007', 'C-18, Greater Kailash II', 'New Delhi', 'Delhi', '110048', 'O+', 'Max Bupa TPA', 'None known', 'Amit Malhotra', '+91-98110-30007', 'Husband'],
  ['Suresh Joshi', '9012 3456 7890', '1969-09-25', 'MALE', 'suresh.joshi@medicarehms.demo', '+91-98220-20008', '302, Prabhat Road, Deccan Gymkhana', 'Pune', 'Maharashtra', '411004', 'B-', 'Ayushman Bharat PM-JAY', 'Latex', 'Meera Joshi', '+91-98220-30008', 'Daughter'],
  ['Zoya Khan', '2134 5678 9012', '1992-04-04', 'FEMALE', 'zoya.khan@medicarehms.demo', '+91-98390-20009', '12, Gomti Nagar Extension', 'Lucknow', 'Uttar Pradesh', '226010', 'A+', 'Self-Pay', 'None known', 'Salman Khan', '+91-98390-30009', 'Husband'],
  ['Harpreet Singh', '3245 6789 0123', '1985-01-16', 'MALE', 'harpreet.singh@medicarehms.demo', '+91-98140-20010', 'House 214, Sector 17-C', 'Chandigarh', 'Chandigarh', '160017', 'O+', 'HDFC Ergo TPA', 'Ibuprofen', 'Simran Kaur', '+91-98140-30010', 'Sister'],
  ['Ritu Banerjee', '4356 7890 1234', '2001-06-28', 'FEMALE', 'ritu.banerjee@medicarehms.demo', '+91-98300-20011', '63, Southern Avenue, Ballygunge', 'Kolkata', 'West Bengal', '700029', 'B+', 'Self-Pay', 'None known', 'Subir Banerjee', '+91-98300-30011', 'Father'],
  ['Venkatesh Rao', '5467 8901 2345', '1958-10-09', 'MALE', 'venkatesh.rao@medicarehms.demo', '+91-98452-20012', '41, Jayanagar 4th Block', 'Bengaluru', 'Karnataka', '560011', 'AB-', 'CGHS', 'None known', 'Padma Rao', '+91-98452-30012', 'Spouse'],
  ['Shruti Agarwal', '6578 9012 3456', '1996-08-03', 'FEMALE', 'shruti.agarwal@medicarehms.demo', '+91-98290-20013', '27, Malviya Nagar', 'Jaipur', 'Rajasthan', '302017', 'O+', 'Self-Pay', 'Dust mites', 'Manoj Agarwal', '+91-98290-30013', 'Father'],
  ['Kabir Verma', '7689 0123 4567', '2012-11-18', 'MALE', 'kabir.verma@medicarehms.demo', '+91-98180-20014', 'D-56, DLF Phase 2', 'Gurugram', 'Haryana', '122002', 'A-', 'Care Health TPA', 'None known', 'Ritika Verma', '+91-98180-30014', 'Mother'],
  ['Deepika Menon', '8790 1234 5678', '1989-03-12', 'FEMALE', 'deepika.menon@medicarehms.demo', '+91-98453-20015', '88, Koramangala 6th Block', 'Bengaluru', 'Karnataka', '560095', 'O+', 'Self-Pay', 'Shellfish', 'Arvind Menon', '+91-98453-30015', 'Brother'],
  ['Prakash Tiwari', '9801 2345 6789', '1978-12-21', 'MALE', 'prakash.tiwari@medicarehms.demo', '+91-98260-20016', '15, Vijay Nagar', 'Indore', 'Madhya Pradesh', '452010', 'A+', 'Ayushman Bharat PM-JAY', 'None known', 'Kavita Tiwari', '+91-98260-30016', 'Wife'],
  ['Tanvi Desai', '2468 1357 9024', '1993-09-02', 'FEMALE', 'tanvi.desai@medicarehms.demo', '+91-98240-20017', '72, Vesu Main Road', 'Surat', 'Gujarat', '395007', 'B+', 'Self-Pay', 'Pollen', 'Nitin Desai', '+91-98240-30017', 'Father'],
  ['Ramesh Shetty', '3579 2468 0135', '1965-05-06', 'MALE', 'ramesh.shetty@medicarehms.demo', '+91-98454-20018', '29, Whitefield Main Road', 'Bengaluru', 'Karnataka', '560066', 'O+', 'Star Health TPA', 'None known', 'Shobha Shetty', '+91-98454-30018', 'Spouse'],
  ['Ishita Sen', '4680 3579 1246', '2000-01-27', 'FEMALE', 'ishita.sen@medicarehms.demo', '+91-98301-20019', '118, Salt Lake Sector V', 'Kolkata', 'West Bengal', '700091', 'AB+', 'Self-Pay', 'None known', 'Debashish Sen', '+91-98301-30019', 'Father'],
  ['Nikhil Kamath', '5791 4680 2357', '1981-07-30', 'MALE', 'nikhil.kamath@medicarehms.demo', '+91-98455-20020', '204, HSR Layout Sector 2', 'Bengaluru', 'Karnataka', '560102', 'A+', 'ICICI Lombard TPA', 'Codeine', 'Nandini Kamath', '+91-98455-30020', 'Wife'],
];

const insPat = patientDb.prepare(
  `INSERT INTO patients (patient_code, aadhaar_id, user_id, full_name, date_of_birth, gender, email, phone, address, city, state, pin_code, blood_group, insurance_scheme, allergies, medical_notes, is_active, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
);
const insEc = patientDb.prepare(
  'INSERT INTO patient_emergency_contacts (patient_id, contact_name, contact_phone, relationship, updated_at) VALUES (?, ?, ?, ?, ?)'
);

const patientHash = hashPassword('Patient@123');
const patientList = [];
for (let i = 0; i < patientsData.length; i++) {
  const [name, aadhaarId, dob, gender, email, phone, addr, city, state, pin, bg, insurance, allergies, ecName, ecPhone, ecRel] = patientsData[i];
  const patCode = generateCode('PAT', i + 1, 5);
  const createdMonth = new Date();
  createdMonth.setMonth(createdMonth.getMonth() - (i % 5));
  const createdIso = createdMonth.toISOString();

  const pInfo = insPat.run(patCode, aadhaarId, null, name, dob, gender, email, phone, addr, city, state, pin, bg, insurance, allergies, 'Fictional Indian demonstration patient record.', createdIso, ts);
  const patId = Number(pInfo.lastInsertRowid);
  insEc.run(patId, ecName, ecPhone, ecRel, ts);

  let userId = null;
  if (i < 5) {
    const uInfo = insUser.run(email, patientHash, name, phone, patId, null, createdIso, ts);
    userId = Number(uInfo.lastInsertRowid);
    assignRole(authDb, userId, ROLES.PATIENT);
    patientDb.prepare('UPDATE patients SET user_id = ? WHERE id = ?').run(userId, patId);
  }
  patientList.push({ id: patId, userId, code: patCode, aadhaarId, fullName: name, email });
}

// 4. Staff Demo Accounts (same convenient demo login emails & passwords, Indian staff names)
const adminId = Number(insUser.run('admin@medicarehms.demo', hashPassword('Admin@123'), 'Dr. Rajeshwari Kulkarni (Admin)', '+91-80-4567-8001', null, null, ts, ts).lastInsertRowid);
assignRole(authDb, adminId, ROLES.ADMIN);

const recId = Number(insUser.run('reception@medicarehms.demo', hashPassword('Staff@123'), 'Pooja Deshmukh', '+91-80-4567-8002', null, null, ts, ts).lastInsertRowid);
assignRole(authDb, recId, ROLES.RECEPTIONIST);

const billId = Number(insUser.run('billing@medicarehms.demo', hashPassword('Billing@123'), 'Sandeep Verma', '+91-80-4567-8003', null, null, ts, ts).lastInsertRowid);
assignRole(authDb, billId, ROLES.BILLING_STAFF);

// 5. 15 Sample Appointments
const aptSeeds = [
  [0, 0, addDaysDateString(-14), '10:00', 'COMPLETED', 'Routine cardiac wellness checkup & ECG'],
  [1, 1, addDaysDateString(-12), '10:30', 'COMPLETED', 'Recurring migraine & headache evaluation'],
  [2, 2, addDaysDateString(-10), '11:00', 'COMPLETED', 'Right knee pain & physiotherapy review'],
  [3, 3, addDaysDateString(-9), '14:30', 'COMPLETED', 'Seasonal eczema flare-up consultation'],
  [4, 4, addDaysDateString(-8), '15:00', 'COMPLETED', 'Pediatric growth check & immunization review'],
  [5, 5, addDaysDateString(-7), '09:30', 'COMPLETED', 'Blood pressure & HbA1c diabetes review'],
  [6, 6, addDaysDateString(-6), '10:00', 'COMPLETED', 'Dental scaling and molar sensitivity check'],
  [7, 7, addDaysDateString(-5), '11:30', 'COMPLETED', 'Annual women’s wellness consultation'],
  [8, 8, addDaysDateString(-4), '14:30', 'COMPLETED', 'Computer vision & refraction eye test'],
  [9, 9, addDaysDateString(-2), '15:30', 'COMPLETED', 'Chronic sinusitis & allergy assessment'],
  [0, 0, today, '10:00', 'CHECKED_IN', 'Follow-up after ECG & lipid panel'],
  [10, 0, today, '11:00', 'CONFIRMED', 'Mild palpitations consultation'],
  [11, 5, today, '14:30', 'PENDING', 'Master health checkup lab review'],
  [12, 1, addDaysDateString(2), '10:30', 'CONFIRMED', 'Neurological headache follow-up'],
  [13, 3, addDaysDateString(3), '16:00', 'CANCELLED', 'Rescheduled due to outstation travel'],
];

const insApt = aptDb.prepare(
  `INSERT INTO appointments (
    appointment_code, patient_id, patient_name, patient_code, patient_email,
    doctor_id, doctor_name, department_id, department_name, consultation_fee,
    appointment_date, time_slot, status, reason, notes, booked_by_user_id, booked_by_role, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEPTIONIST', ?, ?)`
);
const insSlot = aptDb.prepare(
  'INSERT INTO appointment_slots (doctor_id, appointment_date, time_slot, appointment_id, created_at) VALUES (?, ?, ?, ?, ?)'
);

const aptList = [];
for (let i = 0; i < aptSeeds.length; i++) {
  const [pIdx, dIdx, date, slot, status, reason] = aptSeeds[i];
  const pat = patientList[pIdx];
  const doc = doctorList[dIdx];
  const code = generateCode('APT', i + 1, 5);
  const info = insApt.run(code, pat.id, pat.fullName, pat.code, pat.email, doc.id, doc.fullName, doc.deptId, doc.deptName, doc.fee, date, slot, status, reason, 'Sample OPD demonstration booking', recId, ts, ts);
  const aptId = Number(info.lastInsertRowid);
  if (status !== 'CANCELLED') {
    insSlot.run(doc.id, date, slot, aptId, ts);
  }
  aptList.push({ id: aptId, code, pat, doc, date, slot, status });
}

// 6. 10 EMR Records & 10 Prescriptions (Indian medicines / generics + NMC Reg. No. + Aadhaar ID)
const clinicalSeeds = [
  ['Mild fatigue and occasional chest fluttering', 'Sinus Arrhythmia (Benign)', 'Reassurance, hydration, salt/electrolyte balance, repeat ECG in 1 month', 'BP 118/76 mmHg · HR 74 bpm', [['Tab. Ecosprin 75 (Aspirin - demo)', '75 mg', 'Once daily after lunch', '30 days'], ['Cap. Omega-3 (Fish Oil)', '1000 mg', 'Once daily after dinner', '30 days']]],
  ['Throbbing unilateral headache with photophobia', 'Episodic Migraine without Aura', 'Abortive therapy, regular sleep cycle, reduce screen glare', 'BP 122/78 mmHg · Temp 98.4°F', [['Tab. Naxdom 500 (Naproxen + Domperidone)', '500 mg', 'SOS at headache onset', '10 tablets'], ['Tab. Pan-D (Pantoprazole + Domperidone)', '40 mg', 'Before breakfast if acidity', '5 days']]],
  ['Medial right knee soreness after morning walk', 'Patellofemoral Pain Syndrome', 'Rest, ice pack, quadriceps strengthening physiotherapy', 'BP 120/80 mmHg · SpO2 99%', [['Tab. Zerodol-P (Aceclofenac + Paracetamol)', '1 tab', 'Twice daily after meal', '5 days'], ['Volini Gel (Diclofenac 1%)', 'Topical', 'Apply gently 3x daily', '14 days']]],
  ['Dry itchy patches on forearms', 'Atopic Dermatitis (Mild)', 'Moisturizing ceramide cream + short soothing regimen', 'BP 116/74 mmHg', [['Tab. Cetzine 10 (Cetirizine)', '10 mg', 'Once daily at bedtime', '7 days'], ['Mometasone Cream 0.1%', 'Topical', 'Thin layer once daily', '10 days']]],
  ['Mild seasonal cold and dry cough', 'Mild Viral URI (Normal Growth)', 'Warm fluids, steam inhalation, routine IAP vaccination current', 'Temp 98.8°F · SpO2 99%', [['Tab. Dolo 650 (Paracetamol)', '650 mg', 'SOS for fever (max 3/day)', '5 days'], ['Nasoclear Saline Nasal Drops', '0.65%', '2 drops each nostril TID', '7 days']]],
  ['Elevated morning BP readings at home', 'Stage 1 Essential Hypertension', 'Low-sodium diet, 30-min brisk walk, home BP log', 'BP 138/88 mmHg · HR 70 bpm', [['Tab. Telma 40 (Telmisartan)', '40 mg', 'Once daily in morning', '30 days']]],
  ['Cold sensitivity in lower right molar', 'Early Enamel Erosion & Gingivitis', 'Soft-bristle brushing, desensitizing paste, warm saline rinse', 'Pain score 3/10', [['Sensodyne Repair Paste', 'Topical', 'Brush twice daily', '30 days'], ['Hexidine Mouthwash (Chlorhexidine 0.2%)', '10 ml', 'Rinse nightly after brushing', '7 days']]],
  ['Tiredness and mild pallor', 'Mild Iron Deficiency Anemia', 'Iron-rich Indian diet (ragi, spinach, jaggery) + oral iron', 'BP 114/72 mmHg · Hb 10.6 g/dL', [['Tab. Autrin / Orofer XT (Iron + Folic Acid)', '1 tab', 'Once daily after lunch', '60 days'], ['Tab. Limcee 500 (Vitamin C)', '500 mg', 'With iron tablet', '60 days']]],
  ['Difficulty reading signboards at distance', 'Mild Myopia (-1.25 D Bilateral)', 'Prescription spectacles advised + 20-20-20 screen rule', 'IOP 14 mmHg OD / 15 mmHg OS', [['Refresh Tears Eye Drops (CMC 0.5%)', '1 drop', '3 times daily', '30 days']]],
  ['Blocked nose & facial heaviness for 2 weeks', 'Allergic Rhinosinusitis', 'Steam inhalation, dust mask outdoors, nasal spray', 'Temp 98.6°F', [['Flomist Nasal Spray (Fluticasone)', '50 mcg', '2 sprays each nostril daily', '14 days'], ['Tab. Montair LC (Montelukast + Levocetirizine)', '1 tab', 'Once nightly', '14 days']]],
];

const insEmr = emrDb.prepare(
  `INSERT INTO medical_records (record_code, patient_id, patient_name, doctor_id, doctor_name, appointment_id, consultation_date, symptoms, diagnosis, treatment, allergies, vitals_json, doctor_notes, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)`
);
const insConsult = emrDb.prepare(
  `INSERT INTO consultations (medical_record_id, patient_id, doctor_id, appointment_id, consultation_date, chief_complaint, clinical_summary, follow_up_date, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
const insRx = emrDb.prepare(
  `INSERT INTO prescriptions (prescription_code, medical_record_id, patient_id, patient_name, patient_code, patient_aadhaar_id, doctor_id, doctor_name, doctor_nmc_reg_no, doctor_qualification, department_name, appointment_id, consultation_date, diagnosis, instructions, precautions, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
const insMed = emrDb.prepare(
  'INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, frequency, duration, notes) VALUES (?, ?, ?, ?, ?, ?)'
);
const insRecAudit = emrDb.prepare(
  'INSERT INTO record_audit_logs (entity_type, entity_id, action, changed_by_user_id, changed_by_name, snapshot_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
);

for (let i = 0; i < 10; i++) {
  const apt = aptList[i];
  const [symptoms, diagnosis, treatment, vitalsText, meds] = clinicalSeeds[i];
  const emrCode = generateCode('EMR', i + 1, 5);
  const emrId = Number(
    insEmr.run(
      emrCode, apt.pat.id, apt.pat.fullName, apt.doc.id, apt.doc.fullName, apt.id,
      apt.date, symptoms, diagnosis, treatment, JSON.stringify({ summary: vitalsText }),
      'Fictional clinical note generated for Indian HMS demonstration (ABDM format).', ts, ts
    ).lastInsertRowid
  );
  insConsult.run(emrId, apt.pat.id, apt.doc.id, apt.id, apt.date, symptoms, diagnosis, addDaysDateString(14 + i), ts);
  insRecAudit.run('MEDICAL_RECORD', emrId, 'CREATED', apt.doc.userId, apt.doc.fullName, JSON.stringify({ diagnosis }), ts);

  const rxCode = generateCode('RX', i + 1, 5);
  const rxId = Number(
    insRx.run(
      rxCode, emrId, apt.pat.id, apt.pat.fullName, apt.pat.code, apt.pat.aadhaarId, apt.doc.id, apt.doc.fullName, apt.doc.nmcReg, apt.doc.qual, apt.doc.deptName,
      apt.id, apt.date, diagnosis, 'Take medications as prescribed after meals with clean water.',
      'Demo prescription — not for actual medical use. Consult a NMC-registered physician for real treatment.', ts, ts
    ).lastInsertRowid
  );
  for (const [mName, dosage, freq, dur] of meds) {
    insMed.run(rxId, mName, dosage, freq, dur, 'As directed');
  }
  insRecAudit.run('PRESCRIPTION', rxId, 'CREATED', apt.doc.userId, apt.doc.fullName, JSON.stringify({ diagnosis, medicineCount: meds.length }), ts);
}

// 7. 10 Sample Invoices (INR ₹) & 10 Sample Payments (UPI, CASH, NET_BANKING, AYUSHMAN_PMJAY, CARD)
const insInv = billDb.prepare(
  `INSERT INTO invoices (invoice_code, patient_id, patient_name, patient_code, patient_email, appointment_id, doctor_id, doctor_name, subtotal, discount, cgst, sgst, tax, gstin, total_amount, amount_paid, balance_due, status, due_date, notes, created_by_user_id, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '29AABCM1234F1Z5', ?, 0, ?, 'PENDING', ?, ?, ?, ?, ?)`
);
const insItem = billDb.prepare(
  'INSERT INTO invoice_items (invoice_id, category, description, quantity, unit_price, line_total) VALUES (?, ?, ?, ?, ?, ?)'
);
const insPay = billDb.prepare(
  `INSERT INTO payments (transaction_id, invoice_id, invoice_code, patient_id, patient_name, amount, payment_method, status, reference_last4, gateway_note, recorded_by_user_id, paid_at, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

const methods = ['UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'CASH', 'NET_BANKING', 'AYUSHMAN_PMJAY'];
for (let i = 0; i < 10; i++) {
  const apt = aptList[i];
  const invCode = generateCode('INV', i + 1, 5);
  const diagCharge = i % 2 === 0 ? 450 : 350;
  const discount = i % 3 === 0 ? 100 : 0;
  const subtotal = apt.doc.fee + diagCharge;
  // Clinical healthcare services are GST-exempt in India (Notification 12/2017-Central Tax)
  const total = subtotal - discount;

  const invDate = new Date();
  invDate.setMonth(invDate.getMonth() - (i % 4));
  const invIso = invDate.toISOString();

  const invId = Number(
    insInv.run(
      invCode, apt.pat.id, apt.pat.fullName, apt.pat.code, apt.pat.email, apt.id, apt.doc.id, apt.doc.fullName,
      subtotal, discount, 0, 0, 0, total, total, addDaysDateString(7),
      'Clinical services exempt from GST (Notification No. 12/2017-Central Tax). Demo invoice only.',
      billId, invIso, ts
    ).lastInsertRowid
  );
  insItem.run(invId, 'CONSULTATION', `${apt.doc.deptName} OPD Consultation (${apt.doc.fullName})`, 1, apt.doc.fee, apt.doc.fee);
  insItem.run(invId, 'DIAGNOSTIC', i % 2 === 0 ? 'Standard Pathology / ECG Panel' : 'Nursing & Vital Screening Fee', 1, diagCharge, diagCharge);

  if (i < 7) {
    insPay.run(generateTransactionId('PAY'), invId, invCode, apt.pat.id, apt.pat.fullName, total, methods[i % methods.length], 'PAID', i % 2 === 0 ? '4321' : '', 'Demo Indian gateway payment settled', billId, invIso, invIso);
  } else if (i === 7) {
    insPay.run(generateTransactionId('PAY'), invId, invCode, apt.pat.id, apt.pat.fullName, Math.round(total * 0.5), 'UPI', 'PAID', '9012', 'Partial advance via UPI', billId, invIso, invIso);
  } else if (i === 8) {
    insPay.run(generateTransactionId('PAY'), invId, invCode, apt.pat.id, apt.pat.fullName, total, 'CREDIT_CARD', 'FAILED', '1111', 'Simulated decline (test mode)', billId, invIso, invIso);
  } else {
    insPay.run(generateTransactionId('PAY'), invId, invCode, apt.pat.id, apt.pat.fullName, 500, 'CASH', 'PAID', '', 'Partial cash deposit at OPD counter', billId, invIso, invIso);
  }
  recalculateInvoice(billDb, invId, ts);
}

// 8. 6 Sample Notifications
const insNotif = notifDb.prepare(
  `INSERT INTO notifications (user_id, patient_id, doctor_id, recipient_email, type, title, message, channel, is_read, delivery_status, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'DELIVERED', ?)`
);
insNotif.run(patientList[0].userId, patientList[0].id, null, patientList[0].email, 'APPOINTMENT_CONFIRMED', 'Upcoming OPD Appointment Today', 'Your Cardiology follow-up with Dr. Arjun Mehta (KMC-48219) is checked in for today at 10:00 AM IST.', 'EMAIL', ts);
insNotif.run(patientList[0].userId, patientList[0].id, null, patientList[0].email, 'PRESCRIPTION_READY', 'Digital Prescription Ready (RX-00001)', 'Your ABDM-ready prescription from Dr. Arjun Mehta is available to view or download as PDF.', 'IN_APP', ts);
insNotif.run(doctorList[0].userId, null, doctorList[0].id, doctorList[0].email, 'APPOINTMENT_REMINDER', '2 OPD Consultations Today', 'You have 2 Cardiology consultations scheduled today (10:00 AM Check-in, 11:00 AM Confirmed).', 'IN_APP', ts);
insNotif.run(adminId, null, null, 'admin@medicarehms.demo', 'SYSTEM_HEALTH', 'All 7 Microservices Online', 'MediCare India HMS initialized with fictional Indian demo data (INR, Aadhaar, NMC).', 'IN_APP', ts);
insNotif.run(billId, null, null, 'billing@medicarehms.demo', 'BILLING_ALERT', '3 Invoices Awaiting Settlement', 'Invoices INV-00008, INV-00009, and INV-00010 have remaining INR balances due.', 'IN_APP', ts);
insNotif.run(recId, null, null, 'reception@medicarehms.demo', 'CHECK_IN', 'Patient Ananya Sharma Checked In', 'Patient PAT-00001 (Aadhaar: 2345 6789 0123) checked in for Room A-204.', 'IN_APP', ts);

writeAudit(authDb, {
  actorUserId: adminId,
  actorRole: ROLES.ADMIN,
  serviceName: 'auth-service',
  action: 'SEED_INDIAN_HMS',
  entityType: 'SYSTEM',
  entityId: 'INDIA-DEMO',
  details: { country: 'IN', currency: 'INR', patients: 20, doctors: 10, departments: 10 },
});

console.log('[seed] MediCare India HMS fictional demonstration data seeded successfully:');
console.log('  - Country: India | Currency: INR (₹) | Locale: en-IN | IST');
console.log('  - Departments: 10 | Doctors: 10 (NMC Reg.) | Patients: 20 (12-digit Aadhaar IDs)');
console.log('  - Appointments: 15 | EMR Records: 10 | Prescriptions: 10');
console.log('  - Invoices: 10 (GST-exempt clinical note) | Payments: 10 (UPI/Cash/Card/NetBanking/PM-JAY)');
