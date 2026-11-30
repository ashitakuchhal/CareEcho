import type {
  AuditLogEntry,
  CaregiverLink,
  ExtractionResponse,
  MedicationAdministration,
  MedicationReport,
  MedicationSchedule,
  NotificationItem,
  NursingObservation,
  ObservationRecord,
  PatientRecord,
  PhysiotherapyRecord,
  SupportedLanguage,
  UserAccount,
} from '../../shared/types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  userId?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (userId) {
    headers['x-user-id'] = userId;
  }

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch {
    throw new ApiError(
      0,
      'Network or server connection unavailable. Your unsaved transcript has been preserved so you can retry.'
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (data as { error?: string }).error || `Request failed (${response.status})`
    );
  }
  return data as T;
}

export const api = {
  getDemoUsers: () =>
    request<{ demoNotice: string; users: UserAccount[] }>('/api/demo-users'),

  getPatients: (userId: string) =>
    request<{ patients: PatientRecord[] }>('/api/patients', {}, userId),

  getPatientOverview: (userId: string, patientId: string) =>
    request<{
      patient: PatientRecord;
      caregiverLinks: CaregiverLink[];
      todaysScheduleCount: number;
      pendingMissedDoseCount: number;
    }>(`/api/patients/${patientId}/overview`, {}, userId),

  extractVoice: (
    userId: string,
    payload: {
      patientId: string;
      transcript: string;
      language: SupportedLanguage;
      unclearWords?: string[];
    }
  ) =>
    request<ExtractionResponse>(
      '/api/voice/extract',
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  confirmObservations: (
    userId: string,
    patientId: string,
    payload: {
      original_transcript: string;
      language: SupportedLanguage;
      source: string;
      speaker_confirmed_role?: string;
      observations: Array<{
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
    }
  ) =>
    request<{
      message: string;
      savedObservations: ObservationRecord[];
      createdReports: MedicationReport[];
      createdNursing: NursingObservation[];
      createdPhysio: PhysiotherapyRecord[];
      urgentAlerts: string[];
    }>(
      `/api/patients/${patientId}/observations/confirm`,
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  getObservations: (
    userId: string,
    patientId: string,
    filters?: { category?: string; date?: string }
  ) => {
    const params = new URLSearchParams();
    if (filters?.category && filters.category !== 'All') {
      params.set('category', filters.category);
    }
    if (filters?.date) {
      params.set('date', filters.date);
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<{ observations: ObservationRecord[] }>(
      `/api/patients/${patientId}/observations${qs}`,
      {},
      userId
    );
  },

  editObservation: (
    userId: string,
    patientId: string,
    obsId: string,
    payload: Partial<ObservationRecord>
  ) =>
    request<{ observation: ObservationRecord }>(
      `/api/patients/${patientId}/observations/${obsId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      userId
    ),

  getMedications: (userId: string, patientId: string) =>
    request<{
      schedules: MedicationSchedule[];
      reports: MedicationReport[];
      administrations: MedicationAdministration[];
    }>(`/api/patients/${patientId}/medications`, {}, userId),

  reportMissedDose: (
    userId: string,
    patientId: string,
    payload: {
      scheduleId?: string | null;
      medicationName: string;
      timeSlot?: string;
      notes?: string;
      originalTranscript?: string;
    }
  ) =>
    request<{ report: MedicationReport }>(
      `/api/patients/${patientId}/medications/missed-report`,
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  administerMedication: (
    userId: string,
    patientId: string,
    payload: {
      scheduleId: string;
      scheduledFor?: string;
      status: 'Administered' | 'Missed (Verified)' | 'Withheld';
      notes?: string;
      reportId?: string;
    }
  ) =>
    request<{ administration: MedicationAdministration }>(
      `/api/patients/${patientId}/medications/administer`,
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  verifyMissedReport: (
    userId: string,
    patientId: string,
    reportId: string,
    payload: {
      outcome: 'Administered' | 'Missed (Verified)' | 'Withheld';
      resolutionNote?: string;
    }
  ) =>
    request<{ report: MedicationReport }>(
      `/api/patients/${patientId}/medications/reports/${reportId}/verify`,
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  getNursing: (userId: string, patientId: string) =>
    request<{ records: NursingObservation[] }>(
      `/api/patients/${patientId}/nursing`,
      {},
      userId
    ),

  saveNursing: (
    userId: string,
    patientId: string,
    payload: Partial<NursingObservation>
  ) =>
    request<{ record: NursingObservation }>(
      `/api/patients/${patientId}/nursing`,
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  getPhysio: (userId: string, patientId: string) =>
    request<{ records: PhysiotherapyRecord[] }>(
      `/api/patients/${patientId}/physio`,
      {},
      userId
    ),

  savePhysio: (
    userId: string,
    patientId: string,
    payload: Partial<PhysiotherapyRecord>
  ) =>
    request<{ record: PhysiotherapyRecord }>(
      `/api/patients/${patientId}/physio`,
      { method: 'POST', body: JSON.stringify(payload) },
      userId
    ),

  getInsights: (userId: string, patientId: string) =>
    request<{
      painTrend: Array<{ date: string; label: string; painScore: number; location: string }>;
      sleepTrend: Array<{ date: string; label: string; qualityScore: number; qualityLabel: string }>;
      mobilityTrend: Array<{ date: string; label: string; steps: number; activity: string; assistance: string }>;
      moodHistory: ObservationRecord[];
      timeline: Array<{
        id: string;
        timestamp: string;
        section: string;
        title: string;
        detail: string;
        actor: string;
        status: string;
        isFlagged: boolean;
      }>;
      adherenceSummary: {
        administeredCount: number;
        verifiedMissedCount: number;
        pendingReportCount: number;
      };
    }>(`/api/patients/${patientId}/insights`, {}, userId),

  updateCaregiverPermissions: (
    userId: string,
    patientId: string,
    linkId: string,
    payload: Partial<CaregiverLink>
  ) =>
    request<{ caregiverLink: CaregiverLink }>(
      `/api/patients/${patientId}/caregiver-links/${linkId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      userId
    ),

  getNotifications: (userId: string) =>
    request<{ notifications: NotificationItem[] }>('/api/notifications', {}, userId),

  markNotificationRead: (userId: string, id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'PATCH' }, userId),

  getAuditLogs: (userId: string, patientId: string) =>
    request<{ logs: AuditLogEntry[] }>(`/api/patients/${patientId}/audit-logs`, {}, userId),
};
