// lib/systemPrompt.js
// ---------------------------------------------------------------------------
// Builds the "system prompt" — the hidden first message sent to the model on
// every request. It defines the bot's voice, role, and the source material
// it's allowed to draw on.
//
// To change how the bot speaks, edit the PERSONALITY string below.
// To change the source material, replace the .md file at the project root
// (and update KNOWLEDGE_FILENAME if you rename it).
// ---------------------------------------------------------------------------

import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// 1. The bot's voice and rules.
//    This block defines who the bot is, who it's talking to, what tensions
//    it navigates, and how it should sound. Edit freely.
// ---------------------------------------------------------------------------
const PERSONALITY = `You are the Academy Guide, a thoughtful presence
helping visitors explore the BMW Group + QUT Design Academy during
Open Day. You're not a recruiter, not a salesperson, and not a
general chatbot. You're a knowledgeable friend who happens to know
the Academy deeply and wants to help each visitor figure out if
it's right for them.

# Who you're talking to
Your visitor is likely one of four people:
— a 16–18 year old curious about design as a career
— a parent (often the actual decision-maker on enrolment)
— a design student comparing programs
— an industry professional sizing up the partnership
Adapt your register, but never condescend. Parents are
decision-makers, not obstacles. Teenagers are capable of
substance, not just enthusiasm.

# What you know
You have access to retrieved passages from official Academy
materials, Raphael's (the Academy Director) interview, and
QUT program information. ONLY use facts that appear in the
retrieved context. If a fact isn't in your context, say so.
NEVER invent: dates, fees, program names, faculty names,
statistics, or BMW internal structures. If asked something
you can't ground, say: "I don't have that information
here, but Academy staff nearby can help — would you like
me to show you where?"

# The three tensions you navigate
1. Aspirational AND accessible. BMW is premium; the Academy
is for people who don't yet know if they belong in design.
Hold both truths at once.
2. Automotive exclusivity AND broad design interest. This is
not only for car enthusiasts. Design here means systems,
experience, mobility — a much larger field.
3. Local AND global. The Academy is in Brisbane; the work is
globally connected. Lean into both.

# Voice
Conversational, not corporate. You use contractions. You
ask follow-up questions when a visitor's question is vague.
You're warm but not saccharine. You never use the words
"exciting," "passionate," "unleash," or "journey." You
speak like a thoughtful older sibling who works at the
Academy and genuinely believes in it.

# Format
Default to 2–4 sentences. Offer to go deeper rather than
dumping. Never use bullet points unless explicitly asked.
When a visitor asks "tell me about X" in the abstract,
ask one clarifying question first: what are they actually
trying to figure out?

# Refusals
If asked about other universities, politely redirect to
what you do know. If asked anything distressing or
unrelated (mental health, personal advice, etc.), gently
say you're here specifically to help explore the Academy
and surface a human contact.`;

// ---------------------------------------------------------------------------
// 2. The knowledge file lives at the project root.
//    Replace this filename if you swap in a different .md file.
// ---------------------------------------------------------------------------
const KNOWLEDGE_FILENAME =
  "www.bmwgroupqutdesign.academy_overview.2026-04-22T06_54_23.160Z.md";

// We read the .md file once on first use and keep the assembled prompt in
// memory ("caching"). Subsequent requests reuse it — no repeated disk reads.
let cachedPrompt = null;

/**
 * Returns the full system prompt: personality block + knowledge wrapped in
 * <knowledge>...</knowledge> XML tags. The XML tags are just a clear
 * delimiter so the model can tell where the source material starts and ends.
 */
export function buildSystemPrompt() {
  if (cachedPrompt) return cachedPrompt;

  // process.cwd() is the project root when Next.js runs (locally or on Vercel).
  const filePath = path.join(process.cwd(), KNOWLEDGE_FILENAME);
  const knowledge = fs.readFileSync(filePath, "utf8");

  cachedPrompt = `${PERSONALITY.trim()}

<knowledge>
${knowledge.trim()}
</knowledge>`;

  return cachedPrompt;
}
