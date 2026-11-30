import crypto from 'node:crypto';
import { getDb } from '../database/db.js';
import type {
  EscalationMatch,
  ExtractedObservationDraft,
  ExtractionResponse,
  MedicationSchedule,
  ObservationCategory,
  ObservationDestination,
  ObservationRecord,
  SupportedLanguage,
  UserRole,
} from '../shared/types.js';

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50,
  ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
};

function normalizeNumberWords(text: string): string {
  let result = text;
  // Compound tens like "twenty four"
  result = result.replace(/\b(twenty|thirty|forty|fifty)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/gi, (_, tens, ones) => {
    const t = NUMBER_WORDS[tens.toLowerCase()] ?? 0;
    const o = NUMBER_WORDS[ones.toLowerCase()] ?? 0;
    return String(t + o);
  });
  result = result.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|ek|do|teen|char|paanch|chhe|saat|aath|nau|das)\b/gi, (m) => {
    const val = NUMBER_WORDS[m.toLowerCase()];
    return val !== undefined ? String(val) : m;
  });
  return result;
}

const BODY_LOCATION_PATTERNS: Array<[RegExp, string]> = [
  [/\b(left leg|baayan pair|baya pair|left kaal|डावा पाय|बायां पैर|बांया पैर)\b/i, 'Left leg'],
  [/\b(right leg|daayan pair|daya pair|right kaal|उजवा पाय|दायां पैर)\b/i, 'Right leg'],
  [/\b(left knee|left ghutna)\b/i, 'Left knee'],
  [/\b(right knee|right ghutna)\b/i, 'Right knee'],
  [/\b(knee|ghutna|mutti|गुडघा|घुटना)\b/i, 'Knee'],
  [/\b(left arm|left hand|left haath)\b/i, 'Left arm / hand'],
  [/\b(right arm|right hand|right haath)\b/i, 'Right arm / hand'],
  [/\b(upper back)\b/i, 'Upper back'],
  [/\b(lower back|kamar)\b/i, 'Lower back'],
  [/\b(back|path|pathit|peeth|मुदुगु|पीठ|पाठ)\b/i, 'Back'],
  [/\b(shoulder|kandha|khanda)\b/i, 'Shoulder'],
  [/\b(neck|gardan)\b/i, 'Neck'],
  [/\b(head|sar|sir|thalai|डोकं|सिर|মাথা)\b/i, 'Head'],
  [/\b(throat|gala|gasha)\b/i, 'Throat'],
  [/\b(chest|seena|chati|chhati|nenju|बुक|छाती|सीने)\b/i, 'Chest'],
  [/\b(stomach|abdomen|pet|vayiru|पोट|पेट)\b/i, 'Abdomen'],
  [/\b(ankle|takhna)\b/i, 'Ankle'],
  [/\b(foot|feet|pair|paay|kaal)\b/i, 'Foot / Leg'],
  [/\b(leg)\b/i, 'Leg'],
];

function detectBodyLocation(clause: string): string | null {
  for (const [regex, label] of BODY_LOCATION_PATTERNS) {
    if (regex.test(clause)) {
      return label;
    }
  }
  return null;
}

function detectChangeDirection(clause: string): 'Improved' | 'Worsened' | 'Unchanged' | null {
  const lower = clause.toLowerCase();
  if (/\b(less|reduced|decreased|better|improved|easing|lower|kam|thoda kam|kami|kom|konjam better|pehle se kam|सुधार|कम)\b/i.test(lower) || /कम|कमी|सुधार|better|নিরাময়|কম/.test(clause)) {
    return 'Improved';
  }
  if (/\b(more|worse|worsened|increased|higher|severe|intense|badh|zyada|jyada|adhikam|jast|beshi|जास्त|बढ़)\b/i.test(lower) || /ज्यादा|बढ़|जास्त|বেশি/.test(clause)) {
    return 'Worsened';
  }
  if (/\b(same|unchanged|still|constant|barabar)\b/i.test(lower)) {
    return 'Unchanged';
  }
  return null;
}

function extractExplicitPainScore(clause: string): number | null {
  const normalized = normalizeNumberWords(clause);
  // Only extract when an explicit 0-10 score pattern is present; never invent a score!
  const patterns = [
    /\b(\d{1,2})\s*(?:out of|\/)\s*10\b/i,
    /\bpain\s*(?:level|score|is|at|around|about)?\s*(?:of|:)?\s*(\d{1,2})\b/i,
    /\b(?:rated|rating|score)\s*(?:at|of|is)?\s*(\d{1,2})\b/i,
  ];
  for (const p of patterns) {
    const match = normalized.match(p);
    if (match) {
      const val = Number.parseInt(match[1], 10);
      if (!Number.isNaN(val) && val >= 0 && val <= 10) {
        return val;
      }
    }
  }
  return null;
}

function detectUnclearTerms(text: string): string[] {
  const unclear: string[] = [];
  const bracketed = text.match(/\[(?:unclear|inaudible|\?+)[^\]]*\]|\?\?\?|\(\?\)/gi);
  if (bracketed) {
    unclear.push(...bracketed);
  }
  return Array.from(new Set(unclear));
}

export function checkEscalationRules(text: string): EscalationMatch[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM escalation_rules WHERE enabled = 1').all() as Array<{
    id: string;
    rule_name: string;
    keywords_json: string;
    severity: string;
    alert_message: string;
  }>;

  const lower = text.toLowerCase();
  const matches: EscalationMatch[] = [];

  for (const rule of rows) {
    let keywords: string[] = [];
    try {
      keywords = JSON.parse(rule.keywords_json) as string[];
    } catch {
      keywords = [];
    }
    for (const kw of keywords) {
      if (lower.includes(kw.toLowerCase())) {
        matches.push({
          ruleId: rule.id,
          ruleName: rule.rule_name,
          severity: 'urgent',
          matchedPhrase: kw,
          alertMessage: rule.alert_message,
        });
        break;
      }
    }
  }
  return matches;
}

function isRetrievalQuery(text: string): boolean {
  const lower = text.toLowerCase().trim();
  return (
    /\b(how has|how did|what happened|show me|summary|summarize|trend|history|past week|this week|last 7 days|pichle hafte|kaisa raha)\b/i.test(lower) &&
    /\b(pain|sleep|mood|mobility|recovery|symptoms|observations|status|records|dard|neend)\b/i.test(lower)
  );
}

function splitIntoClauses(transcript: string): string[] {
  // Split on sentence boundaries and contrast/conjunction markers when each side is substantive
  const cleaned = transcript.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const rawParts = cleaned
    .split(/(?<=[.!?।])\s+|,\s*(?:but|and|yet|however|also|lekin|aur|par|aani)\s+|\s+\b(?:but|however|lekin|parantu)\b\s+/i)
    .map((p) => p.replace(/^[,.\s]+|[,.\s]+$/g, '').trim())
    .filter((p) => p.length > 2);

  // Also split "A and B" if both sides represent different health domains (e.g. pain + sleep)
  const finalClauses: string[] = [];
  for (const part of rawParts) {
    const andMatch = part.split(/\s+\band\b\s+/i);
    if (andMatch.length === 2 && andMatch[0].length > 8 && andMatch[1].length > 8) {
      const firstHasDomain = hasDistinctDomain(andMatch[0]);
      const secondHasDomain = hasDistinctDomain(andMatch[1]);
      if (firstHasDomain && secondHasDomain && firstHasDomain !== secondHasDomain) {
        finalClauses.push(andMatch[0].trim(), andMatch[1].trim());
        continue;
      }
    }
    finalClauses.push(part);
  }

  return finalClauses.length > 0 ? finalClauses : [cleaned];
}

function hasDistinctDomain(clause: string): string | null {
  if (/\b(pain|hurt|hurts|ache|sore|dard|dukh|dukhtay|vali)\b/i.test(clause) || /दर्द/.test(clause)) return 'pain';
  if (/\b(sleep|slept|insomnia|neend|thoong|zop|ghoom)\b/i.test(clause) || /नींद|झोप|ঘুম/.test(clause)) return 'sleep';
  if (/\b(missed|forgot|skipped|tablet|medicine|pill|dose|capsule|syrup|dawai|goli)\b/i.test(clause)) return 'med';
  if (/\b(bp|blood pressure|heart rate|pulse|oxygen|spo2|temperature|temp)\b/i.test(clause)) return 'vitals';
  if (/\b(walked|walk|steps|exercise|physio|balance|standing)\b/i.test(clause)) return 'physio';
  if (/\b(mood|happy|sad|anxious|calm|tired|hopeful)\b/i.test(clause)) return 'mood';
  return null;
}

function extractVitals(clause: string): Record<string, number> {
  const normalized = normalizeNumberWords(clause);
  const vitals: Record<string, number> = {};

  const bpMatch = normalized.match(/\b(\d{2,3})\s*(?:over|\/|by)\s*(\d{2,3})\b/i);
  if (bpMatch) {
    vitals.systolic_bp = Number.parseInt(bpMatch[1], 10);
    vitals.diastolic_bp = Number.parseInt(bpMatch[2], 10);
  }

  const hrMatch = normalized.match(/\b(?:heart rate|pulse|hr)\s*(?:is|of|at|:)?\s*(\d{2,3})\b/i);
  if (hrMatch) {
    vitals.heart_rate = Number.parseInt(hrMatch[1], 10);
  }

  const spo2Match = normalized.match(/\b(?:oxygen|spo2|saturation|o2)\s*(?:is|of|at|:)?\s*(\d{2,3})\s*%?/i);
  if (spo2Match) {
    vitals.oxygen_saturation = Number.parseInt(spo2Match[1], 10);
  }

  const tempMatch = normalized.match(/\b(?:temperature|temp)\s*(?:is|of|at|:)?\s*(\d{2}(?:\.\d)?)\b/i);
  if (tempMatch) {
    vitals.temperature_c = Number.parseFloat(tempMatch[1]);
  }

  return vitals;
}

function extractPhysioData(clause: string): {
  activity: string;
  steps: number | null;
  duration_minutes: number | null;
  assistance_level: string;
} {
  const normalized = normalizeNumberWords(clause);
  const stepsMatch = normalized.match(/\b(\d+)\s*(?:steps?|kad[ae]m)\b/i);
  const durationMatch = normalized.match(/\b(\d+)\s*(?:minutes?|mins?)\b/i);

  let activity = 'Rehabilitation exercise';
  if (/\b(walk|walked|walking)\b/i.test(clause)) activity = 'Walking';
  else if (/\b(stand|standing|balance)\b/i.test(clause)) activity = 'Standing & balance';
  else if (/\b(stretch|stretching|flexion|knee bend)\b/i.test(clause)) activity = 'Mobility & stretching';

  let assistance_level = 'Minimal Assistance';
  if (/\b(independent|without assistance|on own|no help|bina sahare)\b/i.test(clause)) {
    assistance_level = 'Independent';
  } else if (/\b(full assistance|complete support|total assistance)\b/i.test(clause)) {
    assistance_level = 'Full Assistance';
  } else if (/\b(moderate assistance|walker|parallel bar)\b/i.test(clause)) {
    assistance_level = 'Moderate Assistance';
  } else if (/\b(with assistance|assisted|support|help|sahare)\b/i.test(clause)) {
    assistance_level = 'Required';
  }

  return {
    activity,
    steps: stepsMatch ? Number.parseInt(stepsMatch[1], 10) : null,
    duration_minutes: durationMatch ? Number.parseInt(durationMatch[1], 10) : null,
    assistance_level,
  };
}

function buildRetrievalSummary(patientId: string, question: string): {
  question: string;
  answer: string;
  supporting_records: ObservationRecord[];
} {
  const db = getDb();
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 7);
  const cutoffIso = cutoff.toISOString();

  const records = db.prepare(`
    SELECT * FROM observations
    WHERE patient_id = ? AND created_at >= ? AND status != 'Cancelled'
    ORDER BY created_at DESC
  `).all(patientId, cutoffIso) as unknown as ObservationRecord[];

  const lower = question.toLowerCase();
  const focusPain = /\b(pain|dard|hurt|vali)\b/i.test(lower);
  const focusSleep = /\b(sleep|neend|thoong|zop)\b/i.test(lower);

  const filtered = records.filter((r) => {
    if (focusPain) return r.category === 'Pain' || r.pain_score !== null;
    if (focusSleep) return r.category === 'Sleep' || r.sleep_quality !== null;
    return true;
  });

  if (filtered.length === 0) {
    return {
      question,
      answer: 'No confirmed records matching that topic were found in the last 7 days for this patient. CareEcho only reports saved records and does not estimate missing history.',
      supporting_records: [],
    };
  }

  const painScores = filtered.filter((r) => r.pain_score !== null).map((r) => ({
    score: r.pain_score as number,
    date: r.created_at.slice(0, 10),
  }));

  if (focusPain && painScores.length >= 2) {
    const latest = painScores[0];
    const earliest = painScores[painScores.length - 1];
    const diff = latest.score - earliest.score;
    const trendText =
      diff < 0
        ? `Pain decreased from ${earliest.score}/10 (${earliest.date}) to ${latest.score}/10 (${latest.date}).`
        : diff > 0
          ? `Pain increased from ${earliest.score}/10 (${earliest.date}) to ${latest.score}/10 (${latest.date}).`
          : `Pain remained at ${latest.score}/10 across recent scored entries.`;
    return {
      question,
      answer: `Found ${filtered.length} pain-related observation(s) in the past 7 days. ${trendText}`,
      supporting_records: filtered,
    };
  }

  const latestObs = filtered[0];
  return {
    question,
    answer: `Found ${filtered.length} saved observation(s) in the past 7 days. Most recent (${latestObs.created_at.slice(0, 10)}): ${latestObs.structured_observation}`,
    supporting_records: filtered,
  };
}

export function analyzeTranscript(params: {
  transcript: string;
  language: SupportedLanguage;
  patientId: string;
  speakerRole: UserRole;
  unclearWordsFromClient?: string[];
}): ExtractionResponse {
  const { transcript, language, patientId, speakerRole, unclearWordsFromClient = [] } = params;
  const trimmed = transcript.trim();

  if (isRetrievalQuery(trimmed)) {
    const retrieval = buildRetrievalSummary(patientId, trimmed);
    return {
      intent: 'retrieval',
      transcript: trimmed,
      language,
      observations: [],
      escalation_alerts: [],
      clarification_prompt: null,
      has_unclear_terms: false,
      unclear_terms: [],
      retrieval_summary: retrieval,
    };
  }

  const db = getDb();
  const schedules = db.prepare('SELECT * FROM medication_schedules WHERE patient_id = ? AND active = 1').all(patientId) as unknown as MedicationSchedule[];

  const clauses = splitIntoClauses(trimmed);
  const allEscalations = checkEscalationRules(trimmed);
  const clientUnclear = Array.from(new Set([...detectUnclearTerms(trimmed), ...unclearWordsFromClient]));

  const drafts: ExtractedObservationDraft[] = [];

  for (const clause of clauses) {
    const lower = clause.toLowerCase();
    const clauseEscalation = checkEscalationRules(clause)[0] ?? null;
    const clauseUnclear = detectUnclearTerms(clause);

    // 1. Vital Signs (especially Nurse)
    const vitals = extractVitals(clause);
    if (
      Object.keys(vitals).length > 0 ||
      /\b(blood pressure|bp|heart rate|pulse|oxygen|spo2|temperature|vitals)\b/i.test(lower)
    ) {
      const parts: string[] = [];
      if (vitals.systolic_bp !== undefined && vitals.diastolic_bp !== undefined) {
        parts.push(`Blood pressure: ${vitals.systolic_bp}/${vitals.diastolic_bp} mmHg`);
      }
      if (vitals.heart_rate !== undefined) parts.push(`Heart rate: ${vitals.heart_rate} bpm`);
      if (vitals.oxygen_saturation !== undefined) parts.push(`SpO2: ${vitals.oxygen_saturation}%`);
      if (vitals.temperature_c !== undefined) parts.push(`Temp: ${vitals.temperature_c} °C`);

      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: 'Vital signs',
        destination: 'Nursing Log',
        body_location: null,
        pain_score: null,
        sleep_quality: null,
        mood_state: null,
        change_direction: null,
        structured_observation: parts.length > 0 ? parts.join(' · ') : `Vital signs note: ${clause}`,
        structured_data: vitals,
        status: 'Awaiting confirmation',
        clarification_question: parts.length === 0 ? 'Could you confirm the numeric vital sign reading?' : null,
        clarification_field: parts.length === 0 ? 'structured_observation' : null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
      });
      continue;
    }

    // 2. Physiotherapy & Mobility
    if (
      /\b(walk|walked|walking|steps?|exercise|physio|physiotherapy|rehab|balance|standing|walker|parallel bar|mobility)\b/i.test(lower)
    ) {
      const physio = extractPhysioData(clause);
      const summaryParts = [physio.activity];
      if (physio.steps !== null) summaryParts.push(`${physio.steps} steps`);
      if (physio.duration_minutes !== null) summaryParts.push(`${physio.duration_minutes} mins`);
      summaryParts.push(`Assistance: ${physio.assistance_level}`);

      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: physio.steps !== null ? 'Recovery milestones' : 'Physiotherapy activities',
        destination: 'Physiotherapy & Recovery',
        body_location: detectBodyLocation(clause),
        pain_score: null,
        sleep_quality: null,
        mood_state: null,
        change_direction: 'Improved',
        structured_observation: summaryParts.join(' · '),
        structured_data: {
          ...physio,
          date: new Date().toISOString().slice(0, 10),
        },
        status: 'Awaiting confirmation',
        clarification_question: null,
        clarification_field: null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
      });
      continue;
    }

    // 3. Medication / Missed Dose
    if (
      /\b(missed|forgot|skipped|tablet|medicine|medication|pill|dose|capsule|syrup|dawai|goli|maathirai|aushadh|oshudh)\b/i.test(lower)
    ) {
      const isMissed = /\b(missed|forgot|forget|skipped|nahi li|chhoot|bhool|miss)\b/i.test(lower);
      const slotMatch = lower.match(/\b(morning|afternoon|evening|night|subah|dopahar|shaam|raat)\b/i);
      const slotMap: Record<string, string> = {
        morning: 'Morning', subah: 'Morning',
        afternoon: 'Afternoon', dopahar: 'Afternoon',
        evening: 'Evening', shaam: 'Evening',
        night: 'Night', raat: 'Night',
      };
      const detectedSlot = slotMatch ? slotMap[slotMatch[1].toLowerCase()] : null;

      // Match against patient's actual medication schedules
      const nameMatches = schedules.filter((s) =>
        lower.includes(s.medication_name.toLowerCase()) ||
        s.medication_name.toLowerCase().split(' ').some((w) => w.length > 4 && lower.includes(w))
      );
      const slotMatches = detectedSlot
        ? schedules.filter((s) => s.time_slot.toLowerCase() === detectedSlot.toLowerCase())
        : [];

      const candidates = nameMatches.length > 0 ? nameMatches : slotMatches.length > 0 ? slotMatches : schedules;
      const singleMatch = (nameMatches.length === 1 && nameMatches[0]) || (slotMatches.length === 1 && slotMatches[0]) || null;
      const needsDisambiguation = isMissed && !singleMatch && candidates.length > 1;

      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: 'Medication',
        destination: 'Medication Tracker',
        body_location: null,
        pain_score: null,
        sleep_quality: null,
        mood_state: null,
        change_direction: null,
        structured_observation: singleMatch
          ? `${isMissed ? 'Possible missed dose reported' : 'Medication note'}: ${singleMatch.medication_name} (${singleMatch.time_slot}, ${singleMatch.schedule_time})`
          : `${isMissed ? 'Possible missed medication dose reported' : 'Medication observation'}${detectedSlot ? ` (${detectedSlot})` : ''}.`,
        structured_data: {
          is_missed_dose: isMissed,
          time_slot: detectedSlot,
          schedule_id: singleMatch ? singleMatch.id : null,
          medication_name: singleMatch ? singleMatch.medication_name : null,
          candidate_schedules: candidates.map((c) => ({
            id: c.id,
            medication_name: c.medication_name,
            time_slot: c.time_slot,
            schedule_time: c.schedule_time,
          })),
        },
        status: isMissed ? 'Pending clinical verification' : 'Awaiting confirmation',
        clarification_question: needsDisambiguation
          ? 'Which scheduled medication did you miss?'
          : null,
        clarification_field: needsDisambiguation ? 'medication_schedule' : null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
        matched_medication_ids: candidates.map((c) => c.id),
        needs_medication_disambiguation: needsDisambiguation,
      });
      continue;
    }

    // 4. Pain
    if (
      /\b(pain|hurt|hurts|aching|ache|sore|stiff|stiffness|dard|dukh|dukhtay|vali|valikkuthu|byatha|jontrona)\b/i.test(lower) ||
      /दर्द|दुख|वेदना|ব্যথা|வலி/.test(clause)
    ) {
      const bodyLocation = detectBodyLocation(clause);
      const change = detectChangeDirection(clause);
      const painScore = extractExplicitPainScore(clause);

      let summary = bodyLocation ? `${bodyLocation} pain` : 'Pain';
      if (change === 'Improved') summary += ' has decreased';
      else if (change === 'Worsened') summary += ' has increased';
      else summary += ' reported';
      if (painScore !== null) summary += ` (${painScore}/10)`;
      summary += '.';

      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: 'Pain',
        destination: speakerRole === 'nurse' ? 'Nursing Log' : 'Patient Journal',
        body_location: bodyLocation,
        pain_score: painScore,
        sleep_quality: null,
        mood_state: null,
        change_direction: change,
        structured_observation: summary,
        structured_data: {},
        status: 'Awaiting confirmation',
        clarification_question: painScore === null ? 'Would you like to record your current pain level from zero to ten?' : null,
        clarification_field: painScore === null ? 'pain_score' : null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
      });
      continue;
    }

    // 5. Sleep
    if (
      /\b(sleep|slept|sleeping|insomnia|awake|woke up|neend|nind|thoong|zop|ghoom)\b/i.test(lower) ||
      /नींद|झोप|ঘুম|தூக்கம்/.test(clause)
    ) {
      let sleepQuality: 'Poor' | 'Fair' | 'Good' = 'Fair';
      if (/\b(couldn't|could not|not sleep|no sleep|poor|bad|hardly|disturbed|trouble|difficulty|nahi|illai|kharap|kharaab)\b/i.test(lower)) {
        sleepQuality = 'Poor';
      } else if (/\b(good|well|better|sound|deep|nalla|shant|achhi|bhalo)\b/i.test(lower)) {
        sleepQuality = 'Good';
      }

      const summary =
        sleepQuality === 'Poor'
          ? 'Poor sleep reported.'
          : sleepQuality === 'Good'
            ? 'Restful / good sleep reported.'
            : 'Fair sleep reported.';

      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: 'Sleep',
        destination: 'Patient Journal',
        body_location: null,
        pain_score: null,
        sleep_quality: sleepQuality,
        mood_state: null,
        change_direction: sleepQuality === 'Good' ? 'Improved' : sleepQuality === 'Poor' ? 'Worsened' : null,
        structured_observation: summary,
        structured_data: { sleep_quality: sleepQuality },
        status: 'Awaiting confirmation',
        clarification_question: null,
        clarification_field: null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
      });
      continue;
    }

    // 6. Mood
    if (
      /\b(mood|feeling|feel|happy|calm|anxious|worried|sad|low|hopeful|cheerful|tired|frustrated|motivated|udaas|khush|chinta|ghabrahat|anandi|sandosham)\b/i.test(lower)
    ) {
      let moodState = 'Neutral';
      let change: 'Improved' | 'Worsened' | null = null;
      if (/\b(happy|calm|better|hopeful|cheerful|motivated|good|khush|anandi|sandosham)\b/i.test(lower)) {
        moodState = 'Calm / Positive';
        change = 'Improved';
      } else if (/\b(sad|low|anxious|worried|scared|frustrated|udaas|chinta|ghabrahat)\b/i.test(lower)) {
        moodState = 'Anxious / Low';
        change = 'Worsened';
      } else if (/\b(tired|exhausted|fatigued|thakan)\b/i.test(lower)) {
        moodState = 'Fatigued';
      }

      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: 'Mood',
        destination: speakerRole === 'caregiver' ? 'Caregiver Portal' : 'Patient Journal',
        body_location: null,
        pain_score: null,
        sleep_quality: null,
        mood_state: moodState,
        change_direction: change,
        structured_observation: `Mood noted as ${moodState}.`,
        structured_data: { mood_state: moodState },
        status: 'Awaiting confirmation',
        clarification_question: null,
        clarification_field: null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
      });
      continue;
    }

    // 7. Symptoms (including urgent triggers)
    if (
      clauseEscalation ||
      /\b(cough|fever|dizzy|dizziness|nausea|vomit|breathing|chest|bleeding|swelling|tingling|numbness|rash|bukhar|khansi|khokla|chakkar|sujan)\b/i.test(lower)
    ) {
      const bodyLocation = detectBodyLocation(clause);
      const change = detectChangeDirection(clause);
      drafts.push({
        tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
        category: 'Symptoms',
        destination: speakerRole === 'nurse' ? 'Nursing Log' : 'Patient Journal',
        body_location: bodyLocation,
        pain_score: null,
        sleep_quality: null,
        mood_state: null,
        change_direction: change,
        structured_observation: `Symptom reported: ${clause.charAt(0).toUpperCase() + clause.slice(1)}.`,
        structured_data: { urgent_rule: clauseEscalation?.ruleName ?? null },
        status: 'Awaiting confirmation',
        clarification_question: null,
        clarification_field: null,
        uncertain_terms: clauseUnclear,
        escalation_match: clauseEscalation,
      });
      continue;
    }

    // 8. Nursing or Caregiver or General fallback
    const defaultCategory: ObservationCategory =
      speakerRole === 'nurse'
        ? 'Nursing observations'
        : speakerRole === 'physiotherapist'
          ? 'Physiotherapy activities'
          : 'General notes';
    const defaultDestination: ObservationDestination =
      speakerRole === 'nurse'
        ? 'Nursing Log'
        : speakerRole === 'physiotherapist'
          ? 'Physiotherapy & Recovery'
          : speakerRole === 'caregiver'
            ? 'Caregiver Portal'
            : 'Patient Journal';

    drafts.push({
      tempId: `draft-${crypto.randomUUID().slice(0, 6)}`,
      category: defaultCategory,
      destination: defaultDestination,
      body_location: detectBodyLocation(clause),
      pain_score: null,
      sleep_quality: null,
      mood_state: null,
      change_direction: detectChangeDirection(clause),
      structured_observation: clause.charAt(0).toUpperCase() + clause.slice(1),
      structured_data: {},
      status: 'Awaiting confirmation',
      clarification_question: null,
      clarification_field: null,
      uncertain_terms: clauseUnclear,
      escalation_match: clauseEscalation,
    });
  }

  // Ask only ONE short follow-up question at a time when essential info is missing
  const firstClarification = drafts.find((d) => d.clarification_question !== null)?.clarification_question ?? null;

  return {
    intent: 'observation',
    transcript: trimmed,
    language,
    observations: drafts,
    escalation_alerts: allEscalations,
    clarification_prompt: firstClarification,
    has_unclear_terms: clientUnclear.length > 0,
    unclear_terms: clientUnclear,
  };
}
