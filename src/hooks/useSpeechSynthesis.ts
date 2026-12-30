import { useCallback, useEffect, useRef, useState } from 'react';
import {
  canUseSpeechSynthesis,
  clampSpeechRate,
  formatTtsError,
  normalizeSpeechText,
  pickPreferredVoice,
} from './speechUtils';

export function useSpeechSynthesis() {
  const [isSupported, setIsSupported] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [rate, setRateState] = useState<number>(1.0);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const utteranceSeqRef = useRef<number>(0);

  const refreshVoices = useCallback(() => {
    if (!canUseSpeechSynthesis()) return;
    const available = window.speechSynthesis.getVoices();
    const englishOrAll = available.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const list = englishOrAll.length > 0 ? englishOrAll : available;
    setVoices(list);
    setSelectedVoiceURI((prev) => {
      if (prev && list.some((v) => v.voiceURI === prev)) return prev;
      return pickPreferredVoice(list)?.voiceURI ?? '';
    });
  }, []);

  useEffect(() => {
    const supported = canUseSpeechSynthesis();
    setIsSupported(supported);
    if (!supported) return;

    refreshVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', refreshVoices);
      return () => {
        synth.removeEventListener('voiceschanged', refreshVoices);
        utteranceSeqRef.current += 1;
        synth.cancel();
      };
    }
    return () => {
      utteranceSeqRef.current += 1;
      synth.cancel();
    };
  }, [refreshVoices]);

  const setRate = useCallback((nextRate: number) => {
    setRateState(clampSpeechRate(nextRate));
  }, []);

  const clearTtsError = useCallback(() => {
    setTtsError(null);
  }, []);

  const stop = useCallback(() => {
    utteranceSeqRef.current += 1;
    setIsSpeaking(false);
    setTtsError(null);
    if (canUseSpeechSynthesis()) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speak = useCallback(
    (rawText: string) => {
      if (!canUseSpeechSynthesis()) {
        setTtsError('Web Speech synthesis is unavailable in this browser.');
        return;
      }

      const spokenText = normalizeSpeechText(rawText);
      if (!spokenText) return;

      setTtsError(null);
      const synth = window.speechSynthesis;
      synth.cancel();

      const currentSeq = ++utteranceSeqRef.current;
      const utterance = new SpeechSynthesisUtterance(spokenText);
      utterance.lang = 'en-US';
      utterance.rate = clampSpeechRate(rate);
      utterance.pitch = 1.0;

      const voice = pickPreferredVoice(voices, selectedVoiceURI);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }

      utterance.onstart = () => {
        if (utteranceSeqRef.current === currentSeq) {
          setIsSpeaking(true);
        }
      };

      utterance.onend = () => {
        if (utteranceSeqRef.current === currentSeq) {
          setIsSpeaking(false);
        }
      };

      utterance.onerror = (event) => {
        if (utteranceSeqRef.current !== currentSeq) return;
        setIsSpeaking(false);
        const message = formatTtsError(String(event.error ?? ''));
        if (message) {
          setTtsError(message);
        }
      };

      try {
        synth.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setTtsError('Unable to start Examiner question audio in this browser.');
      }
    },
    [rate, selectedVoiceURI, voices],
  );

  return {
    isSupported,
    isSpeaking,
    voices,
    selectedVoiceURI,
    rate,
    autoSpeak,
    ttsError,
    setSelectedVoiceURI,
    setRate,
    setAutoSpeak,
    speak,
    stop,
    clearTtsError,
  };
}
