import React, { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Footprints,
  Mic,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type {
  PatientRecord,
  PhysiotherapyRecord,
  UserAccount,
} from '../../../shared/types';

interface Props {
  currentUser: UserAccount;
  activePatient: PatientRecord;
  refreshKey: number;
  onOpenVoice: (prefill?: string) => void;
  onDataChanged: () => void;
}

export const PhysioSection: React.FC<Props> = ({
  currentUser,
  activePatient,
  refreshKey,
  onOpenVoice,
  onDataChanged,
}) => {
  const [records, setRecords] = useState<PhysiotherapyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activity, setActivity] = useState('Assisted walking');
  const [steps, setSteps] = useState('');
  const [duration, setDuration] = useState('');
  const [assistance, setAssistance] = useState('Minimal Assistance');
  const [milestone, setMilestone] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [notes, setNotes] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const canWrite = currentUser.role === 'physiotherapist' || currentUser.role === 'doctor';

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getPhysio(currentUser.id, activePatient.id)
      .then((res) => setRecords(res.records))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [activePatient.id, currentUser.id, refreshKey]);

  const handleConfirmSave = async () => {
    if (!notes.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await api.savePhysio(currentUser.id, activePatient.id, {
        activity,
        steps: steps ? Number(steps) : null,
        duration_minutes: duration ? Number(duration) : null,
        assistance_level: assistance,
        milestone_achieved: milestone.trim() || null,
        patient_difficulty: difficulty.trim() || null,
        progress_notes: notes.trim(),
        source: 'Physiotherapist manual entry',
      });
      setSteps('');
      setDuration('');
      setMilestone('');
      setDifficulty('');
      setNotes('');
      setPreviewOpen(false);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const chartData = records
    .filter((r) => r.steps !== null)
    .slice()
    .reverse()
    .map((r) => ({
      date: r.recorded_at.slice(5, 10),
      steps: r.steps,
      assistance: r.assistance_level,
    }));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
            <Footprints className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Physiotherapy & Recovery · {activePatient.full_name} ({activePatient.id})
            </h2>
            <p className="text-sm text-slate-600">
              Document exercises, mobility milestones, walking steps, and assistance levels over time.
            </p>
          </div>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => onOpenVoice('The patient walked ten steps with assistance today.')}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <Mic className="h-4 w-4" /> Voice Rehab Entry
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {/* Mobility Steps Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold text-slate-900 mb-1 flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-600" /> Walking & Mobility Progress (Actual Saved Steps)
        </h3>
        <p className="text-xs text-slate-500 mb-4">
          Tracks recorded walking distance/steps across physiotherapy sessions.
        </p>
        {chartData.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
            No step counts recorded for this patient yet.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="steps" name="Steps" fill="#0d9488" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Physio Entry Form */}
      {canWrite && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="font-bold text-slate-900">Record Physiotherapy Session</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs font-semibold text-slate-600">Activity / Exercise</label>
              <input
                type="text"
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Steps (optional)</label>
              <input
                type="number"
                min={0}
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                placeholder="10"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Duration (mins)</label>
              <input
                type="number"
                min={1}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="20"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Assistance Level</label>
              <select
                value={assistance}
                onChange={(e) => setAssistance(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Independent">Independent</option>
                <option value="Minimal Assistance">Minimal Assistance</option>
                <option value="Moderate Assistance">Moderate Assistance</option>
                <option value="Full Assistance">Full Assistance</option>
                <option value="Required">Required</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-600">Milestone Achieved (optional)</label>
              <input
                type="text"
                value={milestone}
                onChange={(e) => setMilestone(e.target.value)}
                placeholder="e.g. Walked 10 steps with walker"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Patient-Reported Difficulty (optional)</label>
              <input
                type="text"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                placeholder="e.g. Mild stiffness on turns"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">Progress Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize session tolerance, gait stability, and next rehabilitation goal..."
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
          </div>

          {!previewOpen ? (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!notes.trim()}
                onClick={() => setPreviewOpen(true)}
                className="min-h-[44px] rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                Preview Rehab Record
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2">
              <p className="text-xs font-bold uppercase text-emerald-900">
                Confirm Physiotherapy Record
              </p>
              <p className="text-sm text-slate-900">
                <strong>{activity}</strong> {steps ? `· ${steps} steps` : ''} {duration ? `· ${duration} mins` : ''} · Assistance: {assistance} — {notes}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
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
                  <CheckCircle2 className="h-4 w-4" /> {saving ? 'Saving...' : 'Confirm & Save'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Chronological Rehabilitation History */}
      <div className="space-y-3">
        <h3 className="text-lg font-bold text-slate-900">Chronological Rehabilitation History</h3>
        {loading ? (
          <p className="text-sm text-slate-500">Loading rehabilitation records...</p>
        ) : records.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No physiotherapy records yet for this patient.
          </div>
        ) : (
          <div className="grid gap-3">
            {records.map((rec) => (
              <div key={rec.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{rec.activity}</span>
                    {rec.steps !== null && (
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-900">
                        {rec.steps} steps
                      </span>
                    )}
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {rec.assistance_level}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {new Date(rec.recorded_at).toLocaleString()}
                  </span>
                </div>
                {rec.milestone_achieved && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                    <Award className="h-3.5 w-3.5" /> Milestone: {rec.milestone_achieved}
                  </p>
                )}
                <p className="mt-2 text-sm text-slate-800">{rec.progress_notes}</p>
                {rec.patient_difficulty && (
                  <p className="mt-1 text-xs text-amber-800">
                    Reported difficulty: {rec.patient_difficulty}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  Recorded by {rec.physio_name} · {rec.status}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
