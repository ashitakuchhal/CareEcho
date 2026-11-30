import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Mic,
  Pill,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';
import type {
  MedicationAdministration,
  MedicationReport,
  MedicationSchedule,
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

export const MedicationSection: React.FC<Props> = ({
  currentUser,
  activePatient,
  refreshKey,
  onOpenVoice,
  onDataChanged,
}) => {
  const [schedules, setSchedules] = useState<MedicationSchedule[]>([]);
  const [reports, setReports] = useState<MedicationReport[]>([]);
  const [administrations, setAdministrations] = useState<MedicationAdministration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isClinician = currentUser.role === 'nurse' || currentUser.role === 'doctor';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getMedications(currentUser.id, activePatient.id);
      setSchedules(res.schedules);
      setReports(res.reports);
      setAdministrations(res.administrations);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activePatient.id, currentUser.id, refreshKey]);

  const handleReportMissed = async (sched: MedicationSchedule) => {
    setError(null);
    setStatusMessage(null);
    try {
      await api.reportMissedDose(currentUser.id, activePatient.id, {
        scheduleId: sched.id,
        medicationName: sched.medication_name,
        timeSlot: sched.time_slot,
        notes: `Reported via Medication Tracker (${sched.time_slot} ${sched.schedule_time})`,
      });
      setStatusMessage(
        `Reported possible missed dose for ${sched.medication_name} (Status: Reported – Pending Verification). Responsible nurse and caregiver notified. Do not take an extra dose without clinical guidance.`
      );
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAdminister = async (
    sched: MedicationSchedule,
    status: 'Administered' | 'Missed (Verified)' | 'Withheld'
  ) => {
    setError(null);
    setStatusMessage(null);
    try {
      await api.administerMedication(currentUser.id, activePatient.id, {
        scheduleId: sched.id,
        scheduledFor: `${sched.schedule_time} (${sched.time_slot})`,
        status,
        notes: `Confirmed by ${currentUser.name}`,
      });
      setStatusMessage(`Recorded ${sched.medication_name} as ${status} with audit entry.`);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleVerifyReport = async (
    report: MedicationReport,
    outcome: 'Administered' | 'Missed (Verified)' | 'Withheld'
  ) => {
    setError(null);
    setStatusMessage(null);
    try {
      await api.verifyMissedReport(currentUser.id, activePatient.id, report.id, {
        outcome,
        resolutionNote: `Reviewed and verified by ${currentUser.name} as ${outcome}`,
      });
      setStatusMessage(`Report ${report.id} verified as ${outcome}.`);
      onDataChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
        Loading medication tracker...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Safety Banner */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-bold">Medication Tracker — Demonstration Prescription Records Only</p>
          <p className="mt-0.5 text-xs text-sky-900">
            CareEcho never recommends taking an extra tablet or modifying a dose. Only authorized nurses or doctors can confirm medication administration.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenVoice('I think I missed my afternoon tablet.')}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700"
        >
          <Mic className="h-4 w-4" /> Report via Voice
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}

      {/* Scheduled Medications */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold text-slate-900">
          Scheduled Medications for {activePatient.full_name} ({activePatient.id})
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {schedules.map((sched) => (
            <div
              key={sched.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                      <Pill className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900">{sched.medication_name}</h4>
                      <p className="text-xs text-slate-600">{sched.dosage}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    <Clock className="h-3.5 w-3.5" /> {sched.time_slot} · {sched.schedule_time}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-700">{sched.instructions}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => handleReportMissed(sched)}
                  className="min-h-[40px] rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Report Possible Missed Dose
                </button>
                {isClinician ? (
                  <button
                    type="button"
                    onClick={() => handleAdminister(sched, 'Administered')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-4 w-4" /> Confirm Administered
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Clinical administration confirmation restricted to Nurse/Doctor
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Missed-Dose Reports */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold text-slate-900">
          Missed-Dose Reports ({reports.length})
        </h3>
        {reports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No missed-dose reports recorded.
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className={`rounded-2xl border p-4 ${
                  rep.status === 'Reported – Pending Verification'
                    ? 'border-amber-300 bg-amber-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle
                      className={`h-5 w-5 ${
                        rep.status === 'Reported – Pending Verification'
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    />
                    <span className="font-bold text-slate-900">{rep.medication_name}</span>
                    {rep.time_slot && (
                      <span className="text-xs text-slate-600">({rep.time_slot})</span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                      rep.status === 'Reported – Pending Verification'
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-emerald-100 text-emerald-900'
                    }`}
                  >
                    {rep.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{rep.notes}</p>
                {rep.original_transcript && (
                  <p className="mt-1 text-xs text-slate-500">
                    Transcript: <em>“{rep.original_transcript}”</em> · Reported {new Date(rep.created_at).toLocaleString()}
                  </p>
                )}
                {rep.verified_by_name && (
                  <p className="mt-2 text-xs font-medium text-emerald-800">
                    Verified by {rep.verified_by_name} at{' '}
                    {rep.verified_at ? new Date(rep.verified_at).toLocaleString() : ''} — {rep.resolution_note}
                  </p>
                )}
                {isClinician && rep.status === 'Reported – Pending Verification' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerifyReport(rep, 'Missed (Verified)')}
                      className="min-h-[38px] rounded-xl bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                    >
                      Verify as Missed Dose
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyReport(rep, 'Administered')}
                      className="min-h-[38px] rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Confirm Actually Administered
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Verified Administration History */}
      <section className="space-y-3">
        <h3 className="text-lg font-bold text-slate-900">
          Verified Medication Administration History ({administrations.length})
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Medication</th>
                <th className="px-4 py-3">Scheduled</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Confirmed By</th>
                <th className="px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {administrations.map((adm) => (
                <tr key={adm.id}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{adm.medication_name}</td>
                  <td className="px-4 py-3 text-slate-600">{adm.scheduled_for}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {adm.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{adm.confirmed_by_name}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(adm.confirmed_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
