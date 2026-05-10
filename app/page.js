// app/page.js
// ---------------------------------------------------------------------------
// The whole UI in one file. There are three "views":
//
//   1. hero    — full-screen video with a rotating headline question and
//                an "ask BMW AI" pill at the bottom.
//   2. answer  — wordmark moves to top-left; a small question, a curated
//                testimonial, and the model's detailed answer stack
//                vertically. A bottom panel shows tabs and starter pills.
//   3. focus   — the user has tapped "ask your own question": everything
//                else fades out, a single big input takes the centre,
//                with voice (mic) and send buttons.
//
// Conversation memory: even though only one Q+A is shown at a time, we keep
// the full history in React state and send it to /api/chat on every request,
// so the bot remembers earlier messages within a session.
//
// "use client" tells Next.js to run this as a regular browser-side React
// component (we need React state and the Web Speech API, neither of which
// works on the server).
// ---------------------------------------------------------------------------

"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { getTestimonialFor } from "@/lib/testimonials";

// ---------------------------------------------------------------------------
// Editable content — change these to update what the kiosk shows.
// ---------------------------------------------------------------------------

// Headlines that rotate every 4 seconds on the hero state.
const HERO_HEADLINES = [
  "What kind of projects do I get to work on at the Academy?",
  "Is the Academy only for car designers?",
  "Can my child apply straight out of high school?",
  "How does the partnership with BMW Group actually work?",
];

// Starter questions per tab on the answer view. Clicking a pill fires
// the question at the bot.
const TAB_QUESTIONS = {
  INTERNSHIPS: [
    "Can I join the Academy as an Industrial Design student?",
    "What does the internship program involve?",
    "How are Academy interns selected?",
  ],
  RESEARCH: [
    "What kind of research happens at the Academy?",
    "Can students work on research alongside coursework?",
    "Who do Academy researchers collaborate with?",
  ],
  "SPECIAL PROJECTS": [
    "What is the Academy Capstone Unit?",
    "What kind of projects do final-year students work on?",
    "How does BMW Group involvement work day-to-day?",
  ],
};
const TAB_ORDER = ["INTERNSHIPS", "RESEARCH", "SPECIAL PROJECTS"];

// Conversation memory cap (messages — one user message + one bot reply = 2).
// Trimming the oldest messages stops the prompt growing without bound.
const MAX_HISTORY_MESSAGES = 60; // ~30 turns

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function Home() {
  // Which view is on screen.
  const [view, setView] = useState("hero"); // "hero" | "answer" | "focus"

  // Currently-displayed Q+A.
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [currentAnswer, setCurrentAnswer] = useState("");

  // Full conversation memory sent to the API. Each entry is
  // { role: "user" | "assistant", content: "..." }.
  const [history, setHistory] = useState([]);

  // The text in the focus-mode input field.
  const [inputValue, setInputValue] = useState("");

  // Loading flag while we wait for a reply from /api/chat.
  const [isLoading, setIsLoading] = useState(false);

  // Voice input state.
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);

  // Hero rotating headline index.
  const [heroIndex, setHeroIndex] = useState(0);

  // Active tab on the answer view.
  const [activeTab, setActiveTab] = useState(TAB_ORDER[0]);

  // Refs to native objects we need to control imperatively.
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);

  // -------------------------------------------------------------------------
  // Effects
  // -------------------------------------------------------------------------

  // Detect Web Speech API support on mount. We only run this in the browser
  // (the server has no `window`), so guarding with `typeof window` is safe.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    setVoiceSupported(!!SR);
  }, []);

  // Rotate hero headlines every 4 seconds while the hero view is visible.
  useEffect(() => {
    if (view !== "hero") return;
    const id = setInterval(() => {
      setHeroIndex((i) => (i + 1) % HERO_HEADLINES.length);
    }, 4000);
    return () => clearInterval(id);
  }, [view]);

  // Auto-focus the input when entering focus mode.
  useEffect(() => {
    if (view === "focus" && inputRef.current) {
      inputRef.current.focus();
    }
  }, [view]);

  // Allow Escape to leave focus mode.
  useEffect(() => {
    if (view !== "focus") return;
    function onKey(e) {
      if (e.key === "Escape") leaveFocus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  // Send a question to /api/chat and switch to the answer view.
  const ask = useCallback(
    async (question) => {
      const q = question.trim();
      if (!q || isLoading) return;

      setView("answer");
      setIsLoading(true);
      setCurrentQuestion(q);
      setCurrentAnswer("");
      setInputValue("");

      const newHistory = [...history, { role: "user", content: q }];

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: newHistory }),
        });
        const data = await res.json();
        const reply =
          data.reply ??
          data.error ??
          "Sorry — something went wrong. Please try again.";

        setCurrentAnswer(reply);
        setHistory(
          [...newHistory, { role: "assistant", content: reply }].slice(
            -MAX_HISTORY_MESSAGES
          )
        );
      } catch (err) {
        console.error(err);
        setCurrentAnswer(
          "Sorry — I couldn't reach the model. Check the connection and try again."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [history, isLoading]
  );

  // Voice: start listening. Uses the browser's built-in Web Speech API.
  function startListening() {
    if (typeof window === "undefined") return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;

    const recog = new SR();
    recog.lang = "en-US";
    recog.interimResults = true; // show partial words as they come
    recog.continuous = false;

    recog.onresult = (e) => {
      // Concatenate all results so far into a running transcript.
      let transcript = "";
      for (const result of e.results) {
        transcript += result[0].transcript;
      }
      setInputValue(transcript);
    };
    recog.onerror = () => setIsListening(false);
    recog.onend = () => setIsListening(false);

    recognitionRef.current = recog;
    recog.start();
    setIsListening(true);
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setIsListening(false);
  }

  // Enter focus mode (clicking "Ask your own question").
  function enterFocus() {
    setView("focus");
    setInputValue("");
  }

  // Leave focus mode without asking. Goes back to whatever was on screen
  // before — answer view if there's an answer to show, otherwise hero.
  function leaveFocus() {
    stopListening();
    setView(currentAnswer ? "answer" : "hero");
  }

  // Reset the whole conversation back to the hero state.
  function startOver() {
    stopListening();
    setHistory([]);
    setCurrentQuestion("");
    setCurrentAnswer("");
    setView("hero");
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const testimonial = getTestimonialFor(currentQuestion);

  return (
    <main className="relative min-h-screen text-white overflow-hidden">
      {/* Background video. Auto-plays muted on a loop. The dark overlay sits
          on top so text remains readable. */}
      <video
        src="/bmw-bg.mp4"
        autoPlay
        loop
        muted
        playsInline
        className="fixed inset-0 -z-20 h-full w-full object-cover"
      />
      <div className="fixed inset-0 -z-10 bg-black/60" />

      {/* Wordmark — moves between top-centre (hero) and top-left (answer). */}
      <header
        className={`fixed z-20 transition-all duration-700 ${
          view === "hero"
            ? "top-12 left-1/2 -translate-x-1/2 text-center"
            : "top-8 left-8"
        } ${view === "focus" ? "opacity-0 pointer-events-none" : "opacity-100"}`}
      >
        <button
          onClick={startOver}
          className="text-[13px] font-bold uppercase leading-tight cursor-pointer"
          aria-label="Start over"
        >
          BMW GROUP + QUT
          <br />
          DESIGN ACADEMY
        </button>
      </header>

      {/* HERO VIEW ----------------------------------------------------- */}
      {view === "hero" && (
        <section className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6">
          {/* Rotating headline question. We use `key` on the inner span so
              React swaps it on each change, letting CSS animate a fade. */}
          <h2
            className="max-w-5xl text-center italic font-light leading-[1.05]"
            style={{ fontSize: "clamp(2.5rem, 6.5vw, 5.5rem)" }}
          >
            <span key={heroIndex} className="inline-block fade-in">
              {HERO_HEADLINES[heroIndex]}
            </span>
          </h2>

          {/* "ask BMW AI" button — opens focus mode. */}
          <button
            onClick={enterFocus}
            className="absolute bottom-16 inline-flex items-center gap-2 rounded-full bg-black/60 backdrop-blur-md px-6 py-3 text-sm hover:bg-black/80 transition-colors"
          >
            <span>ask BMW AI</span>
            <ArrowOut />
          </button>

          {/* Inline keyframes for the hero headline fade-in. */}
          <style jsx>{`
            .fade-in {
              animation: fadeIn 0.8s ease-out;
            }
            @keyframes fadeIn {
              from { opacity: 0; transform: translateY(8px); }
              to   { opacity: 1; transform: translateY(0); }
            }
          `}</style>
        </section>
      )}

      {/* ANSWER VIEW --------------------------------------------------- */}
      {view === "answer" && (
        <section className="relative z-10 flex min-h-screen flex-col items-center px-6 pt-32 pb-72">
          {/* Small italic version of the user's question. */}
          <p className="italic text-[15px] text-white/75 max-w-3xl text-center">
            {currentQuestion}
          </p>

          {/* Testimonial quote. */}
          {testimonial && (
            <>
              <blockquote
                className="mt-10 max-w-5xl text-center italic font-light leading-[1.1]"
                style={{ fontSize: "clamp(1.75rem, 3.4vw, 3rem)" }}
              >
                <span aria-hidden>“</span>
                {testimonial.quote}
                <span aria-hidden>”</span>
              </blockquote>
              <p className="mt-6 italic text-[14px] text-white/65">
                {testimonial.attribution}
              </p>
            </>
          )}

          {/* Detailed answer body. */}
          <div className="mt-16 max-w-3xl text-center text-[16px] leading-relaxed text-white/85 whitespace-pre-line">
            {isLoading ? (
              <span className="pulse-soft">Thinking…</span>
            ) : (
              currentAnswer
            )}
          </div>

          {/* Bottom panel: tabs + starter pills + ask-your-own button. */}
          <BottomPanel
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onAsk={ask}
            onAskOwn={enterFocus}
            disabled={isLoading}
          />
        </section>
      )}

      {/* FOCUS VIEW (input takes the centre) ---------------------------- */}
      {view === "focus" && (
        <section className="relative z-30 flex min-h-screen flex-col items-center justify-center px-6">
          <p className="mb-6 text-xs uppercase tracking-widest text-white/50">
            Ask anything about the Academy
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(inputValue);
            }}
            className="w-full max-w-3xl"
          >
            <div className="flex items-end gap-3 border-b border-white/30 pb-3">
              <textarea
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  // Enter to send; Shift+Enter for newline.
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    ask(inputValue);
                  }
                }}
                rows={1}
                placeholder="Type your question…"
                className="flex-1 resize-none bg-transparent text-2xl md:text-3xl italic font-light placeholder-white/30 focus:outline-none"
              />

              {/* Mic button — only shows if the browser supports it. */}
              {voiceSupported && (
                <button
                  type="button"
                  onClick={isListening ? stopListening : startListening}
                  className={`rounded-full p-3 border border-white/30 hover:bg-white/10 transition ${
                    isListening ? "bg-white/15 pulse-soft" : ""
                  }`}
                  aria-label={
                    isListening ? "Stop listening" : "Speak your question"
                  }
                >
                  <MicIcon />
                </button>
              )}

              {/* Send button. */}
              <button
                type="submit"
                disabled={!inputValue.trim()}
                className="rounded-full p-3 border border-white/30 hover:bg-white/10 transition disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Send"
              >
                <ArrowOut />
              </button>
            </div>

            <p className="mt-4 text-xs text-white/40">
              Press Enter to send · Shift+Enter for a new line · Esc to cancel
            </p>
          </form>

          <button
            onClick={leaveFocus}
            className="mt-12 text-xs uppercase tracking-widest text-white/50 hover:text-white/80"
          >
            Cancel
          </button>
        </section>
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Sub-components — kept in this file so the whole UI lives in one place.
// ---------------------------------------------------------------------------

function BottomPanel({ activeTab, setActiveTab, onAsk, onAskOwn, disabled }) {
  const questions = TAB_QUESTIONS[activeTab] ?? [];
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 px-8 pb-8">
      {/* Tabs */}
      <div className="mb-5 flex gap-10 text-xs font-bold uppercase tracking-widest">
        {TAB_ORDER.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`pb-1 border-b transition-colors ${
              tab === activeTab
                ? "border-white text-white"
                : "border-transparent text-white/55 hover:text-white/80"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Starter pills */}
      <div className="mb-4 flex flex-wrap gap-3">
        {questions.map((q) => (
          <button
            key={q}
            onClick={() => onAsk(q)}
            disabled={disabled}
            className="rounded-full border border-white/35 bg-white/5 px-5 py-2.5 text-[13px] hover:bg-white/15 transition disabled:opacity-40"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Ask your own */}
      <button
        onClick={onAskOwn}
        disabled={disabled}
        className="block w-full rounded-full border border-white/40 py-4 text-center text-[13px] font-bold uppercase tracking-widest hover:bg-white/10 transition disabled:opacity-40"
      >
        Ask Your Own Question
      </button>
    </div>
  );
}

// Inline SVG icons. Using inline SVG (instead of <img src="/arrow.svg">) lets
// us recolour them with currentColor and avoid an extra HTTP request.
function ArrowOut() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  );
}
