import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  Filter,
  Mic,
  PlusCircle,
  Volume2,
} from 'lucide-react';
import { api } from '../api';
import { speakText } from '../utils/speech';
import type {
  ObservationCategory,
  ObservationRecord,
  PatientRecord,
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

const FILTER_CATEGORIES = [
  'All',
  'Pain',
  'Sleep',
  'Mood',
  'Symptoms',
  'Medication',
  'General notes',
];

export const JournalSection: React.FC<Props> = ({
  currentUser,
  activePatient,
  language,
  refreshKey,
  onOpenVoice,
  onDataChanged,
}) => {
  const [observations, setObservations] = useState<ObservationRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Manual quick entry
  const [showManual, setShowManual] = useState(false);
  const [manualCategory, setManualCategory] = useState<ObservationCategory>('Pain');
  const [manualText, setManualText] = useState('');
  const [manualLocation, setManualLocation] = useState('');
  const [manualPainScore, setManualPainScore] = useState('');
  const [manualSleep, setManualSleep] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit entry
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editPain, setEditPain] = useState('');

  const loadObservations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getObservations(currentUser.id, activePatient.id, {
        category: categoryFilter,
        date: dateFilter || undefined,
      });
      setObservations(res.observations);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadObservations();
  }, [activePatient.id, currentUser.id, categoryFilter, dateFilter, refreshKey]);

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.confirmObservations(currentUser.id, activePatient.id, {
        original_transcript: manualText.trim(),
        language,
        source: `${currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)} manual entry`,
        observations: [
          {
            category: manualCategory,
            destination: 'Patient Journal',
            body_location: manualLocation.trim() || null,
            pain_score:
              manualPainScore !== ''
                ? Math.min(10, Math.max(0, Number(manualPainScore)))
                : null,
            sleep_quality: manualSleep || null,
            structured_observation: manualText.trim(),
            structured_data: { manual: true },
            status: 'Confirmed',
          },
        ],
      });
      setManualText('');
      setManualLocation('');
      setManualPainScore('');
      setManualSleep('');
      setShowManual(false);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (obsId: string) => {
    try {
      await api.editObservation(currentUser.id, activePatient.id, obsId, {
        structured_observation: editText.trim(),
        pain_score:
          editPain !== '' ? Math.min(10, Math.max(0, Number(editPain))) : null,
      });
      setEditingId(null);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Patient-Friendly Hero Card */}
      <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-700 to-teal-600 p-5 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold">
              Patient Journal · {activePatient.id}
            </span>
            <h2 className="mt-2 text-2xl font-bold">
              {activePatient.full_name}’s Daily Health Journal
            </h2>
            <p className="mt-1 text-sm text-teal-100">
              Speak naturally or type daily pain, sleep, mood, and symptom updates. Every entry is timestamped and shared with authorized care team members.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenVoice()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-teal-800 shadow-md hover:bg-teal-50"
            >
              <Mic className="h-5 w-5 text-teal-600" /> Record with Voice
            </button>
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/40 bg-teal-800/40 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800/60"
            >
              <PlusCircle className="h-5 w-5" /> Manual Entry
            </button>
          </div>
        </div>
      </div>

      {/* Manual Entry Drawer */}
      {showManual && (
        <form
          onSubmit={handleManualSave}
          className="rounded-2xl border border-teal-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">Add Manual Journal Entry</h3>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value as ObservationCategory)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="Pain">Pain</option>
                <option value="Sleep">Sleep</option>
                <option value="Mood">Mood</option>
                <option value="Symptoms">Symptoms</option>
                <option value="General notes">General notes</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Body Location (optional)</label>
              <input
                type="text"
                value={manualLocation}
                onChange={(e) => setManualLocation(e.target.value)}
                placeholder="e.g. Left leg"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pain 0–10 (optional)</label>
              <input
                type="number"
                min={0}
                max={10}
                value={manualPainScore}
                onChange={(e) => setManualPainScore(e.target.value)}
                placeholder="Leave blank if N/A"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sleep Quality (optional)</label>
              <select
                value={manualSleep}
                onChange={(e) => setManualSleep(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="">Not specified</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="Poor">Poor</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observation</label>
            <textarea
              required
              rows={2}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Describe how you feel today..."
              className="w-full rounded-xl border border-slate-300 p-3 text-base"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManual(false)}
              className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Journal Entry'}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-slate-500" />
          {FILTER_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                categoryFilter === cat
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-slate-500" />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter journal by date"
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Journal Cards */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          Loading journal entries...
        </div>
      ) : observations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
          No journal observations match the selected filter. Use “Record with Voice” or “Manual Entry” to add one.
        </div>
      ) : (
        <div className="grid gap-4">
          {observations.map((obs) => {
            const isEditing = editingId === obs.id;
            const canEdit = currentUser.role === 'patient' ? obs.speaker_id === currentUser.id : currentUser.role !== 'caregiver';
            return (
              <article
                key={obs.id}
                className={`rounded-2xl border bg-white p-5 shadow-xs ${
                  obs.is_flagged ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-teal-100 px-3 py-0.5 text-xs font-bold text-teal-900">
                      {obs.category}
                    </span>
                    {obs.body_location && (
                      <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-900">
                        {obs.body_location}
                      </span>
                    )}
                    {obs.pain_score !== null && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        Pain: {obs.pain_score}/10
                      </span>
                    )}
                    {obs.sleep_quality && (
                      <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-900">
                        Sleep: {obs.sleep_quality}
                      </span>
                    )}
                    {obs.is_flagged ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold text-white">
                        <AlertTriangle className="h-3.5 w-3.5" /> Urgent Flag
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{new Date(obs.created_at).toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={() => speakText(obs.structured_observation, language)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Read aloud"
                      aria-label="Read observation aloud"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    {canEdit && !isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(obs.id);
                          setEditText(obs.structured_observation);
                          setEditPain(obs.pain_score !== null ? String(obs.pain_score) : '');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Correct
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-3 space-y-3 rounded-xl border border-teal-200 bg-teal-50/40 p-3">
                    <textarea
                      rows={2}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <label className="font-medium text-slate-700">Pain score (0–10):</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={editPain}
                          onChange={(e) => setEditPain(e.target.value)}
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(obs.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" /> Save Correction
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-lg font-medium text-slate-900">
                    {obs.structured_observation}
                  </p>
                )}

                <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Original transcript: <em className="text-slate-800">“{obs.original_transcript}”</em>
                  </span>
                  <span>
                    {obs.source} · Status: <strong>{obs.status}</strong>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
