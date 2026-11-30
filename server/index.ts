import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from '../database/db.js';
import { initializeSchema } from '../database/schema.js';
import { seedDatabaseIfEmpty } from '../database/seed.js';
import { analyzeTranscript, checkEscalationRules } from './nlpExtractor.js';
import {
  canRoleVerifyMedication,
  checkPatientAccess,
  getAccessiblePatientsForUser,
  getCaregiverLink,
  getPatientById,
  getUserById,
} from './permissions.js';
import { createNotification, newId, recordAudit } from './audit.js';
import type {
  MedicationAdministration,
  MedicationReport,
  MedicationSchedule,
  NursingObservation,
  ObservationRecord,
  PhysiotherapyRecord,
  SupportedLanguage,
  UserAccount,
} from '../shared/types.js';

interface AuthedRequest extends Request {
  currentUser?: UserAccount;
}

initializeSchema();
seedDatabaseIfEmpty();

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check endpoint (unauthenticated for Docker / monitoring)
app.get('/api/health', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as users FROM users').get() as { users: number };
    res.json({
      status: 'ok',
      service: 'CareEcho',
      database: 'connected',
      demoUsers: row.users,
      demoMode: true,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: (err as Error).message });
  }
});

// Demo login accounts endpoint
app.get('/api/demo-users', (_req: Request, res: Response) => {
  const db = getDb();
  const users = db.prepare('SELECT * FROM users ORDER BY role, id').all();
  res.json({
    demoNotice: 'Demonstration accounts with fictional data only. Not for clinical or production authentication.',
    users,
  });
});

// Configurable escalation rules (read-only view for transparency)
app.get('/api/escalation-rules', (_req: Request, res: Response) => {
  const db = getDb();
  const rules = db.prepare('SELECT * FROM escalation_rules WHERE enabled = 1').all();
  res.json({
    notice: 'Illustrative prototype escalation rules. Must be configured and approved by a participating healthcare facility before real-world use.',
    rules,
  });
});

// Authentication middleware for all patient/clinical routes (uses x-user-id header for demo role switching)
function requireDemoUser(req: AuthedRequest, res: Response, next: NextFunction): void {
  const userId = req.header('x-user-id');
  if (!userId) {
    res.status(401).json({ error: 'Authentication required. Please select a demo user account.' });
    return;
  }
  const user = getUserById(userId);
  if (!user) {
    res.status(401).json({ error: 'Invalid user identifier.' });
    return;
  }
  req.currentUser = user;
  next();
}

app.use('/api/patients', requireDemoUser);
app.use('/api/voice', requireDemoUser);
app.use('/api/notifications', requireDemoUser);

// List accessible patients for signed-in role
app.get('/api/patients', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patients = getAccessiblePatientsForUser(user);
  res.json({ patients });
});

// Patient overview + sharing permissions
app.get('/api/patients/:patientId/overview', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId);
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const patient = getPatientById(patientId)!;
  const db = getDb();
  const caregiverLinks = db.prepare(`
    SELECT cl.*, u.name as caregiver_name
    FROM caregiver_links cl
    JOIN users u ON u.id = cl.caregiver_user_id
    WHERE cl.patient_id = ?
  `).all(patientId);

  const schedules = db.prepare('SELECT * FROM medication_schedules WHERE patient_id = ? AND active = 1 ORDER BY schedule_time').all(patientId);
  const pendingReports = db.prepare(`
    SELECT COUNT(*) as cnt FROM medication_reports
    WHERE patient_id = ? AND status = 'Reported – Pending Verification'
  `).get(patientId) as { cnt: number };

  res.json({
    patient,
    caregiverLinks: user.role === 'caregiver' ? caregiverLinks.filter((l: any) => l.caregiver_user_id === user.id) : caregiverLinks,
    todaysScheduleCount: schedules.length,
    pendingMissedDoseCount: pendingReports.cnt,
  });
});

// Voice transcript analysis & structured extraction (no external LLM/API keys)
app.post('/api/voice/extract', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { patientId, transcript, language, unclearWords } = req.body as {
    patientId?: string;
    transcript?: string;
    language?: SupportedLanguage;
    unclearWords?: string[];
  };

  if (!patientId || typeof transcript !== 'string' || transcript.trim().length === 0) {
    res.status(400).json({ error: 'patientId and non-empty transcript are required.' });
    return;
  }

  const access = checkPatientAccess(user, patientId);
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const result = analyzeTranscript({
    transcript,
    language: language || user.preferred_language || 'en-IN',
    patientId,
    speakerRole: user.role,
    unclearWordsFromClient: Array.isArray(unclearWords) ? unclearWords : [],
  });

  res.json(result);
});

// Observations list (Patient Journal / Doctor view / Caregiver view)
app.get('/api/patients/:patientId/observations', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId, 'journal');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const db = getDb();
  const { category, date } = req.query as { category?: string; date?: string };

  let sql = `SELECT * FROM observations WHERE patient_id = ? AND status != 'Cancelled'`;
  const args: Array<string> = [patientId];

  if (category && category !== 'All') {
    sql += ' AND category = ?';
    args.push(category);
  }
  if (date) {
    sql += ' AND substr(created_at, 1, 10) = ?';
    args.push(date);
  }
  sql += ' ORDER BY created_at DESC';

  const observations = db.prepare(sql).all(...args) as unknown as ObservationRecord[];
  res.json({ observations });
});

// Confirm and persist structured observations from voice or manual entry
app.post('/api/patients/:patientId/observations/confirm', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const requiredArea = user.role === 'caregiver' ? 'add_observation' : undefined;
  const access = checkPatientAccess(user, patientId, requiredArea);
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const {
    original_transcript,
    language,
    source,
    speaker_confirmed_role,
    observations,
  } = req.body as {
    original_transcript?: string;
    language?: SupportedLanguage;
    source?: string;
    speaker_confirmed_role?: string;
    observations?: Array<{
      category: string;
      destination: string;
      body_location?: string | null;
      pain_score?: number | null;
      sleep_quality?: string | null;
      mood_state?: string | null;
      change_direction?: string | null;
      structured_observation: string;
      structured_data?: Record<string, unknown>;
      status?: string;
    }>;
  };

  if (!original_transcript || !Array.isArray(observations) || observations.length === 0) {
    res.status(400).json({ error: 'Original transcript and at least one confirmed observation are required.' });
    return;
  }

  const db = getDb();
  const patient = getPatientById(patientId)!;
  const now = new Date().toISOString();
  const savedObservations: ObservationRecord[] = [];
  const createdReports: MedicationReport[] = [];
  const createdNursing: NursingObservation[] = [];
  const createdPhysio: PhysiotherapyRecord[] = [];
  const urgentAlerts: string[] = [];

  db.exec('BEGIN TRANSACTION;');
  try {
    const insertObs = db.prepare(`
      INSERT INTO observations (
        id, patient_id, speaker_id, speaker_name, speaker_role, category, destination,
        body_location, pain_score, sleep_quality, mood_state, change_direction,
        structured_observation, structured_data_json, original_transcript, language,
        source, status, is_flagged, flag_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of observations) {
      if (!item.structured_observation || item.structured_observation.trim().length === 0) {
        throw new Error('Each observation must have structured_observation text.');
      }

      const obsId = newId('obs');
      const escalationMatches = checkEscalationRules(`${original_transcript} ${item.structured_observation}`);
      const isFlagged = escalationMatches.length > 0 ? 1 : 0;
      const flagReason = isFlagged
        ? escalationMatches.map((m) => `${m.ruleName} ("${m.matchedPhrase}")`).join('; ')
        : null;

      // Never save unconfirmed clinical items as Verified unless clinician explicitly confirms in clinical role
      const sdata = item.structured_data || {};
      const isMissedDose = item.category === 'Medication' && Boolean(sdata.is_missed_dose);
      const finalStatus = isMissedDose
        ? 'Pending clinical verification'
        : (user.role === 'nurse' || user.role === 'physiotherapist' || user.role === 'doctor') &&
            (item.destination === 'Nursing Log' || item.destination === 'Physiotherapy & Recovery')
          ? 'Verified'
          : 'Confirmed';

      const entrySource =
        source ||
        `${user.role.charAt(0).toUpperCase() + user.role.slice(1)} voice entry`;

      insertObs.run(
        obsId,
        patientId,
        user.id,
        user.name,
        speaker_confirmed_role || user.role,
        item.category,
        item.destination,
        item.body_location ?? null,
        item.pain_score ?? null,
        item.sleep_quality ?? null,
        item.mood_state ?? null,
        item.change_direction ?? null,
        item.structured_observation.trim(),
        JSON.stringify(sdata),
        original_transcript.trim(),
        language || user.preferred_language || 'en-IN',
        entrySource,
        finalStatus,
        isFlagged,
        flagReason,
        now,
        now
      );

      const savedRow = db.prepare('SELECT * FROM observations WHERE id = ?').get(obsId) as unknown as ObservationRecord;
      savedObservations.push(savedRow);

      recordAudit({
        patientId,
        actor: user,
        action: 'OBSERVATION_CONFIRMED',
        entityType: 'observation',
        entityId: obsId,
        details: `${item.category} -> ${item.destination}: ${item.structured_observation}`,
      });

      if (isFlagged) {
        urgentAlerts.push(escalationMatches[0].alertMessage);
        recordAudit({
          patientId,
          actor: user,
          action: 'URGENT_OBSERVATION_FLAGGED',
          entityType: 'observation',
          entityId: obsId,
          details: flagReason || 'Urgent escalation rule matched',
        });

        createNotification({
          patientId,
          targetRole: 'doctor',
          targetUserId: patient.assigned_doctor_id,
          eventType: 'urgent_flag',
          severity: 'urgent',
          title: `Urgent Flag: ${patient.full_name} (${patient.id})`,
          message: `${escalationMatches[0].alertMessage} Transcript: "${original_transcript}"`,
          relatedRecordId: obsId,
        });

        createNotification({
          patientId,
          targetRole: 'nurse',
          targetUserId: patient.assigned_nurse_id,
          eventType: 'urgent_flag',
          severity: 'urgent',
          title: `Urgent Flag: ${patient.full_name} (${patient.id})`,
          message: `${escalationMatches[0].alertMessage} Transcript: "${original_transcript}"`,
          relatedRecordId: obsId,
        });
      }

      // Synchronize across specialized tables when applicable
      if (isMissedDose) {
        const repId = newId('mrep');
        const schedId = typeof sdata.schedule_id === 'string' ? sdata.schedule_id : null;
        const medName =
          typeof sdata.medication_name === 'string' && sdata.medication_name.trim()
            ? sdata.medication_name
            : 'Scheduled Medication (Unspecified)';
        const timeSlot = typeof sdata.time_slot === 'string' ? sdata.time_slot : null;

        db.prepare(`
          INSERT INTO medication_reports (
            id, patient_id, schedule_id, medication_name, time_slot, reported_by_id,
            reported_by_role, original_transcript, notes, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Reported – Pending Verification', ?)
        `).run(
          repId,
          patientId,
          schedId,
          medName,
          timeSlot,
          user.id,
          user.role,
          original_transcript,
          item.structured_observation,
          now
        );

        const repRow = db.prepare('SELECT * FROM medication_reports WHERE id = ?').get(repId) as unknown as MedicationReport;
        createdReports.push(repRow);

        createNotification({
          patientId,
          targetRole: 'nurse',
          targetUserId: patient.assigned_nurse_id,
          eventType: 'missed_dose',
          severity: 'warning',
          title: `Missed Dose Reported – Pending Verification`,
          message: `${patient.full_name} reported a possible missed dose: ${medName}${timeSlot ? ` (${timeSlot})` : ''}.`,
          relatedRecordId: repId,
        });

        const cgLink = db.prepare('SELECT caregiver_user_id FROM caregiver_links WHERE patient_id = ?').get(patientId) as { caregiver_user_id: string } | undefined;
        if (cgLink) {
          createNotification({
            patientId,
            targetRole: 'caregiver',
            targetUserId: cgLink.caregiver_user_id,
            eventType: 'missed_dose',
            severity: 'warning',
            title: `Medication Alert (${patient.full_name})`,
            message: `Reported possible missed dose: ${medName} (Pending nurse verification).`,
            relatedRecordId: repId,
          });
        }

        recordAudit({
          patientId,
          actor: user,
          action: 'MISSED_DOSE_REPORTED',
          entityType: 'medication_report',
          entityId: repId,
          details: `Reported – Pending Verification: ${medName}`,
        });
      } else if (item.destination === 'Nursing Log' && (user.role === 'nurse' || user.role === 'doctor')) {
        const nurId = newId('nur');
        db.prepare(`
          INSERT INTO nursing_observations (
            id, patient_id, nurse_id, nurse_name, systolic_bp, diastolic_bp,
            heart_rate, temperature_c, oxygen_saturation, care_activity,
            shift_note, original_transcript, source, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?)
        `).run(
          nurId,
          patientId,
          user.id,
          user.name,
          typeof sdata.systolic_bp === 'number' ? sdata.systolic_bp : null,
          typeof sdata.diastolic_bp === 'number' ? sdata.diastolic_bp : null,
          typeof sdata.heart_rate === 'number' ? sdata.heart_rate : null,
          typeof sdata.temperature_c === 'number' ? sdata.temperature_c : null,
          typeof sdata.oxygen_saturation === 'number' ? sdata.oxygen_saturation : null,
          'Voice-assisted nursing check',
          item.structured_observation,
          original_transcript,
          entrySource,
          now
        );
        createdNursing.push(db.prepare('SELECT * FROM nursing_observations WHERE id = ?').get(nurId) as unknown as NursingObservation);

        createNotification({
          patientId,
          targetRole: 'doctor',
          targetUserId: patient.assigned_doctor_id,
          eventType: 'nursing_observation',
          severity: 'info',
          title: `New Nursing Observation (${patient.full_name})`,
          message: item.structured_observation,
          relatedRecordId: nurId,
        });
      } else if (item.destination === 'Physiotherapy & Recovery' && (user.role === 'physiotherapist' || user.role === 'doctor')) {
        const phyId = newId('phy');
        db.prepare(`
          INSERT INTO physiotherapy_records (
            id, patient_id, physio_id, physio_name, activity, steps, duration_minutes,
            assistance_level, milestone_achieved, patient_difficulty, progress_notes,
            original_transcript, source, status, recorded_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?)
        `).run(
          phyId,
          patientId,
          user.id,
          user.name,
          typeof sdata.activity === 'string' ? sdata.activity : 'Rehabilitation exercise',
          typeof sdata.steps === 'number' ? sdata.steps : null,
          typeof sdata.duration_minutes === 'number' ? sdata.duration_minutes : null,
          typeof sdata.assistance_level === 'string' ? sdata.assistance_level : 'Minimal Assistance',
          typeof sdata.steps === 'number' ? `${sdata.steps} steps (${sdata.assistance_level || 'Assisted'})` : null,
          null,
          item.structured_observation,
          original_transcript,
          entrySource,
          now
        );
        createdPhysio.push(db.prepare('SELECT * FROM physiotherapy_records WHERE id = ?').get(phyId) as unknown as PhysiotherapyRecord);

        createNotification({
          patientId,
          targetRole: 'doctor',
          targetUserId: patient.assigned_doctor_id,
          eventType: 'rehab_milestone',
          severity: 'info',
          title: `Rehabilitation Update (${patient.full_name})`,
          message: item.structured_observation,
          relatedRecordId: phyId,
        });
      } else {
        // Notify assigned doctor & linked caregiver (if permitted) of new patient/caregiver observation
        createNotification({
          patientId,
          targetRole: 'doctor',
          targetUserId: patient.assigned_doctor_id,
          eventType: user.role === 'caregiver' ? 'caregiver_update' : 'new_observation',
          severity: 'info',
          title: `${user.role === 'caregiver' ? 'Caregiver Update' : 'New Patient Observation'} (${patient.full_name})`,
          message: item.structured_observation,
          relatedRecordId: obsId,
        });

        if (user.role !== 'caregiver') {
          const cgLink = getCaregiverLink(patientId, 'usr-cg-1');
          if (cgLink && cgLink.can_view_journal) {
            createNotification({
              patientId,
              targetRole: 'caregiver',
              targetUserId: cgLink.caregiver_user_id,
              eventType: 'new_observation',
              severity: 'info',
              title: `Update from ${patient.full_name}`,
              message: item.structured_observation,
              relatedRecordId: obsId,
            });
          }
        }
      }
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: (err as Error).message });
    return;
  }

  res.status(201).json({
    message: 'Your observations have been saved successfully.',
    savedObservations,
    createdReports,
    createdNursing,
    createdPhysio,
    urgentAlerts,
  });
});

// Edit/correct an existing observation while preserving original_transcript & recording audit trail
app.patch('/api/patients/:patientId/observations/:obsId', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { patientId, obsId } = req.params;
  const access = checkPatientAccess(user, patientId);
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM observations WHERE id = ? AND patient_id = ?').get(obsId, patientId) as unknown as ObservationRecord | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Observation not found.' });
    return;
  }

  if (user.role === 'patient' && existing.speaker_id !== user.id) {
    res.status(403).json({ error: 'Patients may only edit entries they created.' });
    return;
  }

  const {
    structured_observation,
    category,
    body_location,
    pain_score,
    sleep_quality,
    mood_state,
  } = req.body as Partial<ObservationRecord>;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE observations
    SET structured_observation = ?,
        category = ?,
        body_location = ?,
        pain_score = ?,
        sleep_quality = ?,
        mood_state = ?,
        updated_at = ?
    WHERE id = ? AND patient_id = ?
  `).run(
    structured_observation?.trim() || existing.structured_observation,
    category || existing.category,
    body_location !== undefined ? body_location : existing.body_location,
    pain_score !== undefined ? pain_score : existing.pain_score,
    sleep_quality !== undefined ? sleep_quality : existing.sleep_quality,
    mood_state !== undefined ? mood_state : existing.mood_state,
    now,
    obsId,
    patientId
  );

  recordAudit({
    patientId,
    actor: user,
    action: 'OBSERVATION_EDITED',
    entityType: 'observation',
    entityId: obsId,
    details: `Edited observation (original transcript preserved): "${structured_observation || existing.structured_observation}"`,
  });

  const updated = db.prepare('SELECT * FROM observations WHERE id = ?').get(obsId);
  res.json({ observation: updated });
});

// Medications section
app.get('/api/patients/:patientId/medications', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId, 'medications');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const db = getDb();
  const schedules = db.prepare('SELECT * FROM medication_schedules WHERE patient_id = ? AND active = 1 ORDER BY schedule_time').all(patientId) as unknown as MedicationSchedule[];
  const reports = db.prepare(`
    SELECT mr.*, u.name as reported_by_name
    FROM medication_reports mr
    LEFT JOIN users u ON u.id = mr.reported_by_id
    WHERE mr.patient_id = ?
    ORDER BY mr.created_at DESC
  `).all(patientId) as unknown as MedicationReport[];
  const administrations = db.prepare(`
    SELECT * FROM medication_administrations
    WHERE patient_id = ?
    ORDER BY confirmed_at DESC
  `).all(patientId) as unknown as MedicationAdministration[];

  res.json({ schedules, reports, administrations });
});

// Report missed dose (manual or quick action)
app.post('/api/patients/:patientId/medications/missed-report', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId, 'medications');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const { scheduleId, medicationName, timeSlot, notes, originalTranscript } = req.body as {
    scheduleId?: string | null;
    medicationName?: string;
    timeSlot?: string;
    notes?: string;
    originalTranscript?: string;
  };

  if (!medicationName) {
    res.status(400).json({ error: 'medicationName is required.' });
    return;
  }

  const db = getDb();
  const patient = getPatientById(patientId)!;
  const repId = newId('mrep');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO medication_reports (
      id, patient_id, schedule_id, medication_name, time_slot, reported_by_id,
      reported_by_role, original_transcript, notes, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Reported – Pending Verification', ?)
  `).run(
    repId,
    patientId,
    scheduleId ?? null,
    medicationName,
    timeSlot ?? null,
    user.id,
    user.role,
    originalTranscript ?? notes ?? `Manual missed-dose report for ${medicationName}`,
    notes ?? 'Reported by user; awaiting nurse verification.',
    now
  );

  createNotification({
    patientId,
    targetRole: 'nurse',
    targetUserId: patient.assigned_nurse_id,
    eventType: 'missed_dose',
    severity: 'warning',
    title: 'Missed Dose Reported – Pending Verification',
    message: `${patient.full_name}: Possible missed ${medicationName}${timeSlot ? ` (${timeSlot})` : ''}. Please verify administration status.`,
    relatedRecordId: repId,
  });

  const cgLink = db.prepare('SELECT caregiver_user_id FROM caregiver_links WHERE patient_id = ?').get(patientId) as { caregiver_user_id: string } | undefined;
  if (cgLink) {
    createNotification({
      patientId,
      targetRole: 'caregiver',
      targetUserId: cgLink.caregiver_user_id,
      eventType: 'missed_dose',
      severity: 'warning',
      title: `Missed Medication Report (${patient.full_name})`,
      message: `${medicationName} reported as possibly missed (Pending Verification).`,
      relatedRecordId: repId,
    });
  }

  recordAudit({
    patientId,
    actor: user,
    action: 'MISSED_DOSE_REPORTED',
    entityType: 'medication_report',
    entityId: repId,
    details: `Reported – Pending Verification: ${medicationName}`,
  });

  const report = db.prepare('SELECT * FROM medication_reports WHERE id = ?').get(repId);
  res.status(201).json({ report });
});

// Confirm medication administration (Nurse or Doctor ONLY)
app.post('/api/patients/:patientId/medications/administer', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  if (!canRoleVerifyMedication(user.role)) {
    res.status(403).json({
      error: 'Permission denied. Only an authorized nurse or doctor can confirm medication administration.',
    });
    return;
  }

  const access = checkPatientAccess(user, patientId, 'clinical_verify');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const { scheduleId, scheduledFor, status, notes, reportId } = req.body as {
    scheduleId?: string;
    scheduledFor?: string;
    status?: 'Administered' | 'Missed (Verified)' | 'Withheld';
    notes?: string;
    reportId?: string;
  };

  if (!scheduleId || !status) {
    res.status(400).json({ error: 'scheduleId and status are required.' });
    return;
  }

  const db = getDb();
  const schedule = db.prepare('SELECT * FROM medication_schedules WHERE id = ? AND patient_id = ?').get(scheduleId, patientId) as unknown as MedicationSchedule | undefined;
  if (!schedule) {
    res.status(404).json({ error: 'Medication schedule not found.' });
    return;
  }

  const patient = getPatientById(patientId)!;
  const admId = newId('adm');
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      INSERT INTO medication_administrations (
        id, patient_id, schedule_id, medication_name, scheduled_for, status,
        confirmed_by_id, confirmed_by_name, confirmed_by_role, notes, confirmed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      admId,
      patientId,
      schedule.id,
      schedule.medication_name,
      scheduledFor || `${schedule.schedule_time} (${schedule.time_slot})`,
      status,
      user.id,
      user.name,
      user.role,
      notes ?? null,
      now
    );

    if (reportId) {
      db.prepare(`
        UPDATE medication_reports
        SET status = 'Verified', verified_by_id = ?, verified_by_name = ?, verified_at = ?, resolution_note = ?
        WHERE id = ? AND patient_id = ?
      `).run(
        user.id,
        user.name,
        now,
        `${status}${notes ? ` — ${notes}` : ''}`,
        reportId,
        patientId
      );
    }

    createNotification({
      patientId,
      targetRole: 'patient',
      targetUserId: patient.user_id,
      eventType: 'med_administered',
      severity: 'info',
      title: `Medication Status Confirmed`,
      message: `${user.name} recorded ${schedule.medication_name} as ${status}.`,
      relatedRecordId: admId,
    });

    const cgLink = db.prepare('SELECT caregiver_user_id FROM caregiver_links WHERE patient_id = ?').get(patientId) as { caregiver_user_id: string } | undefined;
    if (cgLink) {
      createNotification({
        patientId,
        targetRole: 'caregiver',
        targetUserId: cgLink.caregiver_user_id,
        eventType: 'med_administered',
        severity: 'info',
        title: `Medication Confirmed (${patient.full_name})`,
        message: `${user.name} confirmed ${schedule.medication_name}: ${status}.`,
        relatedRecordId: admId,
      });
    }

    recordAudit({
      patientId,
      actor: user,
      action: 'MEDICATION_ADMIN_CONFIRMED',
      entityType: 'medication_administration',
      entityId: admId,
      details: `${schedule.medication_name} marked ${status} by ${user.name}${reportId ? ` (resolved report ${reportId})` : ''}`,
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: (err as Error).message });
    return;
  }

  const administration = db.prepare('SELECT * FROM medication_administrations WHERE id = ?').get(admId);
  res.status(201).json({ administration });
});

// Verify a pending missed-dose report directly (Nurse or Doctor ONLY)
app.post('/api/patients/:patientId/medications/reports/:reportId/verify', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { patientId, reportId } = req.params;
  if (!canRoleVerifyMedication(user.role)) {
    res.status(403).json({
      error: 'Permission denied. Only an authorized nurse or doctor can verify medication reports.',
    });
    return;
  }

  const access = checkPatientAccess(user, patientId, 'clinical_verify');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const { outcome, resolutionNote } = req.body as {
    outcome?: 'Administered' | 'Missed (Verified)' | 'Withheld';
    resolutionNote?: string;
  };

  const db = getDb();
  const report = db.prepare('SELECT * FROM medication_reports WHERE id = ? AND patient_id = ?').get(reportId, patientId) as unknown as MedicationReport | undefined;
  if (!report) {
    res.status(404).json({ error: 'Medication report not found.' });
    return;
  }

  const now = new Date().toISOString();
  const patient = getPatientById(patientId)!;
  const finalOutcome = outcome || 'Missed (Verified)';

  db.exec('BEGIN TRANSACTION;');
  try {
    db.prepare(`
      UPDATE medication_reports
      SET status = 'Verified', verified_by_id = ?, verified_by_name = ?, verified_at = ?, resolution_note = ?
      WHERE id = ? AND patient_id = ?
    `).run(user.id, user.name, now, resolutionNote || `Verified as ${finalOutcome}`, reportId, patientId);

    if (report.schedule_id) {
      const admId = newId('adm');
      db.prepare(`
        INSERT INTO medication_administrations (
          id, patient_id, schedule_id, medication_name, scheduled_for, status,
          confirmed_by_id, confirmed_by_name, confirmed_by_role, notes, confirmed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        admId,
        patientId,
        report.schedule_id,
        report.medication_name,
        report.time_slot || 'Reported slot',
        finalOutcome,
        user.id,
        user.name,
        user.role,
        resolutionNote || `Verified from missed-dose report ${reportId}`,
        now
      );
    }

    createNotification({
      patientId,
      targetRole: 'doctor',
      targetUserId: patient.assigned_doctor_id,
      eventType: 'med_administered',
      severity: finalOutcome === 'Missed (Verified)' ? 'warning' : 'info',
      title: `Medication Report Verified (${patient.full_name})`,
      message: `${user.name} verified ${report.medication_name}: ${finalOutcome}.`,
      relatedRecordId: reportId,
    });

    recordAudit({
      patientId,
      actor: user,
      action: 'MISSED_DOSE_VERIFIED',
      entityType: 'medication_report',
      entityId: reportId,
      details: `Verified by ${user.name} as ${finalOutcome}`,
    });

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(500).json({ error: (err as Error).message });
    return;
  }

  const updated = db.prepare('SELECT * FROM medication_reports WHERE id = ?').get(reportId);
  res.json({ report: updated });
});

// Nursing Log
app.get('/api/patients/:patientId/nursing', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId, 'nursing');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const db = getDb();
  const records = db.prepare('SELECT * FROM nursing_observations WHERE patient_id = ? ORDER BY created_at DESC').all(patientId);
  res.json({ records });
});

app.post('/api/patients/:patientId/nursing', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  if (user.role !== 'nurse' && user.role !== 'doctor') {
    res.status(403).json({ error: 'Only authorized nurses or doctors can save verified nursing observations.' });
    return;
  }
  const access = checkPatientAccess(user, patientId, 'nursing');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const {
    systolic_bp,
    diastolic_bp,
    heart_rate,
    temperature_c,
    oxygen_saturation,
    care_activity,
    shift_note,
    original_transcript,
    source,
  } = req.body as Partial<NursingObservation>;

  if (!shift_note || shift_note.trim().length === 0) {
    res.status(400).json({ error: 'shift_note is required.' });
    return;
  }

  const db = getDb();
  const patient = getPatientById(patientId)!;
  const id = newId('nur');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO nursing_observations (
      id, patient_id, nurse_id, nurse_name, systolic_bp, diastolic_bp,
      heart_rate, temperature_c, oxygen_saturation, care_activity,
      shift_note, original_transcript, source, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?)
  `).run(
    id,
    patientId,
    user.id,
    user.name,
    systolic_bp ?? null,
    diastolic_bp ?? null,
    heart_rate ?? null,
    temperature_c ?? null,
    oxygen_saturation ?? null,
    care_activity ?? 'Routine nursing observation',
    shift_note.trim(),
    original_transcript ?? shift_note.trim(),
    source ?? 'Nurse manual entry',
    now
  );

  createNotification({
    patientId,
    targetRole: 'doctor',
    targetUserId: patient.assigned_doctor_id,
    eventType: 'nursing_observation',
    severity: 'info',
    title: `Nursing Log Updated (${patient.full_name})`,
    message: shift_note.trim(),
    relatedRecordId: id,
  });

  recordAudit({
    patientId,
    actor: user,
    action: 'NURSING_OBSERVATION_SAVED',
    entityType: 'nursing_observation',
    entityId: id,
    details: shift_note.trim(),
  });

  const record = db.prepare('SELECT * FROM nursing_observations WHERE id = ?').get(id);
  res.status(201).json({ record });
});

// Physiotherapy & Recovery
app.get('/api/patients/:patientId/physio', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId, 'physio');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const db = getDb();
  const records = db.prepare('SELECT * FROM physiotherapy_records WHERE patient_id = ? ORDER BY recorded_at DESC').all(patientId);
  res.json({ records });
});

app.post('/api/patients/:patientId/physio', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  if (user.role !== 'physiotherapist' && user.role !== 'doctor') {
    res.status(403).json({ error: 'Only authorized physiotherapists or doctors can save verified physiotherapy records.' });
    return;
  }
  const access = checkPatientAccess(user, patientId, 'physio');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const {
    activity,
    steps,
    duration_minutes,
    assistance_level,
    milestone_achieved,
    patient_difficulty,
    progress_notes,
    original_transcript,
    source,
  } = req.body as Partial<PhysiotherapyRecord>;

  if (!activity || !assistance_level || !progress_notes) {
    res.status(400).json({ error: 'activity, assistance_level, and progress_notes are required.' });
    return;
  }

  const db = getDb();
  const patient = getPatientById(patientId)!;
  const id = newId('phy');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO physiotherapy_records (
      id, patient_id, physio_id, physio_name, activity, steps, duration_minutes,
      assistance_level, milestone_achieved, patient_difficulty, progress_notes,
      original_transcript, source, status, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?)
  `).run(
    id,
    patientId,
    user.id,
    user.name,
    activity.trim(),
    steps ?? null,
    duration_minutes ?? null,
    assistance_level,
    milestone_achieved ?? null,
    patient_difficulty ?? null,
    progress_notes.trim(),
    original_transcript ?? progress_notes.trim(),
    source ?? 'Physiotherapist manual entry',
    now
  );

  createNotification({
    patientId,
    targetRole: 'doctor',
    targetUserId: patient.assigned_doctor_id,
    eventType: 'rehab_milestone',
    severity: 'info',
    title: `Physiotherapy Progress (${patient.full_name})`,
    message: `${activity}${steps ? ` — ${steps} steps` : ''} (${assistance_level})`,
    relatedRecordId: id,
  });

  const cgLink = db.prepare('SELECT caregiver_user_id, can_view_physio FROM caregiver_links WHERE patient_id = ?').get(patientId) as { caregiver_user_id: string; can_view_physio: number } | undefined;
  if (cgLink && cgLink.can_view_physio) {
    createNotification({
      patientId,
      targetRole: 'caregiver',
      targetUserId: cgLink.caregiver_user_id,
      eventType: 'rehab_milestone',
      severity: 'info',
      title: `Rehab Milestone (${patient.full_name})`,
      message: `${activity}${steps ? ` — ${steps} steps` : ''} (${assistance_level})`,
      relatedRecordId: id,
    });
  }

  recordAudit({
    patientId,
    actor: user,
    action: 'PHYSIO_RECORD_SAVED',
    entityType: 'physiotherapy_record',
    entityId: id,
    details: `${activity} (${assistance_level})${steps ? `, ${steps} steps` : ''}`,
  });

  const record = db.prepare('SELECT * FROM physiotherapy_records WHERE id = ?').get(id);
  res.status(201).json({ record });
});

// Progress & Insights unified timeline + real-data chart series
app.get('/api/patients/:patientId/insights', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId, 'insights');
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }

  const db = getDb();
  const cgLink = access.caregiverLink;

  const observations =
    !cgLink || cgLink.can_view_journal
      ? (db.prepare(`SELECT * FROM observations WHERE patient_id = ? AND status != 'Cancelled' ORDER BY created_at DESC`).all(patientId) as unknown as ObservationRecord[])
      : [];

  const nursing =
    !cgLink || cgLink.can_view_nursing
      ? (db.prepare('SELECT * FROM nursing_observations WHERE patient_id = ? ORDER BY created_at DESC').all(patientId) as unknown as NursingObservation[])
      : [];

  const physio =
    !cgLink || cgLink.can_view_physio
      ? (db.prepare('SELECT * FROM physiotherapy_records WHERE patient_id = ? ORDER BY recorded_at DESC').all(patientId) as unknown as PhysiotherapyRecord[])
      : [];

  const medAdmins =
    !cgLink || cgLink.can_view_medications
      ? (db.prepare('SELECT * FROM medication_administrations WHERE patient_id = ? ORDER BY confirmed_at DESC').all(patientId) as unknown as MedicationAdministration[])
      : [];

  const medReports =
    !cgLink || cgLink.can_view_medications
      ? (db.prepare('SELECT * FROM medication_reports WHERE patient_id = ? ORDER BY created_at DESC').all(patientId) as unknown as MedicationReport[])
      : [];

  // Build real-data chart series (NEVER fabricate missing points)
  const painTrend = observations
    .filter((o) => o.pain_score !== null)
    .slice()
    .reverse()
    .map((o) => ({
      date: o.created_at.slice(0, 10),
      label: o.created_at.slice(5, 10),
      painScore: o.pain_score,
      location: o.body_location || 'General',
    }));

  const sleepMap: Record<string, number> = { Poor: 1, Fair: 2, Good: 3 };
  const sleepTrend = observations
    .filter((o) => o.sleep_quality && sleepMap[o.sleep_quality] !== undefined)
    .slice()
    .reverse()
    .map((o) => ({
      date: o.created_at.slice(0, 10),
      label: o.created_at.slice(5, 10),
      qualityScore: sleepMap[o.sleep_quality!],
      qualityLabel: o.sleep_quality,
    }));

  const mobilityTrend = physio
    .filter((p) => p.steps !== null)
    .slice()
    .reverse()
    .map((p) => ({
      date: p.recorded_at.slice(0, 10),
      label: p.recorded_at.slice(5, 10),
      steps: p.steps,
      activity: p.activity,
      assistance: p.assistance_level,
    }));

  // Unified chronological timeline
  type TimelineItem = {
    id: string;
    timestamp: string;
    section: string;
    title: string;
    detail: string;
    actor: string;
    status: string;
    isFlagged: boolean;
  };

  const timeline: TimelineItem[] = [
    ...observations.map((o) => ({
      id: o.id,
      timestamp: o.created_at,
      section: o.destination,
      title: `${o.category}${o.body_location ? ` · ${o.body_location}` : ''}`,
      detail: o.structured_observation,
      actor: `${o.speaker_name} (${o.speaker_role})`,
      status: o.status,
      isFlagged: Boolean(o.is_flagged),
    })),
    ...nursing.map((n) => ({
      id: n.id,
      timestamp: n.created_at,
      section: 'Nursing Log',
      title: n.care_activity || 'Nursing Observation',
      detail: `${n.systolic_bp && n.diastolic_bp ? `BP ${n.systolic_bp}/${n.diastolic_bp} mmHg · ` : ''}${n.shift_note}`,
      actor: n.nurse_name,
      status: n.status,
      isFlagged: false,
    })),
    ...physio.map((p) => ({
      id: p.id,
      timestamp: p.recorded_at,
      section: 'Physiotherapy & Recovery',
      title: `${p.activity}${p.steps !== null ? ` · ${p.steps} steps` : ''}`,
      detail: `${p.assistance_level} — ${p.progress_notes}`,
      actor: p.physio_name,
      status: p.status,
      isFlagged: false,
    })),
    ...medAdmins.map((m) => ({
      id: m.id,
      timestamp: m.confirmed_at,
      section: 'Medication Tracker',
      title: `${m.medication_name} (${m.status})`,
      detail: m.notes || `Scheduled for ${m.scheduled_for}`,
      actor: m.confirmed_by_name,
      status: 'Verified',
      isFlagged: false,
    })),
    ...medReports.map((r) => ({
      id: r.id,
      timestamp: r.created_at,
      section: 'Medication Tracker',
      title: `Missed-Dose Report: ${r.medication_name}`,
      detail: r.notes || r.original_transcript || 'Reported by patient',
      actor: r.reported_by_role,
      status: r.status,
      isFlagged: r.status === 'Reported – Pending Verification',
    })),
  ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  res.json({
    painTrend,
    sleepTrend,
    mobilityTrend,
    moodHistory: observations.filter((o) => o.category === 'Mood' || o.mood_state),
    timeline,
    adherenceSummary: {
      administeredCount: medAdmins.filter((a) => a.status === 'Administered').length,
      verifiedMissedCount: medAdmins.filter((a) => a.status === 'Missed (Verified)').length,
      pendingReportCount: medReports.filter((r) => r.status === 'Reported – Pending Verification').length,
    },
  });
});

// Caregiver sharing permissions management (Patient only)
app.patch('/api/patients/:patientId/caregiver-links/:linkId', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { patientId, linkId } = req.params;
  if (user.role !== 'patient' || user.linked_patient_id !== patientId) {
    res.status(403).json({ error: 'Only the patient may update caregiver sharing permissions.' });
    return;
  }

  const {
    can_view_journal,
    can_view_medications,
    can_view_nursing,
    can_view_physio,
    can_view_insights,
    can_add_observations,
  } = req.body as Record<string, boolean | number>;

  const db = getDb();
  const toBit = (val: boolean | number | undefined, fallback: number) =>
    val === undefined ? fallback : val ? 1 : 0;

  const existing = db.prepare('SELECT * FROM caregiver_links WHERE id = ? AND patient_id = ?').get(linkId, patientId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Caregiver link not found.' });
    return;
  }

  db.prepare(`
    UPDATE caregiver_links
    SET can_view_journal = ?,
        can_view_medications = ?,
        can_view_nursing = ?,
        can_view_physio = ?,
        can_view_insights = ?,
        can_add_observations = ?
    WHERE id = ? AND patient_id = ?
  `).run(
    toBit(can_view_journal, existing.can_view_journal),
    toBit(can_view_medications, existing.can_view_medications),
    toBit(can_view_nursing, existing.can_view_nursing),
    toBit(can_view_physio, existing.can_view_physio),
    toBit(can_view_insights, existing.can_view_insights),
    toBit(can_add_observations, existing.can_add_observations),
    linkId,
    patientId
  );

  recordAudit({
    patientId,
    actor: user,
    action: 'CAREGIVER_PERMISSIONS_UPDATED',
    entityType: 'caregiver_link',
    entityId: linkId,
    details: 'Patient updated caregiver sharing permissions',
  });

  const updated = db.prepare('SELECT * FROM caregiver_links WHERE id = ?').get(linkId);
  res.json({ caregiverLink: updated });
});

// Notifications endpoint (scoped by role and accessible patients)
app.get('/api/notifications', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const accessiblePatients = getAccessiblePatientsForUser(user);
  const patientIds = accessiblePatients.map((p) => p.id);
  if (patientIds.length === 0) {
    res.json({ notifications: [] });
    return;
  }

  const db = getDb();
  const placeholders = patientIds.map(() => '?').join(', ');
  const notifications = db.prepare(`
    SELECT * FROM notifications
    WHERE patient_id IN (${placeholders})
      AND (target_role = ? OR target_user_id = ?)
    ORDER BY created_at DESC
    LIMIT 40
  `).all(...patientIds, user.role, user.id);

  res.json({ notifications });
});

app.patch('/api/notifications/:id/read', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND (target_role = ? OR target_user_id = ?)').run(
    req.params.id,
    user.role,
    user.id
  );
  res.json({ ok: true });
});

// Audit logs (authorized clinicians & patient)
app.get('/api/patients/:patientId/audit-logs', (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patientId = req.params.patientId;
  const access = checkPatientAccess(user, patientId);
  if (!access.allowed) {
    res.status(403).json({ error: access.reason });
    return;
  }
  if (user.role === 'caregiver') {
    res.status(403).json({ error: 'Detailed clinical audit logs are restricted to patients and clinicians.' });
    return;
  }

  const db = getDb();
  const logs = db.prepare('SELECT * FROM audit_logs WHERE patient_id = ? ORDER BY created_at DESC LIMIT 60').all(patientId);
  res.json({ logs });
});

// Serve built frontend in production / Docker (and fallback to SPA index.html)
const clientDistDir = path.resolve(process.cwd(), 'client', 'dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req: Request, res: Response) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'API route not found' });
      return;
    }
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
app.listen(PORT, '0.0.0.0', () => {
  console.log(`CareEcho server listening on http://0.0.0.0:${PORT}`);
});
