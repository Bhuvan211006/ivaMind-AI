import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendFinalTranscript,
  clampSpeechRate,
  formatTtsError,
  formatVoiceError,
  normalizeSpeechText,
  pickPreferredVoice,
} from './speechUtils.ts';

test('appendFinalTranscript appends spoken phrases with clean spacing', () => {
  assert.equal(appendFinalTranscript('', 'Recursion calls itself.'), 'Recursion calls itself.');
  assert.equal(
    appendFinalTranscript('Recursion calls itself.', 'It needs a base case.'),
    'Recursion calls itself. It needs a base case.',
  );
  assert.equal(
    appendFinalTranscript('Trailing space ', 'added clause.'),
    'Trailing space added clause.',
  );
});

test('formatVoiceError returns actionable messages for known speech error codes', () => {
  assert.match(formatVoiceError('not-allowed'), /Microphone permission/i);
  assert.match(formatVoiceError('audio-capture'), /No microphone device/i);
});

test('normalizeSpeechText makes Python dunders and args clear for Web Speech synthesis', () => {
  const normalized = normalizeSpeechText(
    'Distinguish between `__new__` and `__init__` when using *args and **kwargs.',
  );
  assert.equal(
    normalized,
    'Distinguish between dunder new and dunder init when using star args and double star kwargs.',
  );
});

test('clampSpeechRate bounds rate safely between 0.75 and 1.5', () => {
  assert.equal(clampSpeechRate(0.2), 0.75);
  assert.equal(clampSpeechRate(3.0), 1.5);
  assert.equal(clampSpeechRate(1.15), 1.15);
  assert.equal(clampSpeechRate(Number.NaN), 1.0);
});

test('pickPreferredVoice honors preferred URI or selects local English voice', () => {
  const voices = [
    { voiceURI: 'fr-FR-1', name: 'Amelie', lang: 'fr-FR', localService: true },
    { voiceURI: 'en-GB-1', name: 'Daniel', lang: 'en-GB', localService: true },
    { voiceURI: 'en-US-1', name: 'Samantha', lang: 'en-US', localService: true },
  ];

  assert.equal(pickPreferredVoice(voices)?.voiceURI, 'en-US-1');
  assert.equal(pickPreferredVoice(voices, 'en-GB-1')?.voiceURI, 'en-GB-1');
  assert.equal(pickPreferredVoice([]), null);
});

test('formatTtsError suppresses expected cancellation codes and explains real failures', () => {
  assert.equal(formatTtsError('canceled'), null);
  assert.equal(formatTtsError('interrupted'), null);
  assert.match(formatTtsError('not-allowed') ?? '', /autoplay/i);
  assert.match(formatTtsError('synthesis-unavailable') ?? '', /No system speech voice/i);
  assert.match(formatTtsError('synthesis-failed') ?? '', /No system speech voice/i);
  assert.match(formatTtsError('audio-hardware') ?? '', /unavailable/i);
});
