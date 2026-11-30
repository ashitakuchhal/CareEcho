import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Square,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api';
import { TRANSLATIONS } from '../i18n/translations';
import {
  getSpeechRecognitionClass,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
  type SpeechRecognitionInstance,
} from '../utils/speech';
import type {
  ExtractedObservationDraft,
  ExtractionResponse,
  MedicationSchedule,
  ObservationCategory,
  ObservationDestination,
  PatientRecord,
  SupportedLanguage,
  UserAccount,
  UserRole,
} from '../../../shared/types';

interface VoiceAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  activePatient: PatientRecord;
  language: SupportedLanguage;
  onSaved: () => void;
  initialPromptText?: string;
}

type WorkflowStage = 'capture' | 'clarify' | 'confirm' | 'retrieval' | 'saved';

const CATEGORIES: ObservationCategory[] = [
  'Pain',
  'Symptoms',
  'Mood',
  'Sleep',
  'Medication',
  'Vital signs',
  'Nursing observations',
  'Physiotherapy activities',
  'Mobility',
  'Recovery milestones',
  'General notes',
];

const DESTINATIONS: ObservationDestination[] = [
  'Patient Journal',
  'Medication Tracker',
  'Nursing Log',
  'Physiotherapy & Recovery',
  'Caregiver Portal',
];

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  activePatient,
  language,
  onSaved,
  initialPromptText = '',
}) => {
  const t = TRANSLATIONS[language];
  const speechSupported = isSpeechRecognitionSupported();
  const ttsSupported = isSpeechSynthesisSupported();

  const [stage, setStage] = useState<WorkflowStage>('capture');
  const [isListening, setIsListening] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [transcript, setTranscript] = useState(initialPromptText);
  const [interimText, setInterimText] = useState('');
  const [silenceWindowSec, setSilenceWindowSec] = useState<number>(8);
  const [unclearWords, setUnclearWords] = useState<string[]>([]);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Multiple speakers check
  const [sharedRoomMode, setSharedRoomMode] = useState(false);
  const [speakerConfirmedRole, setSpeakerConfirmedRole] = useState<UserRole>(currentUser.role);
  const [speakerConfirmed, setSpeakerConfirmed] = useState(true);

  // Extracted result & editing
  const [extraction, setExtraction] = useState<ExtractionResponse | null>(null);
  const [drafts, setDrafts] = useState<ExtractedObservationDraft[]>([]);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [clarificationAnswer, setClarificationAnswer] = useState('');
  const [schedules, setSchedules] = useState<MedicationSchedule[]>([]);
  const [savedResult, setSavedResult] = useState<{
    message: string;
    items: Array<{ id: string; category: string; destination: string; structured_observation: string; created_at: string }>;
    urgentAlerts: string[];
  } | null>(null);

  // Verbal command listener for confirmation stage
  const [listeningCommand, setListeningCommand] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const shouldKeepListeningRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      cleanupRecognition();
      stopSpeaking();
      return;
    }
    setStage('capture');
    setTranscript(initialPromptText);
    setInterimText('');
    setUnclearWords([]);
    setSpeechNotice(null);
    setSaveError(null);
    setExtraction(null);
    setDrafts([]);
    setSavedResult(null);
    setSpeakerConfirmedRole(currentUser.role);
    setSpeakerConfirmed(!sharedRoomMode);

    // Load schedules for medication disambiguation if needed
    api.getMedications(currentUser.id, activePatient.id)
      .then((res) => setSchedules(res.schedules))
      .catch(() => setSchedules([]));
  }, [isOpen, activePatient.id, currentUser.id, currentUser.role, initialPromptText]);

  const cleanupRecognition = () => {
    shouldKeepListeningRef.current = false;
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setListeningCommand(false);
  };

  const resetSilenceTimer = () => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
    }
    silenceTimerRef.current = window.setTimeout(() => {
      if (shouldKeepListeningRef.current) {
        setSpeechNotice(
          `Listening paused after ${silenceWindowSec}s of silence. Tap Resume to continue speaking or Analyze to review.`
        );
        pauseListening();
      }
    }, silenceWindowSec * 1000);
  };

  const startListening = () => {
    const RecognitionClass = getSpeechRecognitionClass();
    if (!RecognitionClass) {
      setSpeechNotice(
        'Browser speech recognition is not available in this browser. Please type or select a demonstration phrase below.'
      );
      return;
    }

    setSpeechNotice(null);
    setIsPaused(false);
    speakText(t.voicePromptGreeting, language);

    const startRec = () => {
      const recognition = new RecognitionClass();
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        resetSilenceTimer();
        let finalChunk = '';
        let interimChunk = '';
        const lowConf: string[] = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          const conf = result[0]?.confidence ?? 1;
          if (result.isFinal) {
            finalChunk += text + ' ';
            if (conf > 0 && conf < 0.65) {
              lowConf.push(text.trim());
            }
          } else {
            interimChunk += text;
          }
        }

        if (finalChunk.trim()) {
          setTranscript((prev) => (prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()));
        }
        if (lowConf.length > 0) {
          setUnclearWords((prev) => Array.from(new Set([...prev, ...lowConf])));
        }
        setInterimText(interimChunk);
      };

      recognition.onerror = (event) => {
        if (event.error === 'no-speech') {
          setSpeechNotice(t.voiceNoisePrompt);
        } else if (event.error === 'audio-capture' || event.error === 'not-allowed') {
          setSpeechNotice(
            'Microphone access was denied or no microphone was detected. You can type or edit your update manually below.'
          );
          cleanupRecognition();
        } else {
          setSpeechNotice(t.voiceNoisePrompt);
        }
      };

      recognition.onend = () => {
        if (shouldKeepListeningRef.current) {
          // Accommodate elderly/hesitant pauses by gently restarting until silence timer or Stop
          try {
            recognition.start();
          } catch {
            setIsListening(false);
          }
        } else {
          setIsListening(false);
        }
      };

      recognitionRef.current = recognition;
      try {
        shouldKeepListeningRef.current = true;
        recognition.start();
        setIsListening(true);
        resetSilenceTimer();
      } catch {
        setSpeechNotice(
          'Could not start browser speech recognition. Please enter or select text manually.'
        );
      }
    };

    // Short delay so TTS greeting doesn't immediately feed into mic
    window.setTimeout(startRec, ttsSupported ? 650 : 50);
  };

  const pauseListening = () => {
    shouldKeepListeningRef.current = false;
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setIsPaused(true);
  };

  const stopAndReview = () => {
    cleanupRecognition();
    setIsPaused(false);
    if (interimText.trim()) {
      setTranscript((prev) => (prev ? `${prev.trim()} ${interimText.trim()}` : interimText.trim()));
      setInterimText('');
    }
  };

  const handleAnalyze = async () => {
    stopAndReview();
    const cleaned = transcript.trim();
    if (!cleaned) {
      setSpeechNotice('Please speak or enter a health update before analyzing.');
      return;
    }

    if (sharedRoomMode && !speakerConfirmed) {
      setSpeechNotice(t.whoIsSpeaking);
      return;
    }

    setIsAnalyzing(true);
    setSaveError(null);
    try {
      const res = await api.extractVoice(currentUser.id, {
        patientId: activePatient.id,
        transcript: cleaned,
        language,
        unclearWords,
      });
      setExtraction(res);

      if (res.intent === 'retrieval' && res.retrieval_summary) {
        setStage('retrieval');
        speakText(res.retrieval_summary.answer, language);
        return;
      }

      setDrafts(res.observations);
      const needsClarification = res.observations.some((o) => o.clarification_question !== null);
      if (needsClarification && res.clarification_prompt) {
        setStage('clarify');
        speakText(res.clarification_prompt, language);
      } else {
        setStage('confirm');
        const readback = buildReadbackSentence(res.observations);
        speakText(readback, language);
      }
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const buildReadbackSentence = (items: ExtractedObservationDraft[]): string => {
    if (items.length === 0) return 'No observations extracted.';
    const summary = items.map((i) => i.structured_observation.replace(/\.$/, '')).join(', and ');
    return `I've recorded that ${summary}. Is that correct? You can say Yes, Change it, Repeat, or Cancel.`;
  };

  const applyClarificationAnswer = (skip = false) => {
    const targetIdx = drafts.findIndex((d) => d.clarification_question !== null);
    if (targetIdx === -1) {
      setStage('confirm');
      return;
    }

    const updated = [...drafts];
    const target = { ...updated[targetIdx] };

    if (!skip && clarificationAnswer.trim()) {
      if (target.clarification_field === 'pain_score') {
        const num = Number.parseInt(clarificationAnswer.replace(/[^\d]/g, ''), 10);
        if (!Number.isNaN(num) && num >= 0 && num <= 10) {
          target.pain_score = num;
          target.structured_observation = `${target.body_location ? `${target.body_location} pain` : 'Pain'} rated ${num}/10${
            target.change_direction === 'Improved' ? ' (decreased)' : target.change_direction === 'Worsened' ? ' (increased)' : ''
          }.`;
        }
      } else if (target.clarification_field === 'medication_schedule') {
        const matched = schedules.find(
          (s) =>
            s.id === clarificationAnswer ||
            s.medication_name.toLowerCase().includes(clarificationAnswer.toLowerCase())
        );
        if (matched) {
          target.structured_data = {
            ...target.structured_data,
            schedule_id: matched.id,
            medication_name: matched.medication_name,
            time_slot: matched.time_slot,
          };
          target.structured_observation = `Possible missed dose reported: ${matched.medication_name} (${matched.time_slot}, ${matched.schedule_time}).`;
          target.needs_medication_disambiguation = false;
        }
      } else {
        target.structured_observation = `${target.structured_observation} (${clarificationAnswer.trim()})`;
      }
    }

    target.clarification_question = null;
    target.clarification_field = null;
    updated[targetIdx] = target;
    setDrafts(updated);
    setClarificationAnswer('');

    const nextClarify = updated.find((d) => d.clarification_question !== null);
    if (nextClarify?.clarification_question) {
      speakText(nextClarify.clarification_question, language);
    } else {
      setStage('confirm');
      speakText(buildReadbackSentence(updated), language);
    }
  };

  const startVerbalCommandListener = () => {
    const RecognitionClass = getSpeechRecognitionClass();
    if (!RecognitionClass) return;
    cleanupRecognition();
    const rec = new RecognitionClass();
    rec.lang = language;
    rec.continuous = false;
    rec.interimResults = false;
    setListeningCommand(true);

    rec.onresult = (event) => {
      const cmd = (event.results[0]?.[0]?.transcript || '').toLowerCase();
      setListeningCommand(false);
      if (/\b(yes|correct|confirm|save|haan|ho|aama|sahi)\b/i.test(cmd)) {
        handleConfirmAndSave();
      } else if (/\b(change|edit|modify|badlo)\b/i.test(cmd)) {
        if (drafts[0]) setEditingDraftId(drafts[0].tempId);
      } else if (/\b(repeat|again|dobara)\b/i.test(cmd)) {
        speakText(buildReadbackSentence(drafts), language);
      } else if (/\b(cancel|stop|no|nahi|mat)\b/i.test(cmd)) {
        onClose();
      }
    };
    rec.onerror = () => setListeningCommand(false);
    rec.onend = () => setListeningCommand(false);
    try {
      rec.start();
    } catch {
      setListeningCommand(false);
    }
  };

  const handleConfirmAndSave = async () => {
    if (drafts.length === 0) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const sourceLabel = speechSupported
        ? `${speakerConfirmedRole.charAt(0).toUpperCase() + speakerConfirmedRole.slice(1)} voice entry`
        : `${speakerConfirmedRole.charAt(0).toUpperCase() + speakerConfirmedRole.slice(1)} manual entry`;

      const res = await api.confirmObservations(currentUser.id, activePatient.id, {
        original_transcript: transcript.trim(),
        language,
        source: sourceLabel,
        speaker_confirmed_role: speakerConfirmedRole,
        observations: drafts.map((d) => ({
          category: d.category,
          destination: d.destination,
          body_location: d.body_location,
          pain_score: d.pain_score,
          sleep_quality: d.sleep_quality,
          mood_state: d.mood_state,
          change_direction: d.change_direction,
          structured_observation: d.structured_observation,
          structured_data: d.structured_data,
          status: d.status,
        })),
      });

      setSavedResult({
        message: res.message || t.voiceSavedSuccess,
        items: res.savedObservations,
        urgentAlerts: res.urgentAlerts || [],
      });
      setStage('saved');
      speakText(t.voiceSavedSuccess, language);
      onSaved();
    } catch (err) {
      const apiErr = err as ApiError;
      setSaveError(
        apiErr.message ||
          'Unable to save right now. Your transcript and extracted edits are preserved — please retry.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const updateDraft = (tempId: string, patch: Partial<ExtractedObservationDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)));
  };

  const samplePhrases = [
    {
      label: 'Multi-clause (Pain + Sleep)',
      text: "My left leg hurts less today, but I couldn't sleep properly last night.",
    },
    {
      label: 'Hinglish Pain Update',
      text: 'Aaj left leg mein pain kam hai.',
    },
    {
      label: 'Tanglish Recovery',
      text: 'Innaiku konjam better ah irukku.',
    },
    {
      label: 'Missed Medication',
      text: 'I think I missed my afternoon tablet.',
    },
    {
      label: 'Nurse Vitals',
      text: "The patient's blood pressure is 120 over 80.",
    },
    {
      label: 'Physio Milestone',
      text: 'The patient walked ten steps with assistance today.',
    },
    {
      label: 'Ask 7-Day History',
      text: "How has the patient's pain changed this week?",
    },
    {
      label: 'Urgent Flag Demo',
      text: 'I am having severe breathing difficulty.',
    },
  ];

  if (!isOpen) return null;

  const activeClarification = drafts.find((d) => d.clarification_question !== null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="CareEcho Voice Interaction"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-teal-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-teal-700 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Mic className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold leading-tight">{t.speakNow}</h2>
              <p className="text-xs text-teal-100">
                {activePatient.full_name} ({activePatient.id}) · Language: {language}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              cleanupRecognition();
              stopSpeaking();
              onClose();
            }}
            className="rounded-xl p-2 text-teal-100 hover:bg-white/15 hover:text-white"
            aria-label="Close voice assistant"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Privacy & Browser Speech Notice */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
            <p className="font-medium">
              Privacy & Speech Recognition Notice: CareEcho does not record or store raw audio. Only your reviewed transcript is saved.
              {speechSupported
                ? ' When using microphone dictation, audio may be processed by your browser’s speech recognition service.'
                : ' Browser speech recognition is unavailable here — manual text entry and demo speech chips work identically.'}
            </p>
          </div>

          {/* Multiple Speaker / Shared Device Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
            <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sharedRoomMode}
                onChange={(e) => {
                  setSharedRoomMode(e.target.checked);
                  setSpeakerConfirmed(!e.target.checked);
                }}
                className="h-4 w-4 accent-teal-600"
              />
              Shared bedside device (confirm who is speaking)
            </label>
            {sharedRoomMode && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-amber-700 flex items-center gap-1">
                  <UserCheck className="h-4 w-4" /> {t.whoIsSpeaking}
                </span>
                {(['patient', 'caregiver', 'nurse', 'physiotherapist', 'doctor'] as UserRole[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      setSpeakerConfirmedRole(role);
                      setSpeakerConfirmed(true);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize border ${
                      speakerConfirmed && speakerConfirmedRole === role
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Connectivity / Error Banner (Preserves transcript) */}
          {saveError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">Save Failed — Unsaved Transcript Preserved</p>
                  <p className="mt-1 text-rose-800">{saveError}</p>
                </div>
                {stage === 'confirm' && (
                  <button
                    onClick={handleConfirmAndSave}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Save
                  </button>
                )}
              </div>
            </div>
          )}

          {/* STAGE 1 & 2: CAPTURE */}
          {stage === 'capture' && (
            <div className="space-y-5">
              {/* Spoken Greeting & Mic Trigger */}
              <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-gradient-to-b from-teal-50/50 to-white p-6 text-center">
                <p className="mb-4 text-base font-medium text-slate-800">
                  “{t.voicePromptGreeting}”
                </p>

                <div className="relative my-2 flex items-center justify-center">
                  {isListening && (
                    <span className="animate-pulse-ring absolute h-24 w-24 rounded-full bg-teal-400/40" />
                  )}
                  <button
                    type="button"
                    onClick={isListening ? pauseListening : startListening}
                    className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition-transform active:scale-95 ${
                      isListening
                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                        : 'bg-teal-600 text-white hover:bg-teal-700'
                    }`}
                    aria-label={isListening ? t.pauseListening : t.startListening}
                  >
                    {isListening ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {!isListening && !isPaused && (
                    <button
                      type="button"
                      onClick={startListening}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      <Mic className="h-4 w-4" /> {t.startListening}
                    </button>
                  )}
                  {isListening && (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
                        <span className="h-2 w-2 rounded-full bg-rose-600 animate-pulse" /> Listening ({language})
                      </span>
                      <button
                        type="button"
                        onClick={pauseListening}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Pause className="h-4 w-4" /> {t.pauseListening}
                      </button>
                      <button
                        type="button"
                        onClick={stopAndReview}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900"
                      >
                        <Square className="h-4 w-4" /> {t.stopListening}
                      </button>
                    </>
                  )}
                  {isPaused && !isListening && (
                    <button
                      type="button"
                      onClick={startListening}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                    >
                      <Play className="h-4 w-4" /> {t.resumeListening}
                    </button>
                  )}
                  {ttsSupported && (
                    <button
                      type="button"
                      onClick={() => speakText(t.voicePromptGreeting, language)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100"
                    >
                      <Volume2 className="h-4 w-4" /> Read Prompt
                    </button>
                  )}
                </div>

                {/* Silence Tolerance Setting for Elderly / Hesitant Speech */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600">
                  <span className="font-medium">Pause tolerance (for slow/hesitant speech):</span>
                  {[3, 8, 15].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setSilenceWindowSec(sec)}
                      className={`rounded-lg px-2.5 py-1 font-medium border ${
                        silenceWindowSec === sec
                          ? 'border-teal-600 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {sec === 3 ? 'Standard (3s)' : sec === 8 ? 'Elderly Friendly (8s)' : 'Extended (15s)'}
                    </button>
                  ))}
                </div>
              </div>

              {speechNotice && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-center justify-between gap-2">
                  <span>{speechNotice}</span>
                  <button
                    type="button"
                    onClick={startListening}
                    className="shrink-0 rounded-lg bg-amber-700 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    Retry Mic
                  </button>
                </div>
              )}

              {/* Editable Transcript & Manual Fallback */}
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  {t.manualFallbackLabel}
                </label>
                <textarea
                  value={transcript + (interimText ? ` ${interimText}` : '')}
                  onChange={(e) => {
                    setInterimText('');
                    setTranscript(e.target.value);
                  }}
                  rows={3}
                  placeholder="Speak naturally or type here, e.g., My left leg hurts less today, but I couldn't sleep properly last night."
                  className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base text-slate-900 shadow-xs focus:border-teal-600"
                />
              </div>

              {/* Quick Hackathon Demo Phrases */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Quick Demo Inputs (Multilingual & Workflow Tests)
                </p>
                <div className="flex flex-wrap gap-2">
                  {samplePhrases.map((sp) => (
                    <button
                      key={sp.label}
                      type="button"
                      onClick={() => setTranscript(sp.text)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-900"
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 3/4: CLARIFICATION (One short question at a time) */}
          {stage === 'clarify' && activeClarification && (
            <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
              <div className="flex items-start gap-3">
                <HelpCircle className="h-6 w-6 shrink-0 text-amber-700 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                    Quick Clarification (1 question at a time)
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">
                    {activeClarification.clarification_question}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    For: {activeClarification.structured_observation}
                  </p>
                </div>
              </div>

              {activeClarification.clarification_field === 'pain_score' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setClarificationAnswer(String(num))}
                        className={`min-h-[44px] rounded-xl border text-sm font-bold ${
                          clarificationAnswer === String(num)
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-teal-50'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              ) : activeClarification.clarification_field === 'medication_schedule' ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {schedules.map((sched) => (
                    <button
                      key={sched.id}
                      type="button"
                      onClick={() => setClarificationAnswer(sched.id)}
                      className={`rounded-xl border p-3 text-left text-sm ${
                        clarificationAnswer === sched.id
                          ? 'border-teal-600 bg-teal-50 text-teal-900'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-semibold">{sched.medication_name}</div>
                      <div className="text-xs text-slate-600">
                        {sched.time_slot} · {sched.schedule_time} · {sched.dosage}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <input
                  type="text"
                  value={clarificationAnswer}
                  onChange={(e) => setClarificationAnswer(e.target.value)}
                  placeholder="Enter your answer..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                />
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => applyClarificationAnswer(false)}
                  disabled={!clarificationAnswer.trim()}
                  className="min-h-[44px] rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  Apply Answer
                </button>
                <button
                  type="button"
                  onClick={() => applyClarificationAnswer(true)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Skip Question
                </button>
              </div>
            </div>
          )}

          {/* STAGE 5: CONFIRMATION & CORRECTIONS */}
          {stage === 'confirm' && extraction && (
            <div className="space-y-4">
              {/* Urgent Escalation Banner */}
              {extraction.escalation_alerts.length > 0 && (
                <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-950">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="h-6 w-6 shrink-0 text-rose-600 mt-0.5" />
                    <div>
                      <h3 className="font-bold text-rose-900">
                        Potential Urgent Symptom Flagged — Alert Healthcare Team Immediately
                      </h3>
                      {extraction.escalation_alerts.map((al) => (
                        <p key={al.ruleId} className="mt-1 text-sm text-rose-900">
                          {al.alertMessage} (Matched: “{al.matchedPhrase}”)
                        </p>
                      ))}
                      <p className="mt-2 text-xs text-rose-800">
                        Prototype escalation rule only. Confirming will flag this observation and notify the assigned doctor and nurse immediately.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Unclear Speech Warning */}
              {extraction.has_unclear_terms && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
                  <p className="font-semibold">Uncertain Speech Detected</p>
                  <p className="mt-1">
                    Please verify or edit the highlighted uncertain portion(s):{' '}
                    <span className="font-mono font-bold bg-amber-200/80 px-1.5 py-0.5 rounded">
                      {extraction.unclear_terms.join(', ')}
                    </span>
                    . Uncertain values are never saved as verified without your confirmation.
                  </p>
                </div>
              )}

              {/* Preserved Original Transcript */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Preserved Original Transcript ({extraction.language})
                </span>
                <p className="mt-1 italic text-slate-800">“{extraction.transcript}”</p>
              </div>

              {/* Extracted Observation Cards */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-700">
                  Extracted Structured Observations ({drafts.length}) — Review before saving
                </h3>

                {drafts.map((draft) => {
                  const isEditing = editingDraftId === draft.tempId;
                  return (
                    <div
                      key={draft.tempId}
                      className="rounded-2xl border border-teal-200 bg-white p-4 shadow-xs space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                            {draft.category}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            → {draft.destination}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                            {draft.status}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingDraftId(isEditing ? null : draft.tempId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" /> {isEditing ? 'Done Editing' : t.changeIt}
                        </button>
                      </div>

                      {isEditing ? (
                        <div className="grid gap-3 sm:grid-cols-2 pt-1">
                          <div>
                            <label className="text-xs font-medium text-slate-600">Category</label>
                            <select
                              value={draft.category}
                              onChange={(e) => updateDraft(draft.tempId, { category: e.target.value as ObservationCategory })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-medium text-slate-600">Destination Section</label>
                            <select
                              value={draft.destination}
                              onChange={(e) => updateDraft(draft.tempId, { destination: e.target.value as ObservationDestination })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            >
                              {DESTINATIONS.map((dest) => (
                                <option key={dest} value={dest}>{dest}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-medium text-slate-600">Body Location (optional)</label>
                            <input
                              type="text"
                              value={draft.body_location || ''}
                              onChange={(e) => updateDraft(draft.tempId, { body_location: e.target.value || null })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-medium text-slate-600">Pain Score 0–10 (leave blank if unstated)</label>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={draft.pain_score ?? ''}
                              onChange={(e) => {
                                const v = e.target.value === '' ? null : Math.min(10, Math.max(0, Number(e.target.value)));
                                updateDraft(draft.tempId, { pain_score: v });
                              }}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-xs font-medium text-slate-600">Structured Observation</label>
                            <input
                              type="text"
                              value={draft.structured_observation}
                              onChange={(e) => updateDraft(draft.tempId, { structured_observation: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          <p className="text-base font-medium text-slate-900">
                            {draft.structured_observation}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                            <span>Patient: <strong>{activePatient.id}</strong></span>
                            <span>Speaker: <strong className="capitalize">{speakerConfirmedRole}</strong> ({currentUser.name})</span>
                            {draft.body_location && <span>Location: <strong>{draft.body_location}</strong></span>}
                            {draft.pain_score !== null && <span>Pain Score: <strong>{draft.pain_score}/10</strong></span>}
                            {draft.sleep_quality && <span>Sleep: <strong>{draft.sleep_quality}</strong></span>}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Verbal Command Bar */}
              {speechSupported && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-900">
                  <span>
                    Say <strong>“Yes”</strong>, <strong>“Change it”</strong>, <strong>“Repeat”</strong>, or <strong>“Cancel”</strong> — or use the buttons below.
                  </span>
                  <button
                    type="button"
                    onClick={startVerbalCommandListener}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold ${
                      listeningCommand ? 'bg-rose-600 text-white' : 'bg-teal-700 text-white hover:bg-teal-800'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {listeningCommand ? 'Listening for command…' : 'Speak Command'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* RETRIEVAL RESULT STAGE */}
          {stage === 'retrieval' && extraction?.retrieval_summary && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-teal-800">
                    7-Day Record Retrieval Summary
                  </span>
                  {ttsSupported && (
                    <button
                      type="button"
                      onClick={() => speakText(extraction.retrieval_summary!.answer, language)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-200"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> Read Aloud
                    </button>
                  )}
                </div>
                <p className="mt-2 text-base font-medium text-slate-900">
                  {extraction.retrieval_summary.answer}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-slate-700">
                  Supporting Saved Records ({extraction.retrieval_summary.supporting_records.length})
                </h4>
                {extraction.retrieval_summary.supporting_records.map((rec) => (
                  <div key={rec.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span className="font-semibold text-teal-800">{rec.category}</span>
                      <span>{new Date(rec.created_at).toLocaleString()}</span>
                    </div>
                    <p className="mt-1 text-slate-800">{rec.structured_observation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 6: SAVED */}
          {stage === 'saved' && savedResult && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" />
                  <div>
                    <h3 className="text-lg font-bold">{savedResult.message}</h3>
                    <p className="mt-1 text-sm text-emerald-800">
                      Synchronized across authorized patient, clinical, caregiver, and insights dashboards.
                    </p>
                  </div>
                </div>
              </div>

              {savedResult.urgentAlerts.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 font-medium">
                  Urgent Escalation Alert Sent: {savedResult.urgentAlerts[0]}
                </div>
              )}

              <div className="space-y-2">
                {savedResult.items.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-teal-800">
                        {item.category} → {item.destination}
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-800">{item.structured_observation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
          {stage === 'capture' && (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={isAnalyzing || !transcript.trim()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
              >
                {isAnalyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {t.analyzeTranscript}
              </button>
            </>
          )}

          {stage === 'confirm' && (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStage('capture')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-4 w-4" /> Edit Transcript
                </button>
                <button
                  type="button"
                  onClick={() => speakText(buildReadbackSentence(drafts), language)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100"
                >
                  <Volume2 className="h-4 w-4" /> {t.repeatAloud}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  {t.cancel}
                </button>
              </div>
              <button
                type="button"
                onClick={handleConfirmAndSave}
                disabled={isSaving}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {t.yesSave}
              </button>
            </>
          )}

          {(stage === 'retrieval' || stage === 'saved') && (
            <div className="flex w-full justify-between">
              <button
                type="button"
                onClick={() => {
                  setStage('capture');
                  setTranscript('');
                  setSavedResult(null);
                }}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                New Update
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700"
              >
                Done
              </button>
            </div>
          )}

          {stage === 'clarify' && (
            <button
              type="button"
              onClick={() => setStage('capture')}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              Back to Transcript
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
