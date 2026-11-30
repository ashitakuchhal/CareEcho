import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  FileText,
  Mic,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type {
  NursingObservation,
  ObservationRecord,
  PatientRecord,
  PhysiotherapyRecord,
  UserAccount,
} from '../../../shared/types';

interface Props {
  currentUser: UserAccount;
  patients: PatientRecord[];
  activePatient: PatientRecord;
  onSelectPatient: (patient: PatientRecord) => void;
  refreshKey: number;
  onOpenVoice: (prefill?: string) => void;
}

export const DoctorSection: React.FC<Props> = ({
  currentUser,
  patients,
  activePatient,
  onSelectPatient,
  refreshKey,
  onOpenVoice,
}) => {
  const [observations, setObservations] = useState<ObservationRecord[]>([]);
  const [nursing, setNursing] = useState<NursingObservation[]>([]);
  const [physio, setPhysio] = useState<PhysiotherapyRecord[]>([]);
  const [painTrend, setPainTrend] = useState<Array<{ label: string; painScore: number }>>([]);
  const [typeFilter, setTypeFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.getObservations(currentUser.id, activePatient.id, {
        category: typeFilter,
        date: dateFilter || undefined,
      }),
      api.getNursing(currentUser.id, activePatient.id),
      api.getPhysio(currentUser.id, activePatient.id),
      api.getInsights(currentUser.id, activePatient.id),
    ])
      .then(([obsRes, nurRes, phyRes, insRes]) => {
        if (!active) return;
        setObservations(obsRes.observations);
        setNursing(nurRes.records);
        setPhysio(phyRes.records);
        setPainTrend(insRes.painTrend);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activePatient.id, currentUser.id, typeFilter, dateFilter, refreshKey]);

  const flagged = observations.filter((o) => o.is_flagged === 1);

  return (
    <div className="space-y-6">
      {/* Clinician Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
            <Stethoscope className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Doctor’s Clinical Overview</h2>
            <p className="text-sm text-slate-600">
              Longitudinal patient-reported journals, nursing vitals, and rehabilitation progress. CareEcho never generates autonomous diagnoses or prescriptions.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenVoice("How has the patient's pain changed this week?")}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Mic className="h-4 w-4" /> Voice Query / Note
        </button>
      </div>

      {/* Assigned Patient Switcher */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
          <Users className="h-4 w-4" /> Assigned Patients ({patients.length})
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          {patients.map((p) => {
            const selected = p.id === activePatient.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPatient(p)}
                className={`rounded-2xl border p-4 text-left transition-all ${
                  selected
                    ? 'border-teal-600 bg-teal-50/70 shadow-xs ring-2 ring-teal-500/20'
                    : 'border-slate-200 bg-white hover:border-teal-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-teal-800">{p.id}</span>
                  <span className="text-xs text-slate-500">{p.ward_room}</span>
                </div>
                <div className="mt-1 font-bold text-slate-900">{p.full_name}</div>
                <div className="mt-0.5 text-xs text-slate-600 line-clamp-2">{p.care_context}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Flagged Urgent Observations */}
      {flagged.length > 0 && (
        <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 space-y-2">
          <div className="flex items-center gap-2 font-bold text-rose-900">
            <AlertTriangle className="h-5 w-5 text-rose-600" />
            Flagged Observations Requiring Clinical Review ({flagged.length})
          </div>
          {flagged.map((f) => (
            <div key={f.id} className="rounded-xl bg-white/90 p-3 text-sm border border-rose-200">
              <div className="flex justify-between text-xs text-rose-800 font-semibold">
                <span>{f.flag_reason}</span>
                <span>{new Date(f.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-1 text-slate-900">{f.structured_observation}</p>
              <p className="mt-0.5 text-xs text-slate-500">Original transcript: “{f.original_transcript}”</p>
            </div>
          ))}
        </div>
      )}

      {/* Charts & Clinical Summary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-bold text-slate-900 mb-1 flex items-center gap-2">
            <Activity className="h-4 w-4 text-teal-600" /> Recorded Pain Score History (Actual Values Only)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Displays only patient-confirmed numeric pain scores (0–10). Unscored entries are never fabricated.
          </p>
          {painTrend.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
              No numeric pain scores recorded for this patient yet.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={painTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="painScore"
                    name="Pain (0-10)"
                    stroke="#0d9488"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#0d9488' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Recent Nursing & Rehab Snapshot */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="font-bold text-slate-900">Recent Nursing & Physiotherapy Snapshot</h3>
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase text-slate-500">Latest Nursing Vitals</p>
            {nursing.slice(0, 2).map((n) => (
              <div key={n.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
                <div className="flex justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{n.nurse_name}</span>
                  <span>{new Date(n.created_at).toLocaleString()}</span>
                </div>
                <div className="mt-1 font-medium text-slate-900">
                  {n.systolic_bp && n.diastolic_bp ? `BP ${n.systolic_bp}/${n.diastolic_bp} mmHg · ` : ''}
                  {n.heart_rate ? `HR ${n.heart_rate} bpm · ` : ''}
                  {n.oxygen_saturation ? `SpO2 ${n.oxygen_saturation}% · ` : ''}
                  {n.shift_note}
                </div>
              </div>
            ))}
            {nursing.length === 0 && <p className="text-xs text-slate-500">No nursing entries yet.</p>}
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase text-slate-500">Latest Physiotherapy Milestones</p>
            {physio.slice(0, 2).map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
                <div className="flex justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{p.physio_name}</span>
                  <span>{new Date(p.recorded_at).toLocaleString()}</span>
                </div>
                <div className="mt-1 font-medium text-slate-900">
                  {p.activity} {p.steps !== null ? `· ${p.steps} steps` : ''} ({p.assistance_level})
                </div>
              </div>
            ))}
            {physio.length === 0 && <p className="text-xs text-slate-500">No physiotherapy entries yet.</p>}
          </div>
        </div>
      </div>

      {/* Filterable Patient Observation History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <FileText className="h-4 w-4 text-teal-600" /> Chronological Patient Observations
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              <option value="All">All Categories</option>
              <option value="Pain">Pain</option>
              <option value="Sleep">Sleep</option>
              <option value="Mood">Mood</option>
              <option value="Symptoms">Symptoms</option>
              <option value="Medication">Medication</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading patient history...</p>
        ) : (
          <div className="space-y-2.5">
            {observations.map((obs) => (
              <div key={obs.id} className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-sm">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                  <span>
                    <strong className="text-teal-800">{obs.category}</strong> · {obs.speaker_name} ({obs.speaker_role})
                  </span>
                  <span>{new Date(obs.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900">{obs.structured_observation}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Transcript: “{obs.original_transcript}” · {obs.status}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
