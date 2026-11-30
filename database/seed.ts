import { getDb } from './db.js';

function daysAgoIso(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function seedDatabaseIfEmpty(): void {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (row && row.cnt > 0) {
    return;
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Fictional Demo Users (labeled clearly as demonstration accounts)
    const insertUser = db.prepare(`
      INSERT INTO users (id, name, role, email, title, linked_patient_id, preferred_language, avatar_initials, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const users = [
      ['usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient', 'raghavendra.demo@careecho.local', 'Post-Op Lower Limb Recovery (Day 6)', 'CE-PAT-1001', 'en-IN', 'RR'],
      ['usr-pat-2', 'Meenakshi Sundaram (Demo Patient)', 'patient', 'meenakshi.demo@careecho.local', 'Neurological Rehabilitation Patient', 'CE-PAT-1002', 'ta-IN', 'MS'],
      ['usr-pat-3', 'Subhashini Kulkarni (Demo Patient)', 'patient', 'subhashini.demo@careecho.local', 'General Medical Recovery Patient', 'CE-PAT-1003', 'mr-IN', 'SK'],
      ['usr-doc-1', 'Dr. Ananya Deshmukh (Demo)', 'doctor', 'ananya.deshmukh@careecho.local', 'Attending Physician — Internal Medicine & Rehab', null, 'en-IN', 'AD'],
      ['usr-nur-1', 'Nurse Kavita Nair (Demo)', 'nurse', 'kavita.nair@careecho.local', 'Charge Ward Nurse — Recovery Unit', null, 'en-IN', 'KN'],
      ['usr-phy-1', 'Arjun Menon, PT (Demo)', 'physiotherapist', 'arjun.menon@careecho.local', 'Senior Rehabilitation Physiotherapist', null, 'en-IN', 'AM'],
      ['usr-cg-1', 'Priya Rao (Demo Caregiver)', 'caregiver', 'priya.rao@careecho.local', 'Daughter & Authorized Family Caregiver', 'CE-PAT-1001', 'en-IN', 'PR'],
    ];

    for (const u of users) {
      insertUser.run(...u);
    }

    // 2. Fictional Demo Patients
    const insertPatient = db.prepare(`
      INSERT INTO patients (id, user_id, full_name, age, gender, ward_room, care_context, primary_language, assigned_doctor_id, assigned_nurse_id, assigned_physio_id, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    insertPatient.run(
      'CE-PAT-1001',
      'usr-pat-1',
      'Raghavendra Rao',
      72,
      'Male',
      'Ward B · Room 204',
      'Postoperative recovery following lower-limb orthopedic surgery (Demo Record)',
      'en-IN',
      'usr-doc-1',
      'usr-nur-1',
      'usr-phy-1'
    );

    insertPatient.run(
      'CE-PAT-1002',
      'usr-pat-2',
      'Meenakshi Sundaram',
      64,
      'Female',
      'Neuro Rehab · Room 312',
      'Long-term neurological rehabilitation with gait and balance training (Demo Record)',
      'ta-IN',
      'usr-doc-1',
      'usr-nur-1',
      'usr-phy-1'
    );

    insertPatient.run(
      'CE-PAT-1003',
      'usr-pat-3',
      'Subhashini Kulkarni',
      58,
      'Female',
      'General Medical · Room 108',
      'General medical recovery requiring regular blood pressure and respiratory monitoring (Demo Record)',
      'mr-IN',
      'usr-doc-1',
      'usr-nur-1',
      'usr-phy-1'
    );

    // 3. Caregiver Links & Explicit Sharing Permissions
    // Priya Rao is ONLY linked to CE-PAT-1001 (her father). She cannot access CE-PAT-1002 or CE-PAT-1003.
    db.prepare(`
      INSERT INTO caregiver_links (id, patient_id, caregiver_user_id, relationship, can_view_journal, can_view_medications, can_view_nursing, can_view_physio, can_view_insights, can_add_observations)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('cg-link-1', 'CE-PAT-1001', 'usr-cg-1', 'Daughter', 1, 1, 0, 1, 1, 1);

    // 4. Configurable Escalation Rules (Prototype Demonstration Rule Set)
    const insertRule = db.prepare(`
      INSERT INTO escalation_rules (id, rule_name, keywords_json, severity, alert_message, enabled)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    const rules = [
      [
        'rule-breathing',
        'Severe Breathing Difficulty',
        JSON.stringify([
          'severe breathing difficulty',
          'cannot breathe',
          'hard to breathe',
          'difficulty breathing',
          'shortness of breath',
          'saans nahi aa rahi',
          'saans lene mein dikkat',
          'moochu vida mudiyala',
          'shwas ghyayla tras',
          'shash nite parchi na',
        ]),
        'urgent',
        'Potential urgent symptom reported (breathing difficulty). Please alert the responsible healthcare team immediately.',
      ],
      [
        'rule-chest-pain',
        'Chest Pain',
        JSON.stringify([
          'chest pain',
          'pain in chest',
          'tightness in chest',
          'seene mein dard',
          'chati mein dard',
          'nenju vali',
          'chhatit dukhtay',
          'buke byatha',
        ]),
        'urgent',
        'Potential urgent symptom reported (chest pain). Please alert the responsible healthcare team immediately.',
      ],
      [
        'rule-consciousness',
        'Loss of Consciousness / Fainting',
        JSON.stringify([
          'loss of consciousness',
          'fainted',
          'passed out',
          'unconscious',
          'behosh',
          'mayakkam',
        ]),
        'urgent',
        'Potential urgent symptom reported (loss of consciousness). Please alert the responsible healthcare team immediately.',
      ],
      [
        'rule-bleeding',
        'Severe Bleeding',
        JSON.stringify([
          'severe bleeding',
          'heavy bleeding',
          'bleeding a lot',
          'bahut khoon',
          'raththam',
          'rakta',
        ]),
        'urgent',
        'Potential urgent symptom reported (severe bleeding). Please alert the responsible healthcare team immediately.',
      ],
    ];
    for (const r of rules) {
      insertRule.run(...r);
    }

    // 5. Historical Observations across 7 days (Real DB records driving charts & timelines)
    const insertObs = db.prepare(`
      INSERT INTO observations (
        id, patient_id, speaker_id, speaker_name, speaker_role, category, destination,
        body_location, pain_score, sleep_quality, mood_state, change_direction,
        structured_observation, structured_data_json, original_transcript, language,
        source, status, is_flagged, flag_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedObservations: Array<Array<string | number | null>> = [
      // Patient 1 (CE-PAT-1001) - 6 days of gradual recovery
      [
        'obs-101', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Pain', 'Patient Journal', 'Left leg', 7, null, null, 'Worsened',
        'Left leg pain rated 7/10 after dressing change.', JSON.stringify({ demo: true }),
        'My left leg is aching quite a lot today, around 7 out of 10.', 'en-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(6, 9, 15), daysAgoIso(6, 9, 16),
      ],
      [
        'obs-102', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Sleep', 'Patient Journal', null, null, 'Poor', null, null,
        'Poor sleep due to postoperative stiffness.', JSON.stringify({ demo: true }),
        'I could not sleep well last night because my leg felt stiff.', 'en-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(5, 8, 30), daysAgoIso(5, 8, 32),
      ],
      [
        'obs-103', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Pain', 'Patient Journal', 'Left leg', 6, null, null, 'Improved',
        'Left leg pain reduced slightly to 6/10.', JSON.stringify({ demo: true }),
        'Aaj left leg mein pain thoda kam hai, maybe 6 out of 10.', 'hi-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(4, 10, 0), daysAgoIso(4, 10, 2),
      ],
      [
        'obs-104', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Mood', 'Patient Journal', null, null, null, 'Calm', 'Improved',
        'Feeling calmer and more hopeful after walking with support.', JSON.stringify({ demo: true }),
        'Feeling much calmer today after the morning walk.', 'en-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(3, 15, 20), daysAgoIso(3, 15, 21),
      ],
      [
        'obs-105', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Pain', 'Patient Journal', 'Left leg', 5, null, null, 'Improved',
        'Left leg discomfort easing to 5/10 in the morning.', JSON.stringify({ demo: true }),
        'Morning pain is down to 5 out of 10 in my left leg.', 'en-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(2, 9, 45), daysAgoIso(2, 9, 46),
      ],
      [
        'obs-106', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Sleep', 'Patient Journal', null, null, 'Fair', null, 'Improved',
        'Slept for 5 hours with only one brief wake-up.', JSON.stringify({ demo: true }),
        'Raat ko neend better thi, slept around 5 hours.', 'hi-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(1, 7, 45), daysAgoIso(1, 7, 46),
      ],
      [
        'obs-107', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient',
        'Pain', 'Patient Journal', 'Left leg', 3, null, null, 'Improved',
        'Left leg pain decreased further to 3/10 today.', JSON.stringify({ demo: true }),
        'My left leg hurts much less today, about 3 out of 10.', 'en-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(0, 8, 15), daysAgoIso(0, 8, 16),
      ],
      [
        'obs-108', 'CE-PAT-1001', 'usr-cg-1', 'Priya Rao (Demo Caregiver)', 'caregiver',
        'General notes', 'Caregiver Portal', null, null, null, 'Cheerful', 'Improved',
        'Appetite improved; ate full breakfast and drank warm water.', JSON.stringify({ demo: true }),
        'Father finished his full breakfast happily this morning.', 'en-IN',
        'Caregiver entry', 'Confirmed', 0, null, daysAgoIso(0, 9, 10), daysAgoIso(0, 9, 10),
      ],

      // Patient 2 (CE-PAT-1002) - Neurological rehab
      [
        'obs-201', 'CE-PAT-1002', 'usr-pat-2', 'Meenakshi Sundaram (Demo Patient)', 'patient',
        'Symptoms', 'Patient Journal', 'Right hand', null, null, null, 'Unchanged',
        'Mild tingling reported in right fingers during morning stretch.', JSON.stringify({ demo: true }),
        'Right hand fingers konjam tingling ah irukku.', 'ta-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(3, 10, 0), daysAgoIso(3, 10, 2),
      ],
      [
        'obs-202', 'CE-PAT-1002', 'usr-pat-2', 'Meenakshi Sundaram (Demo Patient)', 'patient',
        'Sleep', 'Patient Journal', null, null, 'Good', null, 'Improved',
        'Restful sleep reported overnight.', JSON.stringify({ demo: true }),
        'Innaiku nalla thoonginen, feeling fresher.', 'ta-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(1, 8, 0), daysAgoIso(1, 8, 1),
      ],
      [
        'obs-203', 'CE-PAT-1002', 'usr-pat-2', 'Meenakshi Sundaram (Demo Patient)', 'patient',
        'Mood', 'Patient Journal', null, null, null, 'Motivated', 'Improved',
        'Feeling encouraged after standing balance exercise.', JSON.stringify({ demo: true }),
        'Innaiku konjam better ah irukku, balance feels steadier.', 'ta-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(0, 9, 30), daysAgoIso(0, 9, 31),
      ],

      // Patient 3 (CE-PAT-1003) - General medical recovery
      [
        'obs-301', 'CE-PAT-1003', 'usr-pat-3', 'Subhashini Kulkarni (Demo Patient)', 'patient',
        'Symptoms', 'Patient Journal', 'Throat', null, null, null, 'Improved',
        'Dry cough has reduced compared to yesterday evening.', JSON.stringify({ demo: true }),
        'Khokla kal peksha kami aahe aaj.', 'mr-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(2, 11, 0), daysAgoIso(2, 11, 1),
      ],
      [
        'obs-302', 'CE-PAT-1003', 'usr-pat-3', 'Subhashini Kulkarni (Demo Patient)', 'patient',
        'Pain', 'Patient Journal', 'Upper back', 4, null, null, 'Improved',
        'Mild upper back soreness rated 4/10 after coughing.', JSON.stringify({ demo: true }),
        'Pathit thoda dukhtay, around 4 out of 10.', 'mr-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(1, 10, 15), daysAgoIso(1, 10, 16),
      ],
      [
        'obs-303', 'CE-PAT-1003', 'usr-pat-3', 'Subhashini Kulkarni (Demo Patient)', 'patient',
        'Sleep', 'Patient Journal', null, null, 'Good', null, 'Improved',
        'Slept comfortably through the night without coughing episodes.', JSON.stringify({ demo: true }),
        'Kal raatri shant zop lagli.', 'mr-IN',
        'Patient voice entry', 'Confirmed', 0, null, daysAgoIso(0, 8, 20), daysAgoIso(0, 8, 21),
      ],
    ];

    for (const o of seedObservations) {
      insertObs.run(...o);
    }

    // 6. Fictional Prescribed Medication Schedules (Demonstration Records Only)
    const insertSchedule = db.prepare(`
      INSERT INTO medication_schedules (id, patient_id, medication_name, dosage, schedule_time, time_slot, instructions, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const schedules = [
      ['med-101', 'CE-PAT-1001', 'Demo Analgesic Tablet A', '500 mg (1 tablet)', '08:00', 'Morning', 'Take after breakfast with water (Demo prescription record)'],
      ['med-102', 'CE-PAT-1001', 'Demo Anti-Inflammatory Tablet B', '1 tablet', '14:00', 'Afternoon', 'Take after lunch (Demo prescription record)'],
      ['med-103', 'CE-PAT-1001', 'Demo Evening Bone Support Cap', '1 capsule', '20:30', 'Night', 'Take before bedtime with warm water (Demo prescription record)'],

      ['med-201', 'CE-PAT-1002', 'Demo Neuro Care Tablet C', '1 tablet', '08:30', 'Morning', 'Take with morning meal (Demo prescription record)'],
      ['med-202', 'CE-PAT-1002', 'Demo Vitamin Complex D', '1 capsule', '13:30', 'Afternoon', 'Take after lunch (Demo prescription record)'],

      ['med-301', 'CE-PAT-1003', 'Demo BP Support Tablet E', '1 tablet', '07:30', 'Morning', 'Take before breakfast; monitor BP (Demo prescription record)'],
      ['med-302', 'CE-PAT-1003', 'Demo Cough Relief Syrup F', '10 ml', '21:00', 'Night', 'Take at bedtime (Demo prescription record)'],
    ];
    for (const s of schedules) {
      insertSchedule.run(...s);
    }

    // 7. Medication Administration History
    const insertAdmin = db.prepare(`
      INSERT INTO medication_administrations (id, patient_id, schedule_id, medication_name, scheduled_for, status, confirmed_by_id, confirmed_by_name, confirmed_by_role, notes, confirmed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAdmin.run('adm-101', 'CE-PAT-1001', 'med-101', 'Demo Analgesic Tablet A', '08:00 (Today)', 'Administered', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 'nurse', 'Taken after breakfast without nausea.', daysAgoIso(0, 8, 15));
    insertAdmin.run('adm-102', 'CE-PAT-1001', 'med-102', 'Demo Anti-Inflammatory Tablet B', '14:00 (Yesterday)', 'Administered', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 'nurse', 'Confirmed during afternoon ward round.', daysAgoIso(1, 14, 15));
    insertAdmin.run('adm-201', 'CE-PAT-1002', 'med-201', 'Demo Neuro Care Tablet C', '08:30 (Today)', 'Administered', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 'nurse', 'Administered smoothly with water.', daysAgoIso(0, 8, 40));
    insertAdmin.run('adm-301', 'CE-PAT-1003', 'med-301', 'Demo BP Support Tablet E', '07:30 (Today)', 'Administered', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 'nurse', 'Pre-breakfast dose confirmed.', daysAgoIso(0, 7, 35));

    // 8. Seed one pending missed-dose report for Patient 3 so Nurse review workflow is immediately visible too
    db.prepare(`
      INSERT INTO medication_reports (id, patient_id, schedule_id, medication_name, time_slot, reported_by_id, reported_by_role, original_transcript, notes, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'mrep-301',
      'CE-PAT-1003',
      'med-302',
      'Demo Cough Relief Syrup F',
      'Night',
      'usr-pat-3',
      'patient',
      'I think I forgot my night syrup yesterday.',
      'Patient reported possible missed night dose from yesterday.',
      'Reported – Pending Verification',
      daysAgoIso(0, 8, 5)
    );

    // 9. Nursing Observations & Vitals
    const insertNursing = db.prepare(`
      INSERT INTO nursing_observations (id, patient_id, nurse_id, nurse_name, systolic_bp, diastolic_bp, heart_rate, temperature_c, oxygen_saturation, care_activity, shift_note, original_transcript, source, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertNursing.run('nur-101', 'CE-PAT-1001', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 124, 78, 74, 36.8, 98, 'Surgical site dressing check', 'Incision clean and dry; swelling visibly reduced.', 'BP is 124 over 78, heart rate 74, dressing dry.', 'Nurse voice entry', 'Verified', daysAgoIso(1, 16, 0));
    insertNursing.run('nur-102', 'CE-PAT-1001', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 120, 80, 72, 36.7, 98, 'Morning vitals & mobility check', 'Stable vitals; patient comfortable at rest.', 'The patient blood pressure is 120 over 80, oxygen 98 percent.', 'Nurse voice entry', 'Verified', daysAgoIso(0, 7, 50));
    insertNursing.run('nur-201', 'CE-PAT-1002', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 128, 82, 76, 36.6, 97, 'Neurological check', 'Alert and oriented; speech clearer during morning greeting.', 'Vitals stable at 128 over 82.', 'Nurse manual entry', 'Verified', daysAgoIso(0, 8, 25));
    insertNursing.run('nur-301', 'CE-PAT-1003', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 136, 86, 80, 37.1, 96, 'Respiratory & BP check', 'Mildly elevated BP noted; breathing calm at rest.', 'Blood pressure 136 over 86, saturation 96.', 'Nurse voice entry', 'Verified', daysAgoIso(0, 7, 25));

    // 10. Physiotherapy & Recovery Records
    const insertPhysio = db.prepare(`
      INSERT INTO physiotherapy_records (id, patient_id, physio_id, physio_name, activity, steps, duration_minutes, assistance_level, milestone_achieved, patient_difficulty, progress_notes, original_transcript, source, status, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPhysio.run('phy-101', 'CE-PAT-1001', 'usr-phy-1', 'Arjun Menon, PT (Demo)', 'Bedside standing & ankle pumps', 4, 15, 'Moderate Assistance', 'First weight-bearing stand', 'Mild stiffness in left knee', 'Tolerated standing beside bed with walker.', 'Patient stood with walker and took 4 steps.', 'Physiotherapist voice entry', 'Verified', daysAgoIso(4, 11, 30));
    insertPhysio.run('phy-102', 'CE-PAT-1001', 'usr-phy-1', 'Arjun Menon, PT (Demo)', 'Assisted corridor walking', 12, 20, 'Moderate Assistance', '12 steps with walker', 'Minimal fatigue', 'Steady gait pattern improving.', 'Walked 12 steps with moderate assistance.', 'Physiotherapist voice entry', 'Verified', daysAgoIso(2, 11, 15));
    insertPhysio.run('phy-103', 'CE-PAT-1001', 'usr-phy-1', 'Arjun Menon, PT (Demo)', 'Assisted walking & knee flexion', 24, 25, 'Minimal Assistance', '24 steps with minimal support', 'None reported', 'Noticeable improvement in knee bend and confidence.', 'Patient walked 24 steps with minimal assistance today.', 'Physiotherapist voice entry', 'Verified', daysAgoIso(0, 10, 30));

    insertPhysio.run('phy-201', 'CE-PAT-1002', 'usr-phy-1', 'Arjun Menon, PT (Demo)', 'Supported standing balance', 8, 20, 'Moderate Assistance', '3-minute supported stand', 'Mild right-side fatigue', 'Good posture alignment during balance drill.', 'Stood for 3 minutes and walked 8 steps with assistance.', 'Physiotherapist voice entry', 'Verified', daysAgoIso(2, 15, 0));
    insertPhysio.run('phy-202', 'CE-PAT-1002', 'usr-phy-1', 'Arjun Menon, PT (Demo)', 'Parallel bar walking', 16, 25, 'Minimal Assistance', '16 steps in parallel bars', 'Slight hesitation on turns', 'Improved weight shift onto right leg.', 'Walked 16 steps in parallel bars with minimal assistance.', 'Physiotherapist voice entry', 'Verified', daysAgoIso(0, 11, 0));

    // 11. Notifications
    const insertNotif = db.prepare(`
      INSERT INTO notifications (id, patient_id, target_role, target_user_id, event_type, severity, title, message, related_record_id, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    insertNotif.run('not-101', 'CE-PAT-1001', 'doctor', 'usr-doc-1', 'new_observation', 'info', 'Patient Pain Update (CE-PAT-1001)', 'Raghavendra Rao reported left leg pain decreased to 3/10.', 'obs-107', daysAgoIso(0, 8, 17));
    insertNotif.run('not-102', 'CE-PAT-1001', 'caregiver', 'usr-cg-1', 'rehab_milestone', 'info', 'Rehabilitation Milestone', 'Raghavendra Rao walked 24 steps with minimal assistance.', 'phy-103', daysAgoIso(0, 10, 32));
    insertNotif.run('not-301', 'CE-PAT-1003', 'nurse', 'usr-nur-1', 'missed_dose', 'warning', 'Missed Dose Reported – Pending Verification', 'Subhashini Kulkarni reported possibly missing Demo Cough Relief Syrup F (Night).', 'mrep-301', daysAgoIso(0, 8, 6));

    // 12. Audit Logs
    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (id, patient_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAudit.run('aud-101', 'CE-PAT-1001', 'usr-pat-1', 'Raghavendra Rao (Demo Patient)', 'patient', 'OBSERVATION_CONFIRMED', 'observation', 'obs-107', 'Confirmed voice observation: Left leg pain 3/10 (Demo seed)', daysAgoIso(0, 8, 16));
    insertAudit.run('aud-102', 'CE-PAT-1001', 'usr-nur-1', 'Nurse Kavita Nair (Demo)', 'nurse', 'MEDICATION_ADMIN_CONFIRMED', 'medication_administration', 'adm-101', 'Confirmed administration of Demo Analgesic Tablet A (08:00)', daysAgoIso(0, 8, 15));
    insertAudit.run('aud-103', 'CE-PAT-1001', 'usr-phy-1', 'Arjun Menon, PT (Demo)', 'physiotherapist', 'PHYSIO_RECORD_VERIFIED', 'physiotherapy_record', 'phy-103', 'Verified 24 steps walking milestone', daysAgoIso(0, 10, 30));
    insertAudit.run('aud-301', 'CE-PAT-1003', 'usr-pat-3', 'Subhashini Kulkarni (Demo Patient)', 'patient', 'MISSED_DOSE_REPORTED', 'medication_report', 'mrep-301', 'Reported possible missed night syrup – Pending Verification', daysAgoIso(0, 8, 5));

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
