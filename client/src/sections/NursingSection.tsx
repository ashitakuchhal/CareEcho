import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPlus,
  HeartPulse,
  Mic,
} from 'lucide-react';
import { api } from '../api';
import type {
  MedicationReport,
  NursingObservation,
  PatientRecord,
  UserAccount,
} from '../../../shared/types';

interface Props {
  currentUser: UserAccount;
  activePatient: PatientRecord;
  refreshKey: number;
  onOpenVoice: (prefill?: string) => void;
  onDataChanged: () => void;
}

export const NursingSection: React.FC<Props> = ({
  currentUser,
  activePatient,
  refreshKey,
  onOpenVoice,
  onDataChanged,
}) => {
  const [records, setRecords] = useState<NursingObservation[]>([]);
  const [pendingReports, setPendingReports] = useState<MedicationReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Structured Nursing Form (Preview & Confirm workflow)
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [hr, setHr] = useState('');
  const [temp, setTemp] = useState('');
  const [spo2, setSpo2] = useState('');
  const [careActivity, setCareActivity] = useState('Routine vitals & ward round');
  const [shiftNote, setShiftNote] = useState('');
  const [awaitingPreview, setAwaitingPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const canWrite = currentUser.role === 'nurse' || currentUser.role === 'doctor';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [nurRes, medRes] = await Promise.all([
        api.getNursing(currentUser.id, activePatient.id),
        api.getMedications(currentUser.id, activePatient.id),
      ]);
      setRecords(nurRes.records);
      setPendingReports(
        medRes.reports.filter((r) => r.status === 'Reported – Pending Verification')
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activePatient.id, currentUser.id, refreshKey]);

  const handleConfirmSave = async () => {
    if (!shiftNote.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.saveNursing(currentUser.id, activePatient.id, {
        systolic_bp: systolic ? Number(systolic) : null,
        diastolic_bp: diastolic ? Number(diastolic) : null,
        heart_rate: hr ? Number(hr) : null,
        temperature_c: temp ? Number(temp) : null,
        oxygen_saturation: spo2 ? Number(spo2) : null,
        care_activity: careActivity,
        shift_note: shiftNote.trim(),
        source: 'Nurse manual entry',
      });
      setSystolic('');
      setDiastolic('');
      setHr('');
      setTemp('');
      setSpo2('');
      setShiftNote('');
      setAwaitingPreview(false);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyMissed = async (
    reportId: string,
    outcome: 'Missed (Verified)' | 'Administered'
  ) => {
    try {
      await api.verifyMissedReport(currentUser.id, activePatient.id, reportId, {
        outcome,
        resolutionNote: `Verified by ${currentUser.name} in Nursing Log`,
      });
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
            <HeartPulse className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Nursing Log · {activePatient.full_name} ({activePatient.id})
            </h2>
            <p className="text-sm text-slate-600">
              Record vital signs, routine care activities, and verify patient-reported medication alerts.
            </p>
          </div>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => onOpenVoice("The patient's blood pressure is 120 over 80.")}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <Mic className="h-4 w-4" /> Voice Vitals Entry
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {/* Pending Missed-Dose Verification Queue */}
      {pendingReports.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-amber-950">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            Pending Missed-Dose Reports Requiring Nurse Verification ({pendingReports.length})
          </div>
          {pendingReports.map((rep) => (
            <div key={rep.id} className="rounded-xl border border-amber-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">
                  {rep.medication_name} {rep.time_slot ? `(${rep.time_slot})` : ''}
                </p>
                <p className="text-xs text-slate-600">{rep.notes}</p>
              </div>
              {canWrite && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleVerifyMissed(rep.id, 'Missed (Verified)')}
                    className="min-h-[38px] rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Verify Missed Dose
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVerifyMissed(rep.id, 'Administered')}
                    className="min-h-[38px] rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Confirm Administered
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Nursing Vitals & Shift Note Entry (Requires Confirmation Preview) */}
      {canWrite && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ClipboardPlus className="h-4 w-4 text-teal-600" /> Record Vital Signs & Nursing Observation
          </h3>
          <div className="grid gap-3 sm:grid-cols-5">
            <div>
              <label className="text-xs font-semibold text-slate-600">Systolic BP (mmHg)</label>
              <input
                type="number"
                value={systolic}
                onChange={(e) => setSystolic(e.target.value)}
                placeholder="120"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Diastolic BP (mmHg)</label>
              <input
                type="number"
                value={diastolic}
                onChange={(e) => setDiastolic(e.target.value)}
                placeholder="80"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Heart Rate (bpm)</label>
              <input
                type="number"
                value={hr}
                onChange={(e) => setHr(e.target.value)}
                placeholder="74"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Temp (°C)</label>
              <input
                type="number"
                step="0.1"
                value={temp}
                onChange={(e) => setTemp(e.target.value)}
                placeholder="36.8"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">SpO2 (%)</label>
              <input
                type="number"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                placeholder="98"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-600">Care Activity</label>
              <input
                type="text"
                value={careActivity}
                onChange={(e) => setCareActivity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Shift / Clinical Note</label>
              <input
                type="text"
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                placeholder="e.g. Dressing dry, vitals stable at rest"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {!awaitingPreview ? (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!shiftNote.trim()}
                onClick={() => setAwaitingPreview(true)}
                className="min-h-[44px] rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                Preview Nursing Entry
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-teal-300 bg-teal-50 p-4 space-y-2">
              <p className="text-xs font-bold uppercase text-teal-900">
                Nurse Confirmation Required Before Saving as Verified
              </p>
              <p className="text-sm text-slate-800">
                {careActivity}: {systolic && diastolic ? `BP ${systolic}/${diastolic} mmHg · ` : ''}
                {hr ? `HR ${hr} bpm · ` : ''}
                {temp ? `Temp ${temp} °C · ` : ''}
                {spo2 ? `SpO2 ${spo2}% · ` : ''}
                {shiftNote}
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAwaitingPreview(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                >
                  Edit
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleConfirmSave}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" /> {saving ? 'Saving...' : 'Confirm & Save Verified'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* History */}
      <div className="space-y-3">
        <h3 className="text-lg font-bold text-slate-900">Nursing Observation History</h3>
        {loading ? (
          <p className="text-sm text-slate-500">Loading nursing records...</p>
        ) : (
          <div className="grid gap-3">
            {records.map((rec) => (
              <div key={rec.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{rec.care_activity || 'Nursing Observation'}</span>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-900">
                      {rec.status}
                    </span>
                    <span className="text-slate-500">{new Date(rec.created_at).toLocaleString()}</span>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                  {rec.systolic_bp && rec.diastolic_bp && (
                    <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-sky-900">
                      BP: {rec.systolic_bp}/{rec.diastolic_bp} mmHg
                    </span>
                  )}
                  {rec.heart_rate && (
                    <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-900">
                      HR: {rec.heart_rate} bpm
                    </span>
                  )}
                  {rec.temperature_c && (
                    <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-amber-900">
                      Temp: {rec.temperature_c} °C
                    </span>
                  )}
                  {rec.oxygen_saturation && (
                    <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-teal-900">
                      SpO2: {rec.oxygen_saturation}%
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-800">{rec.shift_note}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Recorded by {rec.nurse_name} · Source: {rec.source}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
