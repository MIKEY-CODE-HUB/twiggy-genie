import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";

// Capture one phrase, never send it. Audio belongs to the browser's speech
// implementation, which may contact its own recognition service.
export function Voice({ reply, busy, change, field, onListen }) {
  const Recognition =
    window.isSecureContext &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);
  const synth = window.speechSynthesis;
  const active = useRef(null),
    speaking = useRef(null);
  const [lang, language] = useState("en-IN"),
    [state, set] = useState(""),
    [listening, listen] = useState(false),
    [playing, play] = useState(false);
  function mute() {
    if (speaking.current) {
      speaking.current = null;
      synth.cancel();
    }
    play(false);
  }
  function stop() {
    if (active.current) {
      const session = active.current;
      active.current = null;
      session.abort();
    }
    listen(false);
    onListen(false);
  }
  useEffect(
    () => () => {
      const session = active.current;
      active.current = null;
      session?.abort();
      if (speaking.current) {
        speaking.current = null;
        synth.cancel();
      }
    },
    [synth],
  );
  useEffect(() => {
    if (busy) {
      stop();
      mute();
      set("");
    }
  }, [busy]);
  function dictate() {
    if (active.current) {
      stop();
      set("Stopped");
      return;
    }
    mute();
    try {
      const mic = new Recognition();
      active.current = mic;
      mic.lang = lang;
      mic.continuous = false;
      mic.interimResults = false;
      mic.maxAlternatives = 1;
      let outcome = "No speech detected. Type or try again.";
      const finish = () => {
        if (active.current !== mic) return;
        active.current = null;
        listen(false);
        onListen(false);
        set(outcome);
        field.current?.focus();
      };
      mic.onstart = () => {
        if (active.current === mic) set("Listening…");
      };
      mic.onerror = (e) => {
        outcome = ["not-allowed", "service-not-allowed"].includes(e.error)
          ? "Microphone permission denied. Type instead."
          : "Speech unavailable. Type instead.";
        finish();
      };
      mic.onend = finish;
      mic.onresult = (e) => {
        if (active.current !== mic) return;
        const words = e.results[0]?.[0]?.transcript?.trim();
        if (words) {
          change((current) =>
            [current.trim(), words].filter(Boolean).join(" ").slice(0, 2000),
          );
          outcome = "Stopped · Edit and send when ready";
        }
        finish();
      };
      set("Starting microphone…");
      listen(true);
      onListen(true);
      mic.start();
    } catch {
      active.current = null;
      listen(false);
      onListen(false);
      set("Microphone unavailable. Type instead.");
    }
  }
  function speak() {
    if (playing) {
      mute();
      set("Playback stopped");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(reply);
    const voices = synth.getVoices();
    const target = /[\u0900-\u097f]/u.test(reply) ? "hi-IN" : lang;
    const voice =
      voices.find((v) => v.lang === target) ??
      voices.find((v) => v.lang.startsWith(target.slice(0, 2)));
    if (voices.length && !voice) {
      set("No voice for this language. Read the text instead.");
      return;
    }
    utterance.lang = target;
    if (voice) utterance.voice = voice;
    speaking.current = utterance;
    const done = (message) => {
      if (utterance === speaking.current) {
        speaking.current = null;
        play(false);
        set(message);
      }
    };
    utterance.onstart = () => {
      if (utterance === speaking.current) set("Speaking…");
    };
    utterance.onend = () => done("Playback finished");
    utterance.onerror = () =>
      done("Playback unavailable. Read the text instead.");
    set("Starting playback…");
    play(true);
    try {
      synth.speak(utterance);
    } catch {
      done("Playback unavailable. Read the text instead.");
    }
  }
  return (
    <div className="voice">
      {Recognition ? (
        <button
          type="button"
          onClick={dictate}
          disabled={busy || playing}
          aria-pressed={listening}
          title="One phrase. Your browser may send audio to its speech service."
        >
          {listening ? <Square /> : <Mic />}
          {listening ? "Stop mic" : "Dictate"}
        </button>
      ) : (
        <span>Dictation unavailable</span>
      )}
      <select
        aria-label="Speech language"
        disabled={playing || listening}
        value={lang}
        onChange={(e) => language(e.target.value)}
      >
        <option value="en-IN">EN · India</option>
        <option value="hi-IN">हिन्दी</option>
      </select>
      {synth && window.SpeechSynthesisUtterance ? (
        <button
          type="button"
          disabled={!reply || busy || listening}
          onClick={speak}
        >
          {playing ? <Square /> : <Volume2 />}
          {playing ? "Stop audio" : "Read reply"}
        </button>
      ) : (
        <span>Audio unavailable</span>
      )}
      {state && <span role="status">{state}</span>}
    </div>
  );
}
