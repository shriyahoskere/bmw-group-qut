// app/api/chat/route.js
// ---------------------------------------------------------------------------
// The chat API route. The browser sends chat messages here; this code adds
// the system prompt, calls OpenRouter, and sends the reply back.
//
// URL:    POST /api/chat
// Body:   { messages: [{ role: "user" | "assistant", content: "..." }, ...] }
// Reply:  { reply: "..." } on success
//         { error: "..." } on failure (with an HTTP error status)
// ---------------------------------------------------------------------------

import OpenAI from "openai";
import { buildSystemPrompt } from "@/lib/systemPrompt";

// Force this route to run on the Node.js runtime (not the Edge runtime).
// We need Node because lib/systemPrompt.js reads a file from disk, and the
// Edge runtime doesn't have file-system access.
export const runtime = "nodejs";

// The model OpenRouter should use.
//
// We default to a FREE model so the bot works out of the box on a $0
// OpenRouter balance. Free models have rate limits and lower quality than
// paid ones — when you're ready to ship the real Academy Guide experience,
// switch OPENROUTER_MODEL in .env.local to a paid model like
// "anthropic/claude-sonnet-4.5".
//
// The env var wins if both are set, so you can change models without
// touching this file: just edit .env.local and restart `npm run dev`.
const DEFAULT_MODEL = "nvidia/nemotron-3-super-120b-a12b:free";

// The maximum length of any single reply, in "tokens" (~3/4 of a word each).
// 1024 tokens is roughly 700–800 words — generous for a chat reply.
//
// Why this is set explicitly: OpenRouter reserves credit for the worst-case
// reply length up front. Without this cap it assumes the model's max
// (64,000 tokens) and may refuse the request on small-balance accounts.
const MAX_TOKENS = 1024;

/**
 * Lazily creates the OpenAI SDK client, pointed at OpenRouter.
 * "Lazy" = only built the first time it's needed, not at file load. That way
 * if the key is missing we throw a clean error inside the handler instead of
 * crashing the whole module.
 */
function getClient() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set in .env.local");
  }
  return new OpenAI({
    apiKey,
    // OpenRouter speaks the same protocol as OpenAI's API, so we can reuse
    // the OpenAI SDK by just changing the base URL.
    baseURL: "https://openrouter.ai/api/v1",
  });
}

// The handler that runs on every POST to /api/chat.
export async function POST(request) {
  try {
    // 1. Parse the JSON body. If it isn't valid JSON this throws and we
    //    land in the catch block below.
    const body = await request.json();
    const messages = body?.messages;

    // 2. Basic shape check — the UI is supposed to send an array of messages.
    if (!Array.isArray(messages)) {
      return Response.json(
        { error: "Request body must include a 'messages' array." },
        { status: 400 }
      );
    }

    // 3. Build the full message list: system prompt first, then the
    //    conversation history from the browser.
    const fullMessages = [
      { role: "system", content: buildSystemPrompt() },
      ...messages,
    ];

    // 4. Call OpenRouter. The OpenAI SDK does the HTTP request for us.
    const client = getClient();
    const model = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
    const completion = await client.chat.completions.create({
      model,
      messages: fullMessages,
      max_tokens: MAX_TOKENS,
    });

    // 5. Pull the assistant's reply out of the response.
    const reply = completion?.choices?.[0]?.message?.content ?? "";

    return Response.json({ reply });
  } catch (err) {
    // Log the full error to the server console (visible in the terminal
    // running `npm run dev`, or in Vercel's logs in production).
    console.error("Chat API error:", err);

    // Send a friendly message to the browser. We deliberately don't leak
    // internal details (like the API key or stack trace) to the client.
    return Response.json(
      { error: "Something went wrong reaching the model. Please try again." },
      { status: 500 }
    );
  }
}
