export type UserRole =
  | 'patient'
  | 'doctor'
  | 'nurse'
  | 'physiotherapist'
  | 'caregiver';

export type SupportedLanguage =
  | 'en-IN'
  | 'hi-IN'
  | 'ta-IN'
  | 'mr-IN'
  | 'bn-IN';

export type ObservationCategory =
  | 'Pain'
  | 'Symptoms'
  | 'Mood'
  | 'Sleep'
  | 'Medication'
  | 'Vital signs'
  | 'Nursing observations'
  | 'Physiotherapy activities'
  | 'Mobility'
  | 'Recovery milestones'
  | 'General notes';

export type ObservationDestination =
  | 'Patient Journal'
  | 'Medication Tracker'
  | 'Nursing Log'
  | 'Physiotherapy & Recovery'
  | 'Caregiver Portal';

export type RecordStatus =
  | 'Draft'
  | 'Awaiting confirmation'
  | 'Confirmed'
  | 'Pending clinical verification'
  | 'Verified'
  | 'Cancelled';

export type SectionId =
  | 'journal'
  | 'medications'
  | 'doctor'
  | 'nursing'
  | 'physio'
  | 'caregiver'
  | 'insights'
  | 'about';

export interface UserAccount {
  id: string;
  name: string;
  role: UserRole;
  email: string;
  title: string;
  linked_patient_id: string | null;
  preferred_language: SupportedLanguage;
  avatar_initials: string;
  is_demo: number;
}

export interface PatientRecord {
  id: string;
  user_id: string;
  full_name: string;
  age: number;
  gender: string;
  ward_room: string;
  care_context: string;
  primary_language: SupportedLanguage;
  assigned_doctor_id: string;
  assigned_nurse_id: string;
  assigned_physio_id: string;
  is_demo: number;
}

export interface CaregiverLink {
  id: string;
  patient_id: string;
  caregiver_user_id: string;
  caregiver_name?: string;
  relationship: string;
  can_view_journal: number;
  can_view_medications: number;
  can_view_nursing: number;
  can_view_physio: number;
  can_view_insights: number;
  can_add_observations: number;
}

export interface ObservationRecord {
  id: string;
  patient_id: string;
  speaker_id: string;
  speaker_name: string;
  speaker_role: UserRole;
  category: ObservationCategory;
  destination: ObservationDestination;
  body_location: string | null;
  pain_score: number | null;
  sleep_quality: string | null;
  mood_state: string | null;
  change_direction: string | null;
  structured_observation: string;
  structured_data_json: string | null;
  original_transcript: string;
  language: SupportedLanguage;
  source: string;
  status: RecordStatus;
  is_flagged: number;
  flag_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface MedicationSchedule {
  id: string;
  patient_id: string;
  medication_name: string;
  dosage: string;
  schedule_time: string;
  time_slot: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  instructions: string;
  active: number;
}

export interface MedicationReport {
  id: string;
  patient_id: string;
  schedule_id: string | null;
  medication_name: string;
  time_slot: string | null;
  reported_by_id: string;
  reported_by_name?: string;
  reported_by_role: UserRole;
  original_transcript: string | null;
  notes: string | null;
  status: 'Reported – Pending Verification' | 'Verified' | 'Cancelled';
  verified_by_id: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  resolution_note: string | null;
  created_at: string;
}

export interface MedicationAdministration {
  id: string;
  patient_id: string;
  schedule_id: string;
  medication_name: string;
  scheduled_for: string;
  status: 'Administered' | 'Missed (Verified)' | 'Withheld';
  confirmed_by_id: string;
  confirmed_by_name: string;
  confirmed_by_role: UserRole;
  notes: string | null;
  confirmed_at: string;
}

export interface NursingObservation {
  id: string;
  patient_id: string;
  nurse_id: string;
  nurse_name: string;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  heart_rate: number | null;
  temperature_c: number | null;
  oxygen_saturation: number | null;
  care_activity: string | null;
  shift_note: string;
  original_transcript: string | null;
  source: string;
  status: 'Awaiting confirmation' | 'Verified';
  created_at: string;
}

export interface PhysiotherapyRecord {
  id: string;
  patient_id: string;
  physio_id: string;
  physio_name: string;
  activity: string;
  steps: number | null;
  duration_minutes: number | null;
  assistance_level: string;
  milestone_achieved: string | null;
  patient_difficulty: string | null;
  progress_notes: string;
  original_transcript: string | null;
  source: string;
  status: 'Awaiting confirmation' | 'Verified';
  recorded_at: string;
}

export interface NotificationItem {
  id: string;
  patient_id: string;
  target_role: string;
  target_user_id: string | null;
  event_type: string;
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
  related_record_id: string | null;
  is_read: number;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  patient_id: string | null;
  actor_id: string;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string | null;
  created_at: string;
}

export interface EscalationMatch {
  ruleId: string;
  ruleName: string;
  severity: 'urgent';
  matchedPhrase: string;
  alertMessage: string;
}

export interface ExtractedObservationDraft {
  tempId: string;
  category: ObservationCategory;
  destination: ObservationDestination;
  body_location: string | null;
  pain_score: number | null;
  sleep_quality: string | null;
  mood_state: string | null;
  change_direction: string | null;
  structured_observation: string;
  structured_data: Record<string, unknown>;
  status: RecordStatus;
  clarification_question: string | null;
  clarification_field: string | null;
  uncertain_terms: string[];
  escalation_match: EscalationMatch | null;
  matched_medication_ids?: string[];
  needs_medication_disambiguation?: boolean;
}

export interface ExtractionResponse {
  intent: 'observation' | 'retrieval' | 'speaker_unclear';
  transcript: string;
  language: SupportedLanguage;
  observations: ExtractedObservationDraft[];
  escalation_alerts: EscalationMatch[];
  clarification_prompt: string | null;
  has_unclear_terms: boolean;
  unclear_terms: string[];
  retrieval_summary?: {
    question: string;
    answer: string;
    supporting_records: ObservationRecord[];
  };
}
