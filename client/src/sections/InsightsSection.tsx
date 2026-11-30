import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  FileSearch,
  Mic,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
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
  AuditLogEntry,
  ObservationRecord,
  PatientRecord,
  UserAccount,
} from '../../../shared/types';

interface Props {
  currentUser: UserAccount;
  activePatient: PatientRecord;
  refreshKey: number;
  onOpenVoice: (prefill?: string) => void;
}

export const InsightsSection: React.FC<Props> = ({
  currentUser,
  activePatient,
  refreshKey,
  onOpenVoice,
}) => {
  const [painTrend, setPainTrend] = useState<Array<{ label: string; painScore: number }>>([]);
  const [sleepTrend, setSleepTrend] = useState<Array<{ label: string; qualityScore: number; qualityLabel: string }>>([]);
  const [mobilityTrend, setMobilityTrend] = useState<Array<{ label: string; steps: number }>>([]);
  const [moodHistory, setMoodHistory] = useState<ObservationRecord[]>([]);
  const [timeline, setTimeline] = useState<Array<{
    id: string;
    timestamp: string;
    section: string;
    title: string;
    detail: string;
    actor: string;
    status: string;
    isFlagged: boolean;
  }>>([]);
  const [adherence, setAdherence] = useState({
    administeredCount: 0,
    verifiedMissedCount: 0,
    pendingReportCount: 0,
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [showAudit, setShowAudit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api
      .getInsights(currentUser.id, activePatient.id)
      .then((res) => {
        setPainTrend(res.painTrend);
        setSleepTrend(res.sleepTrend);
        setMobilityTrend(res.mobilityTrend);
        setMoodHistory(res.moodHistory);
        setTimeline(res.timeline);
        setAdherence(res.adherenceSummary);
      })
      .catch((err) => setError((err as Error).message));

    if (currentUser.role !== 'caregiver') {
      api
        .getAuditLogs(currentUser.id, activePatient.id)
        .then((res) => setAuditLogs(res.logs))
        .catch(() => setAuditLogs([]));
    }
  }, [activePatient.id, currentUser.id, currentUser.role, refreshKey]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
            <TrendingUp className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Progress & Insights · {activePatient.full_name} ({activePatient.id})
            </h2>
            <p className="text-sm text-slate-600">
              Unified recovery timeline and real-data trends across all authorized CareEcho sections. Missing points are never fabricated.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenVoice("How has the patient's pain changed this week?")}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <Mic className="h-4 w-4" /> Ask About Recovery
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Unified Timeline Events</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{timeline.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Confirmed Meds Given</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">{adherence.administeredCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Pending Dose Reports</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{adherence.pendingReportCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Mood Observations</p>
          <p className="mt-1 text-2xl font-bold text-teal-800">{moodHistory.length}</p>
        </div>
      </div>

      {/* Real-Data Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pain Trend */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-bold text-slate-900 text-sm mb-3">Pain Score Trend (0–10)</h3>
          {painTrend.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 text-center px-4">
              No numeric pain scores recorded yet.
            </div>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={painTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="painScore" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Sleep Quality Trend */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-bold text-slate-900 text-sm mb-3">Sleep Quality (1=Poor, 2=Fair, 3=Good)</h3>
          {sleepTrend.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 text-center px-4">
              No sleep observations recorded yet.
            </div>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sleepTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 3]} ticks={[1, 2, 3]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="qualityScore" name="Sleep Quality" fill="#0284c7" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Mobility Steps Trend */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="font-bold text-slate-900 text-sm mb-3">Mobility & Walking Steps</h3>
          {mobilityTrend.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 text-center px-4">
              No walking steps recorded yet.
            </div>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mobilityTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="steps" name="Steps" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Unified Chronological Timeline */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Clock className="h-4 w-4 text-teal-600" /> Unified Chronological Patient Timeline
          </h3>
          {currentUser.role !== 'caregiver' && (
            <button
              type="button"
              onClick={() => setShowAudit((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSearch className="h-3.5 w-3.5" /> {showAudit ? 'Hide Audit Trail' : `View Audit Trail (${auditLogs.length})`}
            </button>
          )}
        </div>

        {showAudit && currentUser.role !== 'caregiver' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 max-h-64 overflow-y-auto">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Patient Record Audit Trail
            </h4>
            {auditLogs.map((log) => (
              <div key={log.id} className="text-xs border-b border-slate-200 pb-1.5 last:border-0">
                <span className="font-mono font-bold text-teal-800">{log.action}</span> ·{' '}
                <span className="font-semibold">{log.actor_name}</span> ({log.actor_role}) ·{' '}
                <span className="text-slate-500">{new Date(log.created_at).toLocaleString()}</span>
                {log.details && <div className="text-slate-700 mt-0.5">{log.details}</div>}
              </div>
            ))}
          </div>
        )}

        {timeline.length === 0 ? (
          <p className="text-sm text-slate-500">No permitted timeline records available.</p>
        ) : (
          <div className="space-y-3">
            {timeline.map((item) => (
              <div
                key={`${item.section}-${item.id}`}
                className={`rounded-xl border p-3.5 text-sm ${
                  item.isFlagged ? 'border-rose-300 bg-rose-50/50' : 'border-slate-100 bg-slate-50/70'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-teal-100 px-2.5 py-0.5 font-bold text-teal-900">
                      {item.section}
                    </span>
                    <span className="font-semibold text-slate-800">{item.title}</span>
                    {item.isFlagged && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                        <AlertTriangle className="h-3 w-3" /> Attention
                      </span>
                    )}
                  </div>
                  <span className="text-slate-500">{new Date(item.timestamp).toLocaleString()}</span>
                </div>
                <p className="mt-1.5 text-slate-900">{item.detail}</p>
                <p className="mt-1 text-xs text-slate-500">
                  By {item.actor} · Status: <strong>{item.status}</strong>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
