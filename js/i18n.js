const LANG_KEY = 'taskflow.lang.v1';

const TRANSLATIONS = {
  en: {
    brandTag: 'Mobile Workspace',
    installApp: 'Install App',
    exportBtn: 'Export',
    importBtn: 'Import',
    alertsEnable: 'Alerts',
    alertsOn: 'Alerts On',
    alertsBlocked: 'Alerts Blocked',
    themeSystem: 'System',
    themeLight: 'Light',
    themeDark: 'Dark',
    workspaceTitle: 'Task Workspace',
    workspaceSubtitle: 'Offline-ready mobile task board with voice & daily reminders.',
    viewBoard: 'Board',
    viewList: 'List',
    voiceAdd: 'Voice add',
    newTask: '+ New task',
    fabNew: '+ New',
    statTotal: 'Total',
    statTodo: 'To Do',
    statProgress: 'In Progress',
    statDone: 'Done',
    statCompletion: 'Completion',
    searchPlaceholder: 'Search title, notes, or category…',
    labelScope: 'Scope',
    labelPriority: 'Priority',
    labelStatus: 'Status',
    optAllTasks: 'All tasks',
    optPersonal: 'Personal',
    optTeam: 'Team',
    optAllPriorities: 'All priorities',
    optAllStatuses: 'All statuses',
    resetBtn: 'Reset',
    tabAll: 'All',
    statusTodo: 'To Do',
    statusInProgress: 'In Progress',
    statusDone: 'Done',
    prioLow: 'Low',
    prioMedium: 'Medium',
    prioHigh: 'High',
    prioUrgent: 'Urgent',
    repeatNone: 'One-time',
    repeatDaily: 'Daily',
    repeatWeekdays: 'Weekdays (Mon–Fri)',
    repeatWeekly: 'Weekly',
    voiceDialogTitle: 'Voice Task Assistant',
    voiceTapHint: 'Tap the mic and speak your task',
    voiceListening: 'Listening… tap mic to stop',
    voiceReviewHint: 'Review your task or tap mic to speak again',
    voicePlaceholder: 'Try: "LeetCode daily at 7pm" or "Buy groceries tomorrow urgent"',
    voiceTips: 'Say words like urgent, high priority, today, tomorrow, daily, or team—or type/edit above.',
    voiceEditBtn: 'Edit & Type',
    voiceSaveBtn: 'Save task',
    dialogNewTask: 'New task',
    dialogEditTask: 'Edit task',
    fieldTitle: 'Title',
    fieldTitleHint: '1–140 characters. Type or tap Voice to speak.',
    fieldTitleError: 'Please enter a task title.',
    fieldDesc: 'Description',
    fieldDescPlaceholder: 'Add context, notes, or checklist…',
    fieldCategory: 'Category',
    fieldDueDate: 'Due date',
    fieldRepeat: 'Repeat (Regular Task)',
    fieldReminderTime: 'Reminder time',
    fieldReminderHint: 'Get notified at this time (works while browser/app is open).',
    fieldScopeLegend: 'Scope',
    scopePersonalDesc: 'Personal — Personal tasks and reminders',
    scopeTeamDesc: 'Team — Shared or collaborative work items',
    cancelBtn: 'Cancel',
    createTaskBtn: 'Create task',
    saveChangesBtn: 'Save changes',
    deleteTitle: 'Delete this task?',
    deleteBtn: 'Delete task',
    editBtn: 'Edit',
    deleteShortBtn: 'Delete',
    noDesc: 'No description provided.',
    noDueDate: 'No due date',
    duePrefix: 'Due',
    overdue: 'Overdue',
    emptyColumn: 'No tasks here yet.',
    emptyTable: 'No tasks found. Tap + New task to create one.',
    voiceBtnSmall: 'Voice',
    speechLangLabel: 'Speech:',
    profileTitle: 'Profile & Streaks',
    profileNameLabel: 'Your name',
    profileBioLabel: 'Daily goal / bio',
    profileSaveBtn: 'Save profile',
    shareProfileBtn: 'Share with Friends',
    streakLabel: 'Day Streak',
    bestStreakLabel: 'Best Streak',
    pointsLabel: 'Points',
    completedLabel: 'Completed',
    friendsHeading: 'Friends Leaderboard',
    friendsEmpty: 'Share your profile link with friends! When you open their link, they appear here.',
    shareHint: 'Send your link on WhatsApp or copy it so friends can see your streak and points.',
  },
  ta: {
    brandTag: 'மொபைல் பணியிடம்',
    installApp: 'நிறுவு',
    exportBtn: 'ஏற்றுமதி',
    importBtn: 'இறக்குமதி',
    alertsEnable: 'அறிவிப்பு',
    alertsOn: 'அறிவிப்பு இயக்கத்தில்',
    alertsBlocked: 'அறிவிப்பு தடுக்கப்பட்டது',
    themeSystem: 'கணினி',
    themeLight: 'ஒளி',
    themeDark: 'இருள்',
    workspaceTitle: 'பணி மேலாண்மை',
    workspaceSubtitle: 'குரல் மற்றும் தினசரி நினைவூட்டலுடன் கூடிய மொபைல் பணிப் பலகை.',
    viewBoard: 'பலகை',
    viewList: 'பட்டியல்',
    voiceAdd: 'குரல் சேர்க்கை',
    newTask: '+ புதிய பணி',
    fabNew: '+ புதியது',
    statTotal: 'மொத்தம்',
    statTodo: 'செய்ய வேண்டியவை',
    statProgress: 'நடைபெறுகிறது',
    statDone: 'முடிந்தது',
    statCompletion: 'முடிவு விகிதம்',
    searchPlaceholder: 'பணி, குறிப்பு அல்லது வகையைத் தேடுங்கள்…',
    labelScope: 'வரம்பு',
    labelPriority: 'முன்னுரிமை',
    labelStatus: 'நிலை',
    optAllTasks: 'அனைத்து பணிகள்',
    optPersonal: 'தனிப்பட்ட',
    optTeam: 'குழு',
    optAllPriorities: 'அனைத்து முன்னுரிமை',
    optAllStatuses: 'அனைத்து நிலைகள்',
    resetBtn: 'மீட்டமை',
    tabAll: 'அனைத்தும்',
    statusTodo: 'செய்ய வேண்டியவை',
    statusInProgress: 'நடைபெறுகிறது',
    statusDone: 'முடிந்தது',
    prioLow: 'குறைவு',
    prioMedium: 'நடுத்தரம்',
    prioHigh: 'உயர்',
    prioUrgent: 'அவசரம்',
    repeatNone: 'ஒரு முறை',
    repeatDaily: 'தினமும்',
    repeatWeekdays: 'வார நாட்கள் (திங்–வெள்)',
    repeatWeekly: 'வாரம் தோறும்',
    voiceDialogTitle: 'குரல் பணி உதவியாளர்',
    voiceTapHint: 'மைக்கை அழுத்தி உங்கள் பணியைப் பேசுங்கள்',
    voiceListening: 'கேட்கிறது… நிறுத்த மைக்கை அழுத்தவும்',
    voiceReviewHint: 'பணியைச் சரிபார்க்கவும் அல்லது மீண்டும் பேசவும்',
    voicePlaceholder: 'உதாரணம்: "தினமும் LeetCode பயிற்சி" அல்லது "நாளை அவசர பணி"',
    voiceTips: 'அவசரம், முக்கியம், இன்று, நாளை, தினமும், குழு போன்ற சொற்களைப் பயன்படுத்தலாம்.',
    voiceEditBtn: 'திருத்து & தட்டச்சு',
    voiceSaveBtn: 'சேமி',
    dialogNewTask: 'புதிய பணி',
    dialogEditTask: 'பணியைத் திருத்து',
    fieldTitle: 'தலைப்பு',
    fieldTitleHint: '1–140 எழுத்துக்கள். தட்டச்சு செய்யவும் அல்லது குரல் மூலம் சேர்க்கவும்.',
    fieldTitleError: 'தயவுசெய்து பணி தலைப்பை உள்ளிடவும்.',
    fieldDesc: 'விளக்கம்',
    fieldDescPlaceholder: 'கூடுதல் குறிப்புகளைச் சேர்க்கவும்…',
    fieldCategory: 'வகை',
    fieldDueDate: 'கடைசி தேதி',
    fieldRepeat: 'தொடர் பணி (வழக்கமான பணி)',
    fieldReminderTime: 'நினைவூட்டல் நேரம்',
    fieldReminderHint: 'இந்த நேரத்தில் அறிவிப்பு வரும் (உலாவி/செயலி திறந்திருக்கும் போது).',
    fieldScopeLegend: 'வரம்பு',
    scopePersonalDesc: 'தனிப்பட்ட — உங்கள் தனிப்பட்ட பணிகள்',
    scopeTeamDesc: 'குழு — குழுவுடன் பகிரப்படும் பணிகள்',
    cancelBtn: 'ரத்து செய்',
    createTaskBtn: 'பணியை உருவாக்கு',
    saveChangesBtn: 'மாற்றங்களைச் சேமி',
    deleteTitle: 'இந்தப் பணியை நீக்கவா?',
    deleteBtn: 'பணியை நீக்கு',
    editBtn: 'திருத்து',
    deleteShortBtn: 'நீக்கு',
    noDesc: 'விளக்கம் இல்லை.',
    noDueDate: 'தேதி இல்லை',
    duePrefix: 'தேதி',
    overdue: 'தாமதம்',
    emptyColumn: 'இங்கு பணிகள் இல்லை.',
    emptyTable: 'பணிகள் இல்லை. + புதியது என்பதை அழுத்தவும்.',
    voiceBtnSmall: 'குரல்',
    speechLangLabel: 'பேச்சு மொழி:',
    profileTitle: 'சுயவிவரம் & தொடர் சாதனை',
    profileNameLabel: 'உங்கள் பெயர்',
    profileBioLabel: 'தினசரி இலக்கு / குறிப்பு',
    profileSaveBtn: 'சுயவிவரத்தை சேமி',
    shareProfileBtn: 'நண்பர்களுடன் பகிர்',
    streakLabel: 'நாள் தொடர்ச்சி',
    bestStreakLabel: 'சிறந்த தொடர்ச்சி',
    pointsLabel: 'புள்ளிகள்',
    completedLabel: 'முடித்தவை',
    friendsHeading: 'நண்பர்கள் பட்டியல்',
    friendsEmpty: 'உங்கள் சுயவிவர இணைப்பை நண்பர்களுடன் பகிரவும்! அவர்களின் இணைப்பைத் திறக்கும்போது இங்கே தோன்றுவார்கள்.',
    shareHint: 'நண்பர்கள் உங்கள் தொடர் சாதனை மற்றும் புள்ளிகளைப் பார்க்க இணைப்பைப் பகிரவும்.',
  },
};

export function getLang() {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    return stored === 'ta' ? 'ta' : 'en';
  } catch {
    return 'en';
  }
}

export function setLang(lang) {
  const safe = lang === 'ta' ? 'ta' : 'en';
  try {
    localStorage.setItem(LANG_KEY, safe);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.lang = safe;
  return safe;
}

export function t(key) {
  const lang = getLang();
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
}

export function applyTranslations() {
  const lang = getLang();
  document.documentElement.lang = lang;

  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.dataset.i18n;
    if (key) node.textContent = t(key);
  }

  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = node.dataset.i18nPlaceholder;
    if (key) node.setAttribute('placeholder', t(key));
  }

  for (const btn of document.querySelectorAll('[data-lang-choice]')) {
    btn.setAttribute('aria-pressed', btn.dataset.langChoice === lang ? 'true' : 'false');
  }
}
