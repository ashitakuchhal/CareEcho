import React, { useEffect, useState } from 'react';
import {
  Bell,
  HeartHandshake,
  Lock,
  Mic,
  PlusCircle,
  Shield,
} from 'lucide-react';
import { api } from '../api';
import type {
  CaregiverLink,
  MedicationReport,
  MedicationSchedule,
  ObservationRecord,
  PatientRecord,
  PhysiotherapyRecord,
  SupportedLanguage,
  UserAccount,
} from '../../../shared/types';

interface Props {
  currentUser: UserAccount;
  activePatient: PatientRecord;
  language: SupportedLanguage;
  refreshKey: number;
  onOpenVoice: (prefill?: string) => void;
  onDataChanged: () => void;
}

export const CaregiverSection: React.FC<Props> = ({
  currentUser,
  activePatient,
  language,
  refreshKey,
  onOpenVoice,
  onDataChanged,
}) => {
  const [caregiverLinks, setCaregiverLinks] = useState<CaregiverLink[]>([]);
  const [observations, setObservations] = useState<ObservationRecord[]>([]);
  const [schedules, setSchedules] = useState<MedicationSchedule[]>([]);
  const [reports, setReports] = useState<MedicationReport[]>([]);
  const [physio, setPhysio] = useState<PhysiotherapyRecord[]>([]);
  const [noteText, setNoteText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permInfo, setPermInfo] = useState<string | null>(null);

  const loadData = async () => {
    setError(null);
    try {
      const overview = await api.getPatientOverview(currentUser.id, activePatient.id);
      setCaregiverLinks(overview.caregiverLinks);

      // Respect sharing permissions cleanly without crashing if restricted
      const [obsRes, medRes, phyRes] = await Promise.allSettled([
        api.getObservations(currentUser.id, activePatient.id),
        api.getMedications(currentUser.id, activePatient.id),
        api.getPhysio(currentUser.id, activePatient.id),
      ]);

      setObservations(obsRes.status === 'fulfilled' ? obsRes.value.observations : []);
      setSchedules(medRes.status === 'fulfilled' ? medRes.value.schedules : []);
      setReports(medRes.status === 'fulfilled' ? medRes.value.reports : []);
      setPhysio(phyRes.status === 'fulfilled' ? phyRes.value.records : []);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadData();
  }, [activePatient.id, currentUser.id, refreshKey]);

  const activeLink = caregiverLinks[0] || null;

  const handleTogglePermission = async (
    field:
      | 'can_view_journal'
      | 'can_view_medications'
      | 'can_view_nursing'
      | 'can_view_physio'
      | 'can_view_insights'
      | 'can_add_observations',
    currentValue: number
  ) => {
    if (!activeLink) return;
    try {
      await api.updateCaregiverPermissions(currentUser.id, activePatient.id, activeLink.id, {
        [field]: currentValue ? 0 : 1,
      });
      setPermInfo('Updated family caregiver sharing permissions.');
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddCaregiverNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.confirmObservations(currentUser.id, activePatient.id, {
        original_transcript: noteText.trim(),
        language,
        source: 'Caregiver entry',
        observations: [
          {
            category: 'General notes',
            destination: 'Caregiver Portal',
            structured_observation: noteText.trim(),
            structured_data: { caregiver_note: true },
            status: 'Confirmed',
          },
        ],
      });
      setNoteText('');
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-teal-200 bg-white p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
            <HeartHandshake className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Caregiver Portal · {activePatient.full_name} ({activePatient.id})
            </h2>
            <p className="text-sm text-slate-600">
              View authorized updates, medication reminders, and recovery milestones. Family caregivers cannot verify clinical procedures or administer medications.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenVoice('Father had a good breakfast and seems calmer today.')}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Mic className="h-4 w-4" /> Add Caregiver Update
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}
      {permInfo && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {permInfo}
        </div>
      )}

      {/* Explicit Patient Sharing Permissions Panel */}
      {activeLink ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-700" />
              <h3 className="font-bold text-slate-900">
                Patient-Controlled Sharing Permissions ({activeLink.caregiver_name} · {activeLink.relationship})
              </h3>
            </div>
            {currentUser.role !== 'patient' && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Lock className="h-3.5 w-3.5" /> Only the patient can edit these settings
              </span>
            )}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {(
              [
                ['can_view_journal', 'View Patient Journal'],
                ['can_view_medications', 'View Medication Schedule & Alerts'],
                ['can_view_nursing', 'View Nursing Observations'],
                ['can_view_physio', 'View Physiotherapy Milestones'],
                ['can_view_insights', 'View Progress & Insights'],
                ['can_add_observations', 'Add Caregiver Observations'],
              ] as const
            ).map(([key, label]) => {
              const enabled = Boolean(activeLink[key]);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={currentUser.role !== 'patient'}
                  onClick={() => handleTogglePermission(key, activeLink[key])}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                    enabled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                  } ${currentUser.role === 'patient' ? 'hover:opacity-80 cursor-pointer' : 'cursor-default'}`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      enabled ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'
                    }`}
                  >
                    {enabled ? 'Shared' : 'Restricted'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          No family caregiver linked to this patient demonstration record.
        </div>
      )}

      {/* Caregiver Note Entry */}
      {(!activeLink || activeLink.can_add_observations === 1) && (
        <form onSubmit={handleAddCaregiverNote} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <PlusCircle className="h-4 w-4 text-teal-600" /> Add Everyday Caregiver Observation
          </h3>
          <textarea
            rows={2}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="e.g. Appetite was good at lunch; rested comfortably in the afternoon."
            className="w-full rounded-xl border border-slate-300 p-3 text-sm"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || !noteText.trim()}
              className="min-h-[42px] rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Caregiver Note'}
            </button>
          </div>
        </form>
      )}

      {/* Permitted Sections Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Updates */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="font-bold text-slate-900">Recent Permitted Patient Updates</h3>
          {activeLink && !activeLink.can_view_journal ? (
            <p className="text-sm text-slate-500">Restricted by patient sharing permissions.</p>
          ) : observations.length === 0 ? (
            <p className="text-sm text-slate-500">No recent journal updates available.</p>
          ) : (
            <div className="space-y-2.5">
              {observations.slice(0, 5).map((obs) => (
                <div key={obs.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span className="font-semibold text-teal-800">{obs.category}</span>
                    <span>{new Date(obs.created_at).toLocaleString()}</span>
                  </div>
                  <p className="mt-1 text-slate-900">{obs.structured_observation}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Medications & Milestones */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-600" /> Medication Reminders & Alerts
            </h3>
            {activeLink && !activeLink.can_view_medications ? (
              <p className="text-sm text-slate-500">Restricted by patient sharing permissions.</p>
            ) : (
              <div className="space-y-2">
                {reports
                  .filter((r) => r.status === 'Reported – Pending Verification')
                  .map((rep) => (
                    <div key={rep.id} className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                      <strong>Missed Dose Alert:</strong> {rep.medication_name} ({rep.status})
                    </div>
                  ))}
                {schedules.map((s) => (
                  <div key={s.id} className="rounded-xl bg-slate-50 px-3 py-2 text-xs flex justify-between">
                    <span className="font-semibold text-slate-800">{s.medication_name}</span>
                    <span className="text-slate-600">{s.time_slot} · {s.schedule_time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-bold text-slate-900">Recovery Milestones</h3>
            {activeLink && !activeLink.can_view_physio ? (
              <p className="text-sm text-slate-500">Restricted by patient sharing permissions.</p>
            ) : physio.length === 0 ? (
              <p className="text-sm text-slate-500">No physiotherapy milestones shared yet.</p>
            ) : (
              <div className="space-y-2">
                {physio.slice(0, 3).map((p) => (
                  <div key={p.id} className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-3 text-xs">
                    <div className="font-bold text-emerald-950">
                      {p.activity} {p.steps !== null ? `· ${p.steps} steps` : ''}
                    </div>
                    <div className="text-emerald-800 mt-0.5">{p.progress_notes}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
