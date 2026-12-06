import { useCallback, useEffect, useRef, useState } from "react";

// Browser-native speech: SpeechRecognition (Chrome/Edge/Safari) for questions, speechSynthesis for answers. No keys, no cost.
const Recognition = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

export const speechClean = (text) => String(text || "").replace(/\[E\d+\]/g, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

export function useVoice({ onInterim, onFinal }) {
  const recognizer = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { onInterim, onFinal };
  const [listening, setListening] = useState(false);

  const stopSpeaking = useCallback(() => { if (canSpeak) window.speechSynthesis.cancel(); }, []);
  const stop = useCallback(() => recognizer.current?.stop(), []);
  const start = useCallback(() => {
    if (!Recognition) return;
    stopSpeaking();
    const rec = new Recognition();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += piece; else interim += piece;
      }
      callbacks.current.onInterim?.((finalText + interim).trim());
    };
    rec.onend = () => { setListening(false); if (finalText.trim()) callbacks.current.onFinal?.(finalText.trim()); };
    rec.onerror = () => setListening(false);
    recognizer.current = rec;
    rec.start();
    setListening(true);
  }, [stopSpeaking]);

  // Chrome silently cuts long utterances, so speak sentence-sized chunks.
  const speak = useCallback((text) => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const sentences = speechClean(text).match(/[^.!?\n]+[.!?]*/g) || [];
    sentences.map((s) => s.trim()).filter(Boolean).forEach((sentence) => window.speechSynthesis.speak(new SpeechSynthesisUtterance(sentence)));
  }, []);

  useEffect(() => () => { recognizer.current?.abort?.(); if (canSpeak) window.speechSynthesis.cancel(); }, []);
  return { supported: Boolean(Recognition), canSpeak, listening, start, stop, speak, stopSpeaking };
}
