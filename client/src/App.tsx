import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  BookHeart,
  Footprints,
  Globe,
  HeartHandshake,
  HeartPulse,
  Info,
  LogOut,
  Menu,
  Mic,
  Pill,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  Type,
  UserCircle2,
  X,
} from 'lucide-react';
import { api } from './api';
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from './i18n/translations';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { JournalSection } from './sections/JournalSection';
import { MedicationSection } from './sections/MedicationSection';
import { DoctorSection } from './sections/DoctorSection';
import { NursingSection } from './sections/NursingSection';
import { PhysioSection } from './sections/PhysioSection';
import { CaregiverSection } from './sections/CaregiverSection';
import { InsightsSection } from './sections/InsightsSection';
import { AboutSection } from './sections/AboutSection';
import type {
  MedicationSchedule,
  NotificationItem,
  ObservationRecord,
  PatientRecord,
  PhysiotherapyRecord,
  SectionId,
  SupportedLanguage,
  UserAccount,
  UserRole,
} from '../../shared/types';

function getAllowedSections(role: UserRole): SectionId[] {
  switch (role) {
    case 'patient':
      return ['journal', 'medications', 'caregiver', 'insights', 'about'];
    case 'doctor':
      return ['doctor', 'journal', 'medications', 'nursing', 'physio', 'insights', 'about'];
    case 'nurse':
      return ['nursing', 'medications', 'journal', 'insights', 'about'];
    case 'physiotherapist':
      return ['physio', 'insights', 'journal', 'about'];
    case 'caregiver':
      return ['caregiver', 'medications', 'insights', 'about'];
  }
}

function getDefaultSection(role: UserRole): SectionId {
  switch (role) {
    case 'patient':
      return 'journal';
    case 'doctor':
      return 'doctor';
    case 'nurse':
      return 'nursing';
    case 'physiotherapist':
      return 'physio';
    case 'caregiver':
      return 'caregiver';
  }
}

export const App: React.FC = () => {
  const [demoUsers, setDemoUsers] = useState<UserAccount[]>([]);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [activePatient, setActivePatient] = useState<PatientRecord | null>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('journal');
  const [language, setLanguage] = useState<SupportedLanguage>('en-IN');
  const [fontScale, setFontScale] = useState<number>(1);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  // Patient quick-overview strip data
  const [recentObs, setRecentObs] = useState<ObservationRecord[]>([]);
  const [todayMeds, setTodayMeds] = useState<MedicationSchedule[]>([]);
  const [recentPhysio, setRecentPhysio] = useState<PhysiotherapyRecord[]>([]);

  // Notifications & modals
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voicePrefill, setVoicePrefill] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const t = TRANSLATIONS[language];

  useEffect(() => {
    document.documentElement.style.setProperty('--ce-font-scale', String(fontScale));
  }, [fontScale]);

  useEffect(() => {
    api
      .getDemoUsers()
      .then((res) => setDemoUsers(res.users))
      .catch((err) => setBootError((err as Error).message));
  }, []);

  const loadWorkspaceData = async (user: UserAccount, preferredPatientId?: string) => {
    try {
      const [patRes, notifRes] = await Promise.all([
        api.getPatients(user.id),
        api.getNotifications(user.id),
      ]);
      setPatients(patRes.patients);
      setNotifications(notifRes.notifications);

      const chosen =
        patRes.patients.find((p) => p.id === preferredPatientId) ||
        patRes.patients[0] ||
        null;
      setActivePatient(chosen);

      if (chosen) {
        const [obsRes, medRes, phyRes] = await Promise.allSettled([
          api.getObservations(user.id, chosen.id),
          api.getMedications(user.id, chosen.id),
          api.getPhysio(user.id, chosen.id),
        ]);
        setRecentObs(obsRes.status === 'fulfilled' ? obsRes.value.observations.slice(0, 3) : []);
        setTodayMeds(medRes.status === 'fulfilled' ? medRes.value.schedules : []);
        setRecentPhysio(phyRes.status === 'fulfilled' ? phyRes.value.records.slice(0, 2) : []);
      }
    } catch (err) {
      setBootError((err as Error).message);
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadWorkspaceData(currentUser, activePatient?.id);
    }
  }, [currentUser, refreshKey]);

  const handleSelectDemoUser = (user: UserAccount) => {
    setCurrentUser(user);
    setLanguage(user.preferred_language || 'en-IN');
    setActiveSection(getDefaultSection(user.role));
    setActivePatient(null);
    setNotifOpen(false);
    setMobileMenuOpen(false);
  };

  const handleSelectPatient = (patient: PatientRecord) => {
    setActivePatient(patient);
    setRefreshKey((k) => k + 1);
  };

  const handleOpenVoice = (prefill = '') => {
    setVoicePrefill(prefill);
    setVoiceOpen(true);
  };

  const handleMarkNotifRead = async (id: string) => {
    if (!currentUser) return;
    await api.markNotificationRead(currentUser.id, id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const NAV_META: Record<SectionId, { label: string; icon: React.ReactNode }> = {
    journal: { label: t.nav.journal, icon: <BookHeart className="h-4 w-4" /> },
    medications: { label: t.nav.medications, icon: <Pill className="h-4 w-4" /> },
    doctor: { label: t.nav.doctor, icon: <Stethoscope className="h-4 w-4" /> },
    nursing: { label: t.nav.nursing, icon: <HeartPulse className="h-4 w-4" /> },
    physio: { label: t.nav.physio, icon: <Footprints className="h-4 w-4" /> },
    caregiver: { label: t.nav.caregiver, icon: <HeartHandshake className="h-4 w-4" /> },
    insights: { label: t.nav.insights, icon: <TrendingUp className="h-4 w-4" /> },
    about: { label: t.nav.about, icon: <Info className="h-4 w-4" /> },
  };

  // ==================== LOGIN SCREEN ====================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-teal-50 via-slate-50 to-white">
        {/* Top Demo Notice */}
        <div className="bg-teal-800 px-4 py-2 text-center text-xs font-medium text-teal-50">
          {t.demoBanner}
        </div>

        <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-md">
              <Activity className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                {t.appName}
              </h1>
              <p className="text-xs text-slate-600">{t.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Font Size Control */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
              <Type className="h-4 w-4 text-slate-500" />
              {[
                { label: 'A', scale: 1 },
                { label: 'A+', scale: 1.14 },
                { label: 'A++', scale: 1.28 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setFontScale(opt.scale)}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${
                    fontScale === opt.scale
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Language Selector */}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
              <Globe className="h-4 w-4 text-teal-700" />
              <select
                aria-label={t.selectLanguage}
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeName} ({lang.name})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6 space-y-8">
          <div className="rounded-3xl border border-teal-200 bg-white p-6 sm:p-8 shadow-sm space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {t.demoLoginHeading}
            </h2>
            <p className="text-base text-slate-600 max-w-3xl">
              {t.demoLoginSub}
            </p>
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-950 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-700" />
              <span>
                <strong>Prototype Authentication Notice:</strong> These are instant fictional demonstration accounts for hackathon evaluation (not production login). {t.nonDiagnosticNotice}
              </span>
            </div>
          </div>

          {bootError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
              Could not reach CareEcho backend: {bootError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {demoUsers.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => handleSelectDemoUser(user)}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-teal-500 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 text-sm font-bold text-teal-900">
                      {user.avatar_initials}
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-700 group-hover:bg-teal-100 group-hover:text-teal-900">
                      {user.role}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{user.name}</h3>
                  <p className="mt-1 text-sm text-slate-600">{user.title}</p>
                  {user.linked_patient_id && (
                    <p className="mt-2 font-mono text-xs text-teal-700">
                      Linked Record: {user.linked_patient_id}
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-sm font-semibold text-teal-700">
                  <span>{t.signInAs}</span>
                  <span>→</span>
                </div>
              </button>
            ))}
          </div>
        </main>
      </div>
    );
  }

  // ==================== AUTHENTICATED APPLICATION SHELL ====================
  const allowedSections = getAllowedSections(currentUser.role);

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f8f7]">
      {/* Demo & Safety Bar */}
      <div className="bg-teal-900 px-4 py-1.5 text-center text-[11px] font-medium text-teal-100">
        {t.demoBanner} · {t.nonDiagnosticNotice}
      </div>

      {/* Top Application Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-xl border border-slate-200 p-2 text-slate-700 lg:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold text-slate-900">{t.appName}</span>
              <span className="hidden sm:inline-block ml-2 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-teal-800 border border-teal-200">
                {currentUser.role}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Patient selector for multi-patient clinical roles */}
            {patients.length > 1 && activePatient && (
              <select
                aria-label="Active Patient"
                value={activePatient.id}
                onChange={(e) => {
                  const found = patients.find((p) => p.id === e.target.value);
                  if (found) handleSelectPatient(found);
                }}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.id})
                  </option>
                ))}
              </select>
            )}

            {/* Prominent Voice Button on EVERY dashboard */}
            {activePatient && (
              <button
                type="button"
                onClick={() => handleOpenVoice()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-teal-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-teal-700"
              >
                <Mic className="h-4 w-4" />
                <span className="hidden sm:inline">{t.speakNow}</span>
                <span className="sm:hidden">Voice</span>
              </button>
            )}

            {/* Language Selector */}
            <select
              aria-label={t.selectLanguage}
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.shortLabel} · {l.nativeName}
                </option>
              ))}
            </select>

            {/* Font size toggle */}
            <div className="hidden md:flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              {[
                { label: 'A', scale: 1 },
                { label: 'A+', scale: 1.14 },
                { label: 'A++', scale: 1.28 },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setFontScale(opt.scale)}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${
                    fontScale === opt.scale ? 'bg-teal-600 text-white' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                aria-label={t.notifications}
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-sm font-bold text-slate-900">
                      {t.notifications} ({unreadCount} unread)
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500">No notifications yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleMarkNotifRead(n.id)}
                          className={`w-full p-3.5 text-left hover:bg-slate-50 ${
                            !n.is_read ? 'bg-teal-50/50' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-bold ${
                                n.severity === 'urgent'
                                  ? 'text-rose-700'
                                  : n.severity === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-teal-800'
                              }`}
                            >
                              {n.title}
                            </span>
                            {!n.is_read && (
                              <span className="h-2 w-2 rounded-full bg-teal-600 shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-700">{n.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {new Date(n.created_at).toLocaleString()}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Demo Role Switcher */}
            <select
              aria-label={t.switchDemoRole}
              value={currentUser.id}
              onChange={(e) => {
                const next = demoUsers.find((u) => u.id === e.target.value);
                if (next) handleSelectDemoUser(next);
              }}
              className="hidden sm:block rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"
            >
              {demoUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  Demo: {u.role} — {u.name.split(' (')[0]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setCurrentUser(null)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title={t.logout}
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden md:inline">{t.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        {/* Sidebar Navigation */}
        <aside
          className={`${
            mobileMenuOpen ? 'block fixed inset-y-0 left-0 z-40 w-72 bg-white p-4 shadow-2xl overflow-y-auto' : 'hidden'
          } lg:block lg:w-64 lg:shrink-0`}
        >
          <div className="space-y-4">
            {/* Signed-in user card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 font-bold text-teal-900">
                  {currentUser.avatar_initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{currentUser.name}</p>
                  <p className="truncate text-xs capitalize text-slate-500">{currentUser.role}</p>
                </div>
              </div>
              {activePatient && (
                <div className="mt-3 rounded-xl bg-teal-50/70 p-2.5 text-xs">
                  <div className="font-semibold text-teal-950">{activePatient.full_name}</div>
                  <div className="text-teal-800">
                    {t.patientIdLabel}: <span className="font-mono font-bold">{activePatient.id}</span>
                  </div>
                  <div className="text-teal-700 mt-0.5">{activePatient.ward_room}</div>
                </div>
              )}
            </div>

            {/* Section Links */}
            <nav className="space-y-1" aria-label="CareEcho Sections">
              {allowedSections.map((secId) => {
                const meta = NAV_META[secId];
                const isActive = activeSection === secId;
                return (
                  <button
                    key={secId}
                    type="button"
                    onClick={() => {
                      setActiveSection(secId);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full min-h-[46px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white hover:text-teal-900'
                    }`}
                  >
                    {meta.icon}
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Mobile role switcher */}
            <div className="sm:hidden pt-2 border-t border-slate-200">
              <label className="text-xs font-semibold text-slate-600">{t.switchDemoRole}</label>
              <select
                value={currentUser.id}
                onChange={(e) => {
                  const next = demoUsers.find((u) => u.id === e.target.value);
                  if (next) handleSelectDemoUser(next);
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                {demoUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.role}: {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main className="min-w-0 flex-1 space-y-6">
          {/* Patient Welcome Summary Strip (when Patient is signed in) */}
          {currentUser.role === 'patient' && activePatient && activeSection !== 'about' && (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-bold uppercase text-slate-500">{t.recentObservations}</p>
                {recentObs.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No entries yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-800">
                    {recentObs.map((o) => (
                      <li key={o.id} className="truncate">
                        • <strong>{o.category}:</strong> {o.structured_observation}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-bold uppercase text-slate-500">{t.todaysMedications}</p>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-800">
                  {todayMeds.map((m) => (
                    <li key={m.id} className="flex justify-between gap-2">
                      <span className="truncate font-medium">{m.medication_name}</span>
                      <span className="text-teal-700 font-semibold shrink-0">{m.schedule_time}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-bold uppercase text-slate-500">{t.recentRecovery}</p>
                {recentPhysio.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No physiotherapy entries yet.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-800">
                    {recentPhysio.map((p) => (
                      <li key={p.id}>
                        • <strong>{p.activity}</strong> {p.steps ? `(${p.steps} steps)` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Active Section View */}
          {!activePatient && activeSection !== 'about' ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">
              <UserCircle2 className="mx-auto h-10 w-10 text-slate-400" />
              <p className="mt-2 font-semibold">No accessible patient records found for this account.</p>
            </div>
          ) : (
            <>
              {activeSection === 'journal' && activePatient && (
                <JournalSection
                  currentUser={currentUser}
                  activePatient={activePatient}
                  language={language}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                  onDataChanged={() => setRefreshKey((k) => k + 1)}
                />
              )}
              {activeSection === 'medications' && activePatient && (
                <MedicationSection
                  currentUser={currentUser}
                  activePatient={activePatient}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                  onDataChanged={() => setRefreshKey((k) => k + 1)}
                />
              )}
              {activeSection === 'doctor' && activePatient && (
                <DoctorSection
                  currentUser={currentUser}
                  patients={patients}
                  activePatient={activePatient}
                  onSelectPatient={handleSelectPatient}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                />
              )}
              {activeSection === 'nursing' && activePatient && (
                <NursingSection
                  currentUser={currentUser}
                  activePatient={activePatient}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                  onDataChanged={() => setRefreshKey((k) => k + 1)}
                />
              )}
              {activeSection === 'physio' && activePatient && (
                <PhysioSection
                  currentUser={currentUser}
                  activePatient={activePatient}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                  onDataChanged={() => setRefreshKey((k) => k + 1)}
                />
              )}
              {activeSection === 'caregiver' && activePatient && (
                <CaregiverSection
                  currentUser={currentUser}
                  activePatient={activePatient}
                  language={language}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                  onDataChanged={() => setRefreshKey((k) => k + 1)}
                />
              )}
              {activeSection === 'insights' && activePatient && (
                <InsightsSection
                  currentUser={currentUser}
                  activePatient={activePatient}
                  refreshKey={refreshKey}
                  onOpenVoice={handleOpenVoice}
                />
              )}
              {activeSection === 'about' && <AboutSection />}
            </>
          )}
        </main>
      </div>

      {/* Reusable Voice Assistant Modal */}
      {activePatient && (
        <VoiceAssistantModal
          isOpen={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          currentUser={currentUser}
          activePatient={activePatient}
          language={language}
          initialPromptText={voicePrefill}
          onSaved={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </div>
  );
};
