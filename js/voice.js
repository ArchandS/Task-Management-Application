/**
 * Web Speech API wrapper and natural-language task parser.
 */

const SpeechRecognitionCtor =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition || null
    : null;

export function isVoiceSupported() {
  return Boolean(SpeechRecognitionCtor);
}

function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getNextWeekdayDate(dayIndex, forceNextWeek = false) {
  const now = new Date();
  const currentDay = now.getDay();
  let diff = (dayIndex - currentDay + 7) % 7;
  if (diff === 0 || forceNextWeek) {
    diff += 7;
  }
  const target = new Date(now);
  target.setDate(now.getDate() + diff);
  return toIsoDate(target);
}

/**
 * Parse spoken text into structured task fields.
 * Example: "Buy groceries tomorrow urgent personal" ->
 * { title: "Buy groceries", due_date: "2026-12-24", priority: "urgent", visibility: "private", status: "todo" }
 *
 * @param {string} rawTranscript
 */
export function parseVoiceTask(rawTranscript) {
  let text = String(rawTranscript || '').trim();
  const result = {
    title: '',
    priority: 'medium',
    due_date: null,
    visibility: 'private',
    status: 'todo',
    detected: [],
  };

  if (!text) return result;

  // Detect priority
  if (/\b(urgent|asap|critical|immediately)\b/i.test(text)) {
    result.priority = 'urgent';
    result.detected.push('Priority: Urgent');
    text = text.replace(/\b(urgent|asap|critical|immediately)(\s+priority)?\b/gi, '');
  } else if (/\b(high\s+priority|important|high)\b/i.test(text)) {
    result.priority = 'high';
    result.detected.push('Priority: High');
    text = text.replace(/\b(high\s+priority|priority\s+high|important)\b/gi, '');
  } else if (/\b(low\s+priority|whenever|someday)\b/i.test(text)) {
    result.priority = 'low';
    result.detected.push('Priority: Low');
    text = text.replace(/\b(low\s+priority|priority\s+low)\b/gi, '');
  }

  // Detect scope
  if (/\b(team\s+task|for\s+team|for\s+the\s+team|team\s+shared|shared)\b/i.test(text)) {
    result.visibility = 'team';
    result.detected.push('Scope: Team');
    text = text.replace(/\b(team\s+task|for\s+the\s+team|for\s+team|team\s+shared|shared)\b/gi, '');
  } else if (/\b(personal\s+task|private\s+task|personal|private)\b/i.test(text)) {
    result.visibility = 'private';
    result.detected.push('Scope: Personal');
    text = text.replace(/\b(personal\s+task|private\s+task)\b/gi, '');
  }

  // Detect status
  if (/\b(in\s+progress|working\s+on)\b/i.test(text)) {
    result.status = 'in_progress';
    result.detected.push('Status: In Progress');
    text = text.replace(/\b(mark\s+as\s+)?in\s+progress\b/gi, '');
  } else if (/\b(mark\s+done|already\s+done|completed)\b/i.test(text)) {
    result.status = 'done';
    result.detected.push('Status: Done');
    text = text.replace(/\b(mark\s+done|already\s+done|completed)\b/gi, '');
  }

  // Detect relative due date
  const now = new Date();
  if (/\b(today|tonight)\b/i.test(text)) {
    result.due_date = toIsoDate(now);
    result.detected.push('Due: Today');
    text = text.replace(/\b(by\s+|for\s+|on\s+)?(today|tonight)\b/gi, '');
  } else if (/\btomorrow\b/i.test(text)) {
    const tmr = new Date(now);
    tmr.setDate(now.getDate() + 1);
    result.due_date = toIsoDate(tmr);
    result.detected.push('Due: Tomorrow');
    text = text.replace(/\b(by\s+|for\s+|on\s+)?tomorrow\b/gi, '');
  } else if (/\bnext\s+week\b/i.test(text)) {
    const nw = new Date(now);
    nw.setDate(now.getDate() + 7);
    result.due_date = toIsoDate(nw);
    result.detected.push('Due: Next week');
    text = text.replace(/\b(by\s+|for\s+|on\s+)?next\s+week\b/gi, '');
  } else {
    const weekdays = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const dayMatch = text.match(
      /\b(?:(by|on|for)\s+)?(?:(next)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
    );
    if (dayMatch) {
      const dayName = dayMatch[3].toLowerCase();
      const dayIdx = weekdays.indexOf(dayName);
      const isNext = Boolean(dayMatch[2]);
      result.due_date = getNextWeekdayDate(dayIdx, isNext);
      const prettyDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);
      result.detected.push(`Due: ${isNext ? 'Next ' : ''}${prettyDay}`);
      text = text.replace(dayMatch[0], '');
    }
  }

  // Strip common leading filler phrases
  text = text
    .replace(/^(add|create|new|remind\s+me\s+to|i\s+need\s+to|please\s+add)\s+(a\s+)?(task\s+)?(to\s+)?/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .trim();

  if (!text) {
    text = rawTranscript.trim();
  }

  result.title = text.charAt(0).toUpperCase() + text.slice(1);
  return result;
}

/**
 * Create a single-session speech recognition controller.
 */
export function createVoiceController({ onStart, onTranscript, onEnd, onError } = {}) {
  let recognition = null;
  let isListening = false;

  function stop() {
    if (recognition && isListening) {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }

  function start({ continuous = false, lang = navigator.language || 'en-US' } = {}) {
    if (!SpeechRecognitionCtor) {
      onError?.('Voice recognition is not supported in this browser. You can still type your task.');
      return false;
    }

    stop();

    const rec = new SpeechRecognitionCtor();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = continuous;
    rec.maxAlternatives = 1;

    let finalTranscript = '';

    rec.onstart = () => {
      isListening = true;
      onStart?.();
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscript += `${chunk} `;
        } else {
          interim += chunk;
        }
      }
      const combined = `${finalTranscript}${interim}`.trim();
      onTranscript?.(combined, Boolean(finalTranscript.trim() && !interim));
    };

    rec.onerror = (event) => {
      isListening = false;
      const code = event.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        onError?.('Microphone permission denied. Please allow microphone access in your browser.');
      } else if (code === 'no-speech') {
        onError?.('No speech detected. Tap the mic and try speaking again.');
      } else if (code === 'aborted') {
        // User cancelled
      } else {
        onError?.(`Voice error (${code || 'unknown'}). You can type your task instead.`);
      }
    };

    rec.onend = () => {
      isListening = false;
      recognition = null;
      onEnd?.(finalTranscript.trim());
    };

    recognition = rec;
    try {
      rec.start();
      return true;
    } catch {
      isListening = false;
      recognition = null;
      onError?.('Could not start microphone. Please try again.');
      return false;
    }
  }

  return {
    start,
    stop,
    isListening: () => isListening,
  };
}
