import { capacity } from "./capacity.js";
import { GoogleGenAI } from "@google/genai";
import { ServiceError } from "../errors.js";
import { extractedSafetySchema } from "./safety-extract.js";

const SAFETY_EXTRACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["allergens", "uncertain", "unknown_terms", "unverified_ingredients"],
  properties: {
    allergens: {
      type: "array",
      items: {
        type: "string",
        enum: [
          "dairy",
          "egg",
          "gluten",
          "peanut",
          "shellfish",
          "soy",
          "tree_nut",
        ],
      },
    },
    diet: {
      type: "string",
      enum: ["jain", "veg", "eggetarian", "nonveg"],
    },
    uncertain: { type: "boolean" },
    unknown_terms: {
      type: "array",
      items: { type: "string" },
    },
    unverified_ingredients: {
      type: "array",
      items: { type: "string" },
    },
  },
};

const SAFETY_SYSTEM_PROMPT = `Extract ONLY explicit dietary, allergy, intolerance, or ingredient-exclusion safety facts from the user's message.
Rules:
- Map intolerances and physical reactions to declared allergens: "lactose intolerant", "dairy upsets my stomach", "doodh hazam nahi hota" -> dairy; "can't have gluten", "celiac", "gluten se tabiyat kharab" -> gluten; "peanuts make me sick", "moongphali khane se bimaar" -> peanut; "shellfish gives me hives", "shrimp rashes" -> shellfish; "can't tolerate cashews/almonds", "kaju nahi suit karta" -> tree_nut; "nut"/"nuts" -> BOTH peanut and tree_nut; "soy triggers allergy" -> soy; egg/anda intolerance -> egg.
- Dish dislikes and casual idioms are NOT allergies: "no butter chicken", "no paneer today", "no worries, order the paneer", "no cream on my dal", "no cheese needed", "no egg roll", "no prawns for dinner", "no curd", "no spicy dosa" -> allergens: [], uncertain: false.
- "no onion", "no garlic", "bina pyaaz", "pyaaz aur lehsun mat daalna" MUST NOT set diet to "jain". Leave diet omitted, put "onion" and/or "garlic" in unverified_ingredients, and set uncertain: true. Only set diet="jain" when Jain food is explicitly requested.
- Scope negation strictly to the phrase it negates: in "never mind the dosa, I am allergic to dairy" return allergens: ["dairy"]. In "remove that and note I'm allergic to peanuts" return allergens: ["peanut"]. In "I am not allergic to peanuts" return allergens: [].
- Put unrecognized allergens (e.g. sesame, mustard, celery, seafood) in unknown_terms and set uncertain: true.
- Never include extra keys. Omit diet when not explicitly stated.`;

export function providerError(error) {
  if (error instanceof ServiceError) return error;
  if (error.status === 503)
    return new ServiceError(
      503,
      "Gemini is temporarily unavailable. Check the cart before trying again later.",
      "GEMINI_UNAVAILABLE",
    );
  if (error.status === 429)
    return new ServiceError(
      429,
      "Gemini quota reached. Please try later.",
      "GEMINI_QUOTA",
    );
  if (error.status === 504)
    return new ServiceError(
      504,
      "Gemini timed out. Check the cart before trying again.",
      "GEMINI_TIMEOUT",
    );
  if (
    error.status === 400 &&
    !/API_KEY_INVALID|API_KEY_EXPIRED/i.test(error.message ?? "")
  )
    return new ServiceError(
      502,
      "Gemini rejected the request. Check the SDK request and tool schemas.",
      "GEMINI_REQUEST",
    );
  if (error.status === 404)
    return new ServiceError(
      503,
      "The configured Gemini model was not found. Check model availability.",
      "GEMINI_MODEL_NOT_FOUND",
    );
  if ([400, 401, 403].includes(error.status))
    return new ServiceError(
      503,
      "Gemini denied access. Check the server key and model permissions.",
      "GEMINI_CONFIG",
    );
  return new ServiceError(
    502,
    "Gemini could not complete the request. Check the cart before retrying.",
    "GEMINI_ERROR",
  );
}

// generateContent only. Preserve the original ordered parts, including signature-only
// chunks, for continuation. The browser sees only reviewed, non-thought text.
export async function collectStream(stream, onText) {
  const parts = [];
  let usage, finish, version;
  for await (const chunk of stream) {
    const candidate = chunk.candidates?.[0];
    for (const part of candidate?.content?.parts ?? []) {
      parts.push(part);
      if (part.text && !part.thought) onText?.(part.text);
    }
    usage = chunk.usageMetadata ?? usage;
    version = chunk.modelVersion ?? version;
    finish = candidate?.finishReason ?? finish;
  }
  if (
    !parts.length ||
    finish !== "STOP" ||
    parts.some(
      (p) =>
        p.functionCall?.willContinue || p.functionCall?.partialArgs?.length,
    )
  )
    throw new ServiceError(
      502,
      "Gemini returned an incomplete response. No partial calls were executed.",
      "MODEL_INCOMPLETE",
    );
  return { parts, usage: { ...usage, version } };
}

export function gemini(settings) {
  const name = settings.GEMINI_MODEL;
  if (!settings.GEMINI_API_KEY?.trim()) return null;
  const admit = capacity({ perHour: settings.AI_HOURLY_LIMIT });
  const ai = new GoogleGenAI({
    apiKey: settings.GEMINI_API_KEY,
    vertexai: false,
    httpOptions: { timeout: 25000, retryOptions: { attempts: 1 } },
  });
  return {
    name,
    async check() {
      try {
        const model = await ai.models.get({
          model: name,
          config: { abortSignal: AbortSignal.timeout(10000) },
        });
        if (model.name?.replace(/^models\//, "") !== name)
          throw new ServiceError(
            503,
            "Unexpected Gemini model.",
            "GEMINI_CONFIG",
          );
        return model.name;
      } catch (error) {
        throw providerError(error);
      }
    },
    async extractSafety(text, signal) {
      return admit(signal, async () => {
        try {
          const response = await ai.models.generateContent({
            model: name,
            contents: [{ role: "user", parts: [{ text }] }],
            config: {
              systemInstruction: SAFETY_SYSTEM_PROMPT,
              responseMimeType: "application/json",
              responseJsonSchema: SAFETY_EXTRACTION_SCHEMA,
              maxOutputTokens: 256,
              temperature: 0,
              abortSignal: signal,
            },
          });
          const candidate = response.candidates?.[0];
          const raw = (candidate?.content?.parts ?? [])
            .map((p) => p.text ?? "")
            .join("")
            .trim();
          if (!raw || candidate?.finishReason !== "STOP") {
            throw new ServiceError(
              502,
              "Incomplete safety extraction response.",
              "SAFETY_EXTRACT_FAILED",
            );
          }
          const parsed = extractedSafetySchema.safeParse(JSON.parse(raw));
          if (!parsed.success) {
            throw new ServiceError(
              502,
              "Safety extraction failed schema validation.",
              "SAFETY_EXTRACT_FAILED",
            );
          }
          return parsed.data;
        } catch (error) {
          throw providerError(error);
        }
      });
    },
    async generate({ contents, system, tools, signal, onText, onAttempt }) {
      return admit(signal, async () => {
        onAttempt?.();
        try {
          const stream = await ai.models.generateContentStream({
            model: name,
            contents,
            config: {
              systemInstruction: system,
              tools: [{ functionDeclarations: tools }],
              automaticFunctionCalling: { disable: true },
              maxOutputTokens: 2048,
              abortSignal: signal,
            },
          });
          return await collectStream(stream, onText);
        } catch (error) {
          throw providerError(error);
        }
      });
    },
  };
}
