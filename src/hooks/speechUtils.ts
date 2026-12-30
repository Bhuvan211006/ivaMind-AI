export interface SpeechSynthesisVoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export function appendFinalTranscript(existingDraft: string, finalChunk: string): string {
  const cleanChunk = finalChunk.trim();
  if (!cleanChunk) return existingDraft;
  const trimmedExisting = existingDraft.trimEnd();
  if (!trimmedExisting) return cleanChunk;
  const needsSpace = !/[\s\n]$/.test(existingDraft);
  return needsSpace ? `${trimmedExisting} ${cleanChunk}` : `${existingDraft}${cleanChunk}`;
}

export function formatVoiceError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Enable microphone access in browser settings or type your answer.';
    case 'no-speech':
      return 'No speech detected. Speak clearly near your microphone or continue typing.';
    case 'audio-capture':
      return 'No microphone device was found. Connect a microphone or type your explanation.';
    case 'network':
      return 'Speech recognition service is temporarily unreachable. You can continue typing your response.';
    default:
      return 'Voice transcription stopped unexpectedly. You can resume speaking or type your explanation.';
  }
}

export function canUseSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.0;
  return Math.min(1.5, Math.max(0.75, Math.round(rate * 100) / 100));
}

export function normalizeSpeechText(text: string): string {
  return text
    .replace(/__init__/g, 'dunder init')
    .replace(/__new__/g, 'dunder new')
    .replace(/__mro__/g, 'dunder M R O')
    .replace(/__hash__/g, 'dunder hash')
    .replace(/__eq__/g, 'dunder eq')
    .replace(/\*\*kwargs/g, 'double star kwargs')
    .replace(/\*args/g, 'star args')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickPreferredVoice<T extends SpeechSynthesisVoiceLike>(
  voices: T[],
  preferredVoiceURI?: string | null,
): T | null {
  if (voices.length === 0) return null;

  if (preferredVoiceURI) {
    const exact = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (exact) return exact;
  }

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  return (
    pool.find((v) => v.lang.toLowerCase() === 'en-us' && v.localService) ??
    pool.find((v) => v.lang.toLowerCase() === 'en-us') ??
    pool.find((v) => v.default) ??
    pool[0] ??
    null
  );
}

export function formatTtsError(errorCode: string): string | null {
  if (errorCode === 'canceled' || errorCode === 'interrupted') {
    return null;
  }
  if (errorCode === 'not-allowed') {
    return 'Audio playback was blocked by browser autoplay rules. Click Read Aloud to hear the question.';
  }
  if (
    errorCode === 'synthesis-unavailable' ||
    errorCode === 'synthesis-failed' ||
    errorCode === 'language-unavailable'
  ) {
    return 'No system speech voice is installed in this browser; questions remain displayed above.';
  }
  if (errorCode === 'audio-hardware' || errorCode === 'audio-busy') {
    return 'Audio output device is unavailable or busy. The question remains visible in text.';
  }
  return 'Unable to play question audio in this browser; please read the prompt above.';
}
