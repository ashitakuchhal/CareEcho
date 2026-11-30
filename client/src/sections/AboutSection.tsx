import React from 'react';
import { CheckCircle2, HeartHandshake, Info, ShieldAlert, Users } from 'lucide-react';

export const AboutSection: React.FC = () => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-2xl border border-teal-200 bg-white p-6 shadow-xs space-y-3">
        <span className="inline-block rounded-full bg-teal-100 px-3 py-0.5 text-xs font-bold text-teal-900">
          Project Impact & Prototype Overview
        </span>
        <h2 className="text-2xl font-bold text-slate-900">About CareEcho</h2>
        <p className="text-sm leading-relaxed text-slate-700">
          CareEcho is a voice-first, multilingual patient care and continuous documentation prototype. It helps patients express everyday health experiences — pain, sleep quality, mood, symptoms, and medication concerns — through natural speech and converts those conversations into structured, confirmed, timestamped records shared across doctors, nurses, physiotherapists, and authorized family caregivers.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <Users className="h-5 w-5 text-teal-600" /> Primary Beneficiaries
          </h3>
          <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
            <li>Elderly patients who find typing small interfaces difficult</li>
            <li>Long-term hospital and postoperative recovery patients</li>
            <li>Individuals living with paralysis or limited hand mobility</li>
            <li>People with neurological conditions such as Alzheimer’s</li>
            <li>Patients undergoing multi-week physical rehabilitation</li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2.5">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-teal-600" /> Secondary Beneficiaries
          </h3>
          <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-5">
            <li>Doctors reviewing longitudinal trends between rounds</li>
            <li>Nurses managing vitals, shift handovers, and missed-dose checks</li>
            <li>Physiotherapists tracking mobility steps and assistance levels</li>
            <li>Family caregivers staying informed within patient-defined permissions</li>
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <Info className="h-5 w-5 text-sky-600" /> What Changes Compared With Today
        </h3>
        <p className="text-sm text-slate-700 leading-relaxed">
          Today, everyday patient observations are often shared verbally at bedside, written informally on paper, or forgotten between consultations. CareEcho bridges that gap by turning natural spoken updates in English, Hindi, Tamil, Marathi, Bengali, and mixed-language expressions into structured, patient-confirmed records. It is designed to complement existing hospital management systems rather than replace them.
        </p>
      </div>

      <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-5 space-y-3">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-teal-700" /> Proposed Evaluation Targets & Pilot Assumptions (Not Achieved Results)
        </h3>
        <p className="text-xs text-slate-600">
          The following are proposed evaluation metrics and pilot planning assumptions for future validation, not completed study outcomes:
        </p>
        <div className="grid gap-2 sm:grid-cols-2 text-sm text-slate-800">
          <div>• Reduced routine documentation time</div>
          <div>• Increased number of daily patient-reported observations</div>
          <div>• Fewer communication gaps during nursing shift handovers</div>
          <div>• Greater patient independence across mobility barriers</div>
          <div>• Accurate transcription and structured extraction</div>
          <div>• Improved accessibility across five Indian languages</div>
          <div>• Higher patient and clinician satisfaction</div>
        </div>
        <div className="rounded-xl bg-white p-3.5 text-xs text-slate-700 border border-teal-100">
          <strong>Proposed Pilot Scope (Assumption):</strong> An initial 8-week evaluation across 3 facilities is proposed to involve approximately <strong>300 patients, 150 healthcare professionals, and 300 caregivers (~750 participants total)</strong>.
        </div>
      </div>

      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-2">
        <h3 className="font-bold text-amber-950 flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-amber-700" /> Safety, Privacy & Prototype Limitations
        </h3>
        <ul className="space-y-1 text-xs text-amber-950 list-disc pl-5">
          <li>CareEcho is a hackathon prototype using fictional demonstration data and demo role switching — not production authentication.</li>
          <li>It is not clinically certified, hospital-ready, or compliant with healthcare regulations without formal validation and security hardening.</li>
          <li>CareEcho never diagnoses conditions, prescribes medication, or recommends altering doses.</li>
          <li>Urgent symptom escalation rules shown here are illustrative and must be configured and approved by a participating healthcare facility before real-world use.</li>
          <li>CareEcho does not store microphone audio by default; browser speech recognition accuracy varies by browser, microphone, and regional accent.</li>
        </ul>
      </div>
    </div>
  );
};
