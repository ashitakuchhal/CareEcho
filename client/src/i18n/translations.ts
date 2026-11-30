import type { SupportedLanguage } from '../../../shared/types';

export interface LanguageOption {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  shortLabel: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en-IN', name: 'English (India)', nativeName: 'English', shortLabel: 'EN' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी', shortLabel: 'HI' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்', shortLabel: 'TA' },
  { code: 'mr-IN', name: 'Marathi', nativeName: 'मराठी', shortLabel: 'MR' },
  { code: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা', shortLabel: 'BN' },
];

export interface TranslationStrings {
  appName: string;
  tagline: string;
  demoBanner: string;
  nonDiagnosticNotice: string;
  selectLanguage: string;
  demoLoginHeading: string;
  demoLoginSub: string;
  signInAs: string;
  speakNow: string;
  voicePromptGreeting: string;
  voiceSavedSuccess: string;
  voiceNoisePrompt: string;
  whoIsSpeaking: string;
  yesSave: string;
  changeIt: string;
  repeatAloud: string;
  cancel: string;
  startListening: string;
  pauseListening: string;
  resumeListening: string;
  stopListening: string;
  analyzeTranscript: string;
  manualFallbackLabel: string;
  nav: {
    journal: string;
    medications: string;
    doctor: string;
    nursing: string;
    physio: string;
    caregiver: string;
    insights: string;
    about: string;
  };
  welcomeBack: string;
  notifications: string;
  switchDemoRole: string;
  logout: string;
  fontSize: string;
  patientIdLabel: string;
  recentObservations: string;
  todaysMedications: string;
  recentRecovery: string;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationStrings> = {
  'en-IN': {
    appName: 'CareEcho',
    tagline: 'Voice-first multilingual patient care & continuous documentation',
    demoBanner: 'Hackathon Prototype · Fictional Demonstration Data Only · No External AI Keys Required',
    nonDiagnosticNotice: 'Documentation & care-coordination tool only. CareEcho never diagnoses conditions, prescribes medication, or modifies treatment.',
    selectLanguage: 'Language',
    demoLoginHeading: 'Choose a Demo Role to Explore CareEcho',
    demoLoginSub: 'All seven care sections share one synchronized SQLite patient record. Select any fictional demonstration account below.',
    signInAs: 'Enter Workspace',
    speakNow: 'Speak Health Update',
    voicePromptGreeting: 'How are you feeling, or what would you like to update today?',
    voiceSavedSuccess: 'Your observations have been saved successfully.',
    voiceNoisePrompt: "There's some background noise. Could you repeat that last part?",
    whoIsSpeaking: 'Who is speaking?',
    yesSave: 'Yes, Confirm & Save',
    changeIt: 'Change it',
    repeatAloud: 'Repeat',
    cancel: 'Cancel',
    startListening: 'Start Microphone',
    pauseListening: 'Pause',
    resumeListening: 'Resume',
    stopListening: 'Stop & Review',
    analyzeTranscript: 'Analyze & Extract Observations',
    manualFallbackLabel: 'Type or edit transcript manually (works even if microphone is unavailable)',
    nav: {
      journal: 'Patient Journal',
      medications: 'Medication Tracker',
      doctor: "Doctor's Dashboard",
      nursing: 'Nursing Log',
      physio: 'Physiotherapy & Recovery',
      caregiver: 'Caregiver Portal',
      insights: 'Progress & Insights',
      about: 'About CareEcho',
    },
    welcomeBack: 'Welcome',
    notifications: 'Notifications',
    switchDemoRole: 'Switch Demo Role',
    logout: 'Sign Out',
    fontSize: 'Text Size',
    patientIdLabel: 'Patient ID',
    recentObservations: 'Recent Observations',
    todaysMedications: "Today's Medication Schedule",
    recentRecovery: 'Recent Recovery Progress',
  },
  'hi-IN': {
    appName: 'CareEcho',
    tagline: 'आवाज़-आधारित बहुभाषी रोगी देखभाल और स्वास्थ्य दस्तावेज़ीकरण',
    demoBanner: 'हैकाथॉन प्रोटोटाइप · केवल काल्पनिक डेमो डेटा · बिना बाहरी API कुंजी के चलता है',
    nonDiagnosticNotice: 'यह केवल दस्तावेज़ीकरण और देखभाल समन्वय मंच है। CareEcho कभी भी निदान या दवा का नुस्खा नहीं देता।',
    selectLanguage: 'भाषा',
    demoLoginHeading: 'CareEcho देखने के लिए डेमो भूमिका चुनें',
    demoLoginSub: 'सभी सात विभाग एक ही SQLite रोगी रिकॉर्ड से जुड़े हैं। नीचे कोई भी डेमो खाता चुनें।',
    signInAs: 'डैशबोर्ड खोलें',
    speakNow: 'आवाज़ से अपडेट दर्ज करें',
    voicePromptGreeting: 'आज आप कैसा महसूस कर रहे हैं, या आप क्या अपडेट करना चाहेंगे?',
    voiceSavedSuccess: 'आपके अवलोकन सफलतापूर्वक सहेजे गए हैं।',
    voiceNoisePrompt: 'पीछे कुछ शोर है। क्या आप कृपया आखिरी हिस्सा दोहरा सकते हैं?',
    whoIsSpeaking: 'कौन बोल रहा है?',
    yesSave: 'हाँ, सहेजें',
    changeIt: 'बदलें',
    repeatAloud: 'दोहराएँ',
    cancel: 'रद्द करें',
    startListening: 'माइक शुरू करें',
    pauseListening: 'रोकें',
    resumeListening: 'फिर शुरू करें',
    stopListening: 'रोकें और जाँचें',
    analyzeTranscript: 'विश्लेषण करें',
    manualFallbackLabel: 'यहाँ लिखें या सुधारें (माइक न होने पर भी काम करता है)',
    nav: {
      journal: 'रोगी डायरी',
      medications: 'दवा ट्रैकर',
      doctor: 'डॉक्टर डैशबोर्ड',
      nursing: 'नर्सिंग लॉग',
      physio: 'फिजियोथेरेपी और रिकवरी',
      caregiver: 'देखभालकर्ता पोर्टल',
      insights: 'प्रगति और विश्लेषण',
      about: 'CareEcho के बारे में',
    },
    welcomeBack: 'नमस्ते',
    notifications: 'सूचनाएँ',
    switchDemoRole: 'डेमो भूमिका बदलें',
    logout: 'बाहर निकलें',
    fontSize: 'फ़ॉन्ट आकार',
    patientIdLabel: 'रोगी आईडी',
    recentObservations: 'हाल के अवलोकन',
    todaysMedications: 'आज की दवा सूची',
    recentRecovery: 'हाल की रिकवरी प्रगति',
  },
  'ta-IN': {
    appName: 'CareEcho',
    tagline: 'குரல் வழி பன்மொழி நோயாளர் பராமரிப்பு மற்றும் ஆவணப்படுத்தல்',
    demoBanner: 'ஹேக்கத்தான் முன்மாதிரி · கற்பனை மாதிரி தரவு மட்டும் · வெளிப்புற AI விசை தேவையில்லை',
    nonDiagnosticNotice: 'இது ஆவணப்படுத்தல் மற்றும் பராமரிப்பு ஒருங்கிணைப்பு கருவி மட்டுமே. மருத்துவ நோய் கண்டறிதல் அல்லது மருந்து பரிந்துரை செய்யாது.',
    selectLanguage: 'மொழி',
    demoLoginHeading: 'CareEcho-வை காண ஒரு மாதிரி பாத்திரத்தைத் தேர்ந்தெடுக்கவும்',
    demoLoginSub: 'ஏழு பிரிவுகளும் ஒரே SQLite நோயாளர் பதிவைப் பகிர்கின்றன.',
    signInAs: 'உள்நுழைக',
    speakNow: 'குரல் மூலம் பதிவு செய்',
    voicePromptGreeting: 'இன்று நீங்கள் எப்படி உணர்கிறீர்கள், அல்லது என்ன புதுப்பிக்க விரும்புகிறீர்கள்?',
    voiceSavedSuccess: 'உங்கள் பதிவுகள் வெற்றிகரமாக சேமிக்கப்பட்டுள்ளன.',
    voiceNoisePrompt: 'பின்னணியில் சத்தம் உள்ளது. கடைசி பகுதியை மீண்டும் சொல்ல முடியுமா?',
    whoIsSpeaking: 'யார் பேசுகிறார்கள்?',
    yesSave: 'ஆம், சேமி',
    changeIt: 'மாற்று',
    repeatAloud: 'மீண்டும் கேள்',
    cancel: 'ரத்து செய்',
    startListening: 'மைக் தொடங்கு',
    pauseListening: 'இடைநிறுத்து',
    resumeListening: 'தொடர்',
    stopListening: 'நிறுத்தி சரிபார்',
    analyzeTranscript: 'பகுப்பாய்வு செய்',
    manualFallbackLabel: 'இங்கே தட்டச்சு செய்யவும் அல்லது திருத்தவும்',
    nav: {
      journal: 'நோயாளர் நாட்குறிப்பு',
      medications: 'மருந்து கண்காணிப்பு',
      doctor: 'மருத்துவர் பலகை',
      nursing: 'செவிலியர் பதிவு',
      physio: 'பிசியோதெரபி & மீட்பு',
      caregiver: 'பராமரிப்பாளர் தளம்',
      insights: 'முன்னேற்றம் & விவரம்',
      about: 'CareEcho பற்றி',
    },
    welcomeBack: 'வணக்கம்',
    notifications: 'அறிவிப்புகள்',
    switchDemoRole: 'பாத்திரம் மாற்று',
    logout: 'வெளியேறு',
    fontSize: 'எழுத்து அளவு',
    patientIdLabel: 'நோயாளர் எண்',
    recentObservations: 'சமீபத்திய பதிவுகள்',
    todaysMedications: 'இன்றைய மருந்து அட்டவணை',
    recentRecovery: 'சமீபத்திய மீட்பு முன்னேற்றம்',
  },
  'mr-IN': {
    appName: 'CareEcho',
    tagline: 'आवाजावर आधारित बहुभाषिक रुग्ण सेवा आणि दैनंदिन नोंदी',
    demoBanner: 'हॅकाथॉन प्रोटोटाइप · केवळ काल्पनिक डेमो डेटा · बाह्य API की आवश्यक नाही',
    nonDiagnosticNotice: 'हे केवळ नोंदणी आणि काळजी समन्वयाचे साधन आहे. CareEcho निदान किंवा औषधोपचार सुचवत नाही.',
    selectLanguage: 'भाषा',
    demoLoginHeading: 'CareEcho पाहण्यासाठी डेमो भूमिका निवडा',
    demoLoginSub: 'सर्व सात विभाग एकाच SQLite रुग्ण नोंदीशी जोडलेले आहेत.',
    signInAs: 'प्रवेश करा',
    speakNow: 'आवाजाने नोंद करा',
    voicePromptGreeting: 'आज तुम्हाला कसे वाटत आहे किंवा तुम्हाला कोणती माहिती नोंदवायची आहे?',
    voiceSavedSuccess: 'तुमच्या नोंदी यशस्वीरित्या जतन केल्या आहेत.',
    voiceNoisePrompt: 'मागे थोडा आवाज येत आहे. कृपया शेवटचा भाग पुन्हा सांगाल का?',
    whoIsSpeaking: 'कोण बोलत आहे?',
    yesSave: 'होय, जतन करा',
    changeIt: 'बदला',
    repeatAloud: 'पुन्हा ऐका',
    cancel: 'रद्द करा',
    startListening: 'माइक सुरू करा',
    pauseListening: 'थांबवा',
    resumeListening: 'पुन्हा सुरू करा',
    stopListening: 'थांबवून तपासा',
    analyzeTranscript: 'विश्लेषण करा',
    manualFallbackLabel: 'येथे टाइप किंवा दुरुस्त करा (माइक नसल्यासही वापरता येते)',
    nav: {
      journal: 'रुग्ण दैनंदिनी',
      medications: 'औषध नोंदवही',
      doctor: 'डॉक्टर डॅशबोर्ड',
      nursing: 'नर्सिंग नोंद',
      physio: 'फिजिओथेरपी व सुधारणा',
      caregiver: 'काळजीवाहक पोर्टल',
      insights: 'प्रगती आणि विश्लेषण',
      about: 'CareEcho विषयी',
    },
    welcomeBack: 'नमस्कार',
    notifications: 'सूचना',
    switchDemoRole: 'डेमो भूमिका बदला',
    logout: 'बाहेर पडा',
    fontSize: 'अक्षर आकार',
    patientIdLabel: 'रुग्ण क्रमांक',
    recentObservations: 'अलीकडील नोंदी',
    todaysMedications: 'आजची औषधे',
    recentRecovery: 'अलीकडील सुधारणा',
  },
  'bn-IN': {
    appName: 'CareEcho',
    tagline: 'ভয়েস-ভিত্তিক বহুভাষিক রোগী যত্ন ও স্বাস্থ্য নথিভুক্তিকরণ',
    demoBanner: 'হ্যাকাথন প্রোটোটাইপ · শুধুমাত্র কাল্পনিক ডেমো ডেটা · কোনো বাহ্যিক API কী প্রয়োজন নেই',
    nonDiagnosticNotice: 'এটি শুধুমাত্র নথিভুক্তিকরণ ও যত্ন সমন্বয়ের মাধ্যম। CareEcho কখনোই রোগ নির্ণয় বা ওষুধের প্রেসক্রিপশন দেয় না।',
    selectLanguage: 'ভাষা',
    demoLoginHeading: 'CareEcho দেখতে একটি ডেমো ভূমিকা বেছে নিন',
    demoLoginSub: 'সাতটি বিভাগই একটি অভিন্ন SQLite রোগীর রেকর্ডের সাথে যুক্ত।',
    signInAs: 'প্রবেশ করুন',
    speakNow: 'কথা বলে আপডেট দিন',
    voicePromptGreeting: 'আজ আপনি কেমন অনুভব করছেন, বা কী আপডেট দিতে চান?',
    voiceSavedSuccess: 'আপনার পর্যবেক্ষণগুলো সফলভাবে সংরক্ষণ করা হয়েছে।',
    voiceNoisePrompt: 'পিছনে কিছু শব্দ হচ্ছে। অনুগ্রহ করে শেষ অংশটি আবার বলবেন?',
    whoIsSpeaking: 'কে কথা বলছেন?',
    yesSave: 'হ্যাঁ, সংরক্ষণ করুন',
    changeIt: 'পরিবর্তন করুন',
    repeatAloud: 'আবার শুনুন',
    cancel: 'বাতিল করুন',
    startListening: 'মাইক্রোফোন চালু করুন',
    pauseListening: 'বিরতি',
    resumeListening: 'পুনরায় শুরু',
    stopListening: 'থামুন ও দেখুন',
    analyzeTranscript: 'বিশ্লেষণ করুন',
    manualFallbackLabel: 'এখানে লিখুন বা সম্পাদনা করুন (মাইক না থাকলেও কাজ করে)',
    nav: {
      journal: 'রোগীর ডায়েরি',
      medications: 'ওষুধ ট্র্যাকার',
      doctor: 'ডাক্তার ড্যাশবোর্ড',
      nursing: 'নার্সিং লগ',
      physio: 'ফিজিওথেরাপি ও সুস্থতা',
      caregiver: 'পরিচর্যাকারী পোর্টাল',
      insights: 'অগ্রগতি ও বিশ্লেষণ',
      about: 'CareEcho সম্পর্কে',
    },
    welcomeBack: 'স্বাগতম',
    notifications: 'বিজ্ঞপ্তি',
    switchDemoRole: 'ডেমো ভূমিকা বদলান',
    logout: 'লগ আউট',
    fontSize: 'লেখার আকার',
    patientIdLabel: 'রোগী আইডি',
    recentObservations: 'সাম্প্রতিক পর্যবেক্ষণ',
    todaysMedications: 'আজকের ওষুধের সময়সূচি',
    recentRecovery: 'সাম্প্রতিক সুস্থতার অগ্রগতি',
  },
};
