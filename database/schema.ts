import { getDb } from './db.js';

export function initializeSchema(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('patient', 'doctor', 'nurse', 'physiotherapist', 'caregiver')),
      email TEXT NOT NULL,
      title TEXT NOT NULL,
      linked_patient_id TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'en-IN',
      avatar_initials TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      ward_room TEXT NOT NULL,
      care_context TEXT NOT NULL,
      primary_language TEXT NOT NULL DEFAULT 'en-IN',
      assigned_doctor_id TEXT NOT NULL REFERENCES users(id),
      assigned_nurse_id TEXT NOT NULL REFERENCES users(id),
      assigned_physio_id TEXT NOT NULL REFERENCES users(id),
      is_demo INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS caregiver_links (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      caregiver_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      relationship TEXT NOT NULL,
      can_view_journal INTEGER NOT NULL DEFAULT 1,
      can_view_medications INTEGER NOT NULL DEFAULT 1,
      can_view_nursing INTEGER NOT NULL DEFAULT 0,
      can_view_physio INTEGER NOT NULL DEFAULT 1,
      can_view_insights INTEGER NOT NULL DEFAULT 1,
      can_add_observations INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS observations (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      speaker_id TEXT NOT NULL REFERENCES users(id),
      speaker_name TEXT NOT NULL,
      speaker_role TEXT NOT NULL,
      category TEXT NOT NULL,
      destination TEXT NOT NULL,
      body_location TEXT,
      pain_score INTEGER,
      sleep_quality TEXT,
      mood_state TEXT,
      change_direction TEXT,
      structured_observation TEXT NOT NULL,
      structured_data_json TEXT,
      original_transcript TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en-IN',
      source TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN (
        'Draft',
        'Awaiting confirmation',
        'Confirmed',
        'Pending clinical verification',
        'Verified',
        'Cancelled'
      )),
      is_flagged INTEGER NOT NULL DEFAULT 0,
      flag_reason TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medication_schedules (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      medication_name TEXT NOT NULL,
      dosage TEXT NOT NULL,
      schedule_time TEXT NOT NULL,
      time_slot TEXT NOT NULL CHECK (time_slot IN ('Morning', 'Afternoon', 'Evening', 'Night')),
      instructions TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS medication_reports (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      schedule_id TEXT REFERENCES medication_schedules(id),
      medication_name TEXT NOT NULL,
      time_slot TEXT,
      reported_by_id TEXT NOT NULL REFERENCES users(id),
      reported_by_role TEXT NOT NULL,
      original_transcript TEXT,
      notes TEXT,
      status TEXT NOT NULL CHECK (status IN ('Reported – Pending Verification', 'Verified', 'Cancelled')),
      verified_by_id TEXT REFERENCES users(id),
      verified_by_name TEXT,
      verified_at TEXT,
      resolution_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medication_administrations (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      schedule_id TEXT NOT NULL REFERENCES medication_schedules(id),
      medication_name TEXT NOT NULL,
      scheduled_for TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Administered', 'Missed (Verified)', 'Withheld')),
      confirmed_by_id TEXT NOT NULL REFERENCES users(id),
      confirmed_by_name TEXT NOT NULL,
      confirmed_by_role TEXT NOT NULL,
      notes TEXT,
      confirmed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS nursing_observations (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      nurse_id TEXT NOT NULL REFERENCES users(id),
      nurse_name TEXT NOT NULL,
      systolic_bp INTEGER,
      diastolic_bp INTEGER,
      heart_rate INTEGER,
      temperature_c REAL,
      oxygen_saturation INTEGER,
      care_activity TEXT,
      shift_note TEXT NOT NULL,
      original_transcript TEXT,
      source TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Awaiting confirmation', 'Verified')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS physiotherapy_records (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      physio_id TEXT NOT NULL REFERENCES users(id),
      physio_name TEXT NOT NULL,
      activity TEXT NOT NULL,
      steps INTEGER,
      duration_minutes INTEGER,
      assistance_level TEXT NOT NULL,
      milestone_achieved TEXT,
      patient_difficulty TEXT,
      progress_notes TEXT NOT NULL,
      original_transcript TEXT,
      source TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Awaiting confirmation', 'Verified')),
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      target_role TEXT NOT NULL,
      target_user_id TEXT,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'urgent')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_record_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      patient_id TEXT,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS escalation_rules (
      id TEXT PRIMARY KEY,
      rule_name TEXT NOT NULL,
      keywords_json TEXT NOT NULL,
      severity TEXT NOT NULL,
      alert_message TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_obs_patient_created ON observations(patient_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notif_patient ON notifications(patient_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_patient ON audit_logs(patient_id, created_at DESC);
  `);
}
