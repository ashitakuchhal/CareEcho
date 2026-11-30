import { getDb } from '../database/db.js';
import type {
  CaregiverLink,
  PatientRecord,
  UserAccount,
  UserRole,
} from '../shared/types.js';

export function getUserById(userId: string): UserAccount | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserAccount | undefined;
  return row ?? null;
}

export function getPatientById(patientId: string): PatientRecord | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM patients WHERE id = ?').get(patientId) as PatientRecord | undefined;
  return row ?? null;
}

export function getCaregiverLink(patientId: string, caregiverUserId: string): CaregiverLink | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT cl.*, u.name as caregiver_name
    FROM caregiver_links cl
    JOIN users u ON u.id = cl.caregiver_user_id
    WHERE cl.patient_id = ? AND cl.caregiver_user_id = ?
  `).get(patientId, caregiverUserId) as CaregiverLink | undefined;
  return row ?? null;
}

export function getAccessiblePatientsForUser(user: UserAccount): PatientRecord[] {
  const db = getDb();
  if (user.role === 'patient') {
    if (!user.linked_patient_id) return [];
    return db.prepare('SELECT * FROM patients WHERE id = ?').all(user.linked_patient_id) as unknown as PatientRecord[];
  }
  if (user.role === 'doctor') {
    return db.prepare('SELECT * FROM patients WHERE assigned_doctor_id = ?').all(user.id) as unknown as PatientRecord[];
  }
  if (user.role === 'nurse') {
    return db.prepare('SELECT * FROM patients WHERE assigned_nurse_id = ?').all(user.id) as unknown as PatientRecord[];
  }
  if (user.role === 'physiotherapist') {
    return db.prepare('SELECT * FROM patients WHERE assigned_physio_id = ?').all(user.id) as unknown as PatientRecord[];
  }
  if (user.role === 'caregiver') {
    return db.prepare(`
      SELECT p.* FROM patients p
      JOIN caregiver_links cl ON cl.patient_id = p.id
      WHERE cl.caregiver_user_id = ?
    `).all(user.id) as unknown as PatientRecord[];
  }
  return [];
}

export interface PatientAccessResult {
  allowed: boolean;
  reason?: string;
  caregiverLink?: CaregiverLink | null;
}

export function checkPatientAccess(
  user: UserAccount,
  patientId: string,
  requiredArea?: 'journal' | 'medications' | 'nursing' | 'physio' | 'insights' | 'add_observation' | 'clinical_verify' | 'manage_sharing'
): PatientAccessResult {
  const patient = getPatientById(patientId);
  if (!patient) {
    return { allowed: false, reason: 'Patient record not found.' };
  }

  if (user.role === 'patient') {
    if (user.linked_patient_id !== patientId) {
      return { allowed: false, reason: 'Patients can only access their own CareEcho record.' };
    }
    if (requiredArea === 'clinical_verify') {
      return { allowed: false, reason: 'Only authorized healthcare professionals can verify clinical records or medication administration.' };
    }
    return { allowed: true };
  }

  if (user.role === 'doctor') {
    if (patient.assigned_doctor_id !== user.id) {
      return { allowed: false, reason: 'Doctor is not assigned to this patient.' };
    }
    if (requiredArea === 'manage_sharing') {
      return { allowed: false, reason: 'Only the patient manages family caregiver sharing permissions.' };
    }
    return { allowed: true };
  }

  if (user.role === 'nurse') {
    if (patient.assigned_nurse_id !== user.id) {
      return { allowed: false, reason: 'Nurse is not assigned to this patient.' };
    }
    if (requiredArea === 'manage_sharing') {
      return { allowed: false, reason: 'Only the patient manages family caregiver sharing permissions.' };
    }
    return { allowed: true };
  }

  if (user.role === 'physiotherapist') {
    if (patient.assigned_physio_id !== user.id) {
      return { allowed: false, reason: 'Physiotherapist is not assigned to this patient.' };
    }
    if (requiredArea === 'manage_sharing' || requiredArea === 'clinical_verify') {
      return { allowed: false, reason: 'Physiotherapists only manage rehabilitation and recovery records.' };
    }
    return { allowed: true };
  }

  if (user.role === 'caregiver') {
    const link = getCaregiverLink(patientId, user.id);
    if (!link) {
      return { allowed: false, reason: 'Caregiver is not linked to this patient.' };
    }
    if (requiredArea === 'clinical_verify' || requiredArea === 'manage_sharing') {
      return { allowed: false, reason: 'Family caregivers cannot verify clinical procedures or administer medications.' };
    }
    if (requiredArea === 'journal' && !link.can_view_journal) {
      return { allowed: false, reason: 'Patient sharing permissions restrict Patient Journal visibility.' };
    }
    if (requiredArea === 'medications' && !link.can_view_medications) {
      return { allowed: false, reason: 'Patient sharing permissions restrict Medication visibility.' };
    }
    if (requiredArea === 'nursing' && !link.can_view_nursing) {
      return { allowed: false, reason: 'Patient sharing permissions restrict Nursing Log visibility.' };
    }
    if (requiredArea === 'physio' && !link.can_view_physio) {
      return { allowed: false, reason: 'Patient sharing permissions restrict Physiotherapy visibility.' };
    }
    if (requiredArea === 'insights' && !link.can_view_insights) {
      return { allowed: false, reason: 'Patient sharing permissions restrict Progress & Insights visibility.' };
    }
    if (requiredArea === 'add_observation' && !link.can_add_observations) {
      return { allowed: false, reason: 'Patient sharing permissions do not allow adding caregiver observations.' };
    }
    return { allowed: true, caregiverLink: link };
  }

  return { allowed: false, reason: 'Unsupported user role.' };
}

export function canRoleVerifyMedication(role: UserRole): boolean {
  return role === 'nurse' || role === 'doctor';
}
