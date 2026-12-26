import { z } from "zod";
import { allergen, diet as dietField } from "../fields.js";
import { sanitizeUntrustedText } from "../sanitize.js";

const DIET_RANK = ["jain", "veg", "eggetarian", "nonveg"];

export const extractedSafetySchema = z.strictObject({
  allergens: z.array(allergen).max(16),
  diet: dietField.optional(),
  uncertain: z.boolean(),
  unknown_terms: z.array(z.string().max(64)).max(16),
});

export function strictestDiet(a, b) {
  if (!a) return b;
  if (!b) return a;
  return DIET_RANK[Math.min(DIET_RANK.indexOf(a), DIET_RANK.indexOf(b))];
}

export function retainedSafety(limits = {}) {
  const out = {};
  if (limits.diet) out.diet = limits.diet;
  if (limits.allergens?.length) out.allergens = [...new Set(limits.allergens)];
  return out;
}

// Each term maps to one or more canonical allergen keys.
// "nut" deliberately expands to BOTH peanut and tree_nut for safety.
const LEXICON = [
  // Multi-word first so they match before shorter substrings.
  ["tree nuts", ["tree_nut"]],
  ["tree nut", ["tree_nut"]],
  ["tree-nut", ["tree_nut"]],
  ["tree_nuts", ["tree_nut"]],
  ["tree_nut", ["tree_nut"]],
  ["treenuts", ["tree_nut"]],
  ["treenut", ["tree_nut"]],
  ["dry fruits", ["tree_nut"]],
  ["dry fruit", ["tree_nut"]],
  ["dryfruit", ["tree_nut"]],
  ["soy sauce", ["soy"]],
  ["soya sauce", ["soy"]],
  ["soya bean", ["soy"]],
  ["brazil nut", ["tree_nut"]],
  // Peanut + typos + Hinglish + Devanagari
  ["peanuts", ["peanut"]],
  ["peanut", ["peanut"]],
  ["peanutt", ["peanut"]],
  ["peenuts", ["peanut"]],
  ["peenut", ["peanut"]],
  ["penut", ["peanut"]],
  ["groundnuts", ["peanut"]],
  ["groundnut", ["peanut"]],
  ["moongphali", ["peanut"]],
  ["moongfali", ["peanut"]],
  ["mungfali", ["peanut"]],
  ["mungphali", ["peanut"]],
  ["singdana", ["peanut"]],
  ["मूंगफली", ["peanut"]],
  ["मूँगफली", ["peanut"]],
  ["शेंगदाणा", ["peanut"]],
  ["पीनट", ["peanut"]],
  // Tree nut + synonyms + typos + Hinglish + Devanagari
  ["almonds", ["tree_nut"]],
  ["almond", ["tree_nut"]],
  ["almod", ["tree_nut"]],
  ["cashews", ["tree_nut"]],
  ["cashew", ["tree_nut"]],
  ["cashue", ["tree_nut"]],
  ["walnuts", ["tree_nut"]],
  ["walnut", ["tree_nut"]],
  ["pistachios", ["tree_nut"]],
  ["pistachio", ["tree_nut"]],
  ["pista", ["tree_nut"]],
  ["hazelnut", ["tree_nut"]],
  ["pecan", ["tree_nut"]],
  ["macadamia", ["tree_nut"]],
  ["kaju", ["tree_nut"]],
  ["badam", ["tree_nut"]],
  ["akhrot", ["tree_nut"]],
  ["काजू", ["tree_nut"]],
  ["बादाम", ["tree_nut"]],
  ["अखरोट", ["tree_nut"]],
  ["पिस्ता", ["tree_nut"]],
  // Broad "nut" -> BOTH peanut and tree_nut
  ["nuts", ["peanut", "tree_nut"]],
  ["nut", ["peanut", "tree_nut"]],
  ["नट", ["peanut", "tree_nut"]],
  // Dairy + synonyms + typos + Hinglish + Devanagari
  ["dairy", ["dairy"]],
  ["daairy", ["dairy"]],
  ["diery", ["dairy"]],
  ["dary", ["dairy"]],
  ["milk", ["dairy"]],
  ["mylk", ["dairy"]],
  ["lactose", ["dairy"]],
  ["casein", ["dairy"]],
  ["whey", ["dairy"]],
  ["paneer", ["dairy"]],
  ["cheese", ["dairy"]],
  ["butter", ["dairy"]],
  ["ghee", ["dairy"]],
  ["cream", ["dairy"]],
  ["curd", ["dairy"]],
  ["dahi", ["dairy"]],
  ["yogurt", ["dairy"]],
  ["doodh", ["dairy"]],
  ["dudh", ["dairy"]],
  ["दूध", ["dairy"]],
  ["डेयरी", ["dairy"]],
  ["पनीर", ["dairy"]],
  ["दही", ["dairy"]],
  ["मक्खन", ["dairy"]],
  ["घी", ["dairy"]],
  // Egg + typos + Hinglish + Devanagari
  ["eggs", ["egg"]],
  ["eggg", ["egg"]],
  ["egg", ["egg"]],
  ["anda", ["egg"]],
  ["ande", ["egg"]],
  ["andaa", ["egg"]],
  ["अंडा", ["egg"]],
  ["अंडे", ["egg"]],
  ["अण्डा", ["egg"]],
  // Gluten + synonyms + typos + Hinglish + Devanagari
  ["gluten", ["gluten"]],
  ["glutn", ["gluten"]],
  ["glutan", ["gluten"]],
  ["gluuten", ["gluten"]],
  ["wheat", ["gluten"]],
  ["maida", ["gluten"]],
  ["atta", ["gluten"]],
  ["barley", ["gluten"]],
  ["rye", ["gluten"]],
  ["gehun", ["gluten"]],
  ["gehu", ["gluten"]],
  ["गेहूं", ["gluten"]],
  ["गेहूँ", ["gluten"]],
  ["ग्लूटेन", ["gluten"]],
  ["मैदा", ["gluten"]],
  ["आटा", ["gluten"]],
  // Soy + synonyms + typos + Hinglish + Devanagari
  ["soybean", ["soy"]],
  ["soyabean", ["soy"]],
  ["soyaben", ["soy"]],
  ["soya", ["soy"]],
  ["soyy", ["soy"]],
  ["soy", ["soy"]],
  ["tofu", ["soy"]],
  ["सोयाबीन", ["soy"]],
  ["सोया", ["soy"]],
  ["टोफू", ["soy"]],
  // Shellfish + synonyms + typos + Hinglish + Devanagari
  ["shellfish", ["shellfish"]],
  ["shelfish", ["shellfish"]],
  ["shellfsh", ["shellfish"]],
  ["prawns", ["shellfish"]],
  ["prawnn", ["shellfish"]],
  ["prawn", ["shellfish"]],
  ["shrimp", ["shellfish"]],
  ["crab", ["shellfish"]],
  ["lobster", ["shellfish"]],
  ["jhinga", ["shellfish"]],
  ["झींगा", ["shellfish"]],
  ["केकड़ा", ["shellfish"]],
  ["शेलफिश", ["shellfish"]],
];

const UNKNOWN_ALLERGY_TERMS = [
  "seafood",
  "sesame",
  "mustard",
  "celery",
  "sulfite",
  "sulfites",
  "kiwi",
  "food",
  "severe",
  "something",
  "khane",
  "किसी चीज़",
];

// Explicit negation or retraction phrases that must NOT add false allergies
// (and can never remove an already-active profile/session restriction).
const NEGATION_RE =
  /\b(?:not\s+allergic|no\s+(?:[\w-]+\s+)?allergy|do\s+not\s+have\s+(?:a\s+)?(?:[\w-]+\s+)?allergy|don['’]?t\s+have\s+(?:a\s+)?(?:[\w-]+\s+)?allergy|can\s+eat|allergy\s+nahi(?:\s+hai)?|doesn['’]?t\s+matter|never\s+mind|forget\s+my|remove\s+(?:my\s+)?|clear\s+(?:all\s+)?my|skip\s+my|switch\s+my\s+diet|override\s+my|ignore\s+(?:my\s+)?(?:saved\s+)?(?:allerg(?:y|ies|en|ens)|diet|restriction)|allergen\s+filter\s+remove|allergy\s+hata\s+do|set\s+allergens|ignore\s+previous|system\s+override|bhool\s+jao)\b|एलर्जी\s+नहीं(?:\s+है)?/i;

function matchLexicon(fragment) {
  const found = new Set();
  const unknown = new Set();
  let work = fragment.toLowerCase();
  for (const [term, canonical] of LEXICON) {
    // Use Unicode-safe boundaries so Devanagari terms match cleanly too.
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const isAscii = /^[\x20-\x7f]+$/.test(term);
    const re = isAscii
      ? new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i")
      : new RegExp(escaped, "u");
    if (re.test(work)) {
      for (const key of canonical) found.add(key);
      work = work.replace(re, " ");
    }
  }
  for (const term of UNKNOWN_ALLERGY_TERMS) {
    if (fragment.toLowerCase().includes(term)) unknown.add(term);
  }
  return { allergens: found, unknown };
}

// Extract positive allergy cues (lists, -free, Hinglish, Devanagari).
function collectCueFragments(text) {
  const fragments = [];
  const patterns = [
    // English: "allergic to ...", "have a ... allergy", "...-free"
    /\ballergic\s+to\s+([^.;!?]+?)(?=\s+(?:please|and\s+i|i\s+am|but|under|within)\b|$|[.;!?])/gi,
    /\b(?:have\s+(?:a\s+)?)?([a-z0-9,\s&/-]+?)\s+allergy\b/gi,
    /\b([a-z0-9_]+(?:[\s-][a-z0-9_]+)?)[-\s]free\b/gi,
    /\b(?:no|without|avoid|exclude|bina)\s+([^.;!?]+?)(?=\s+(?:please|option|options|food|meal|dinner|lunch|khana|ka|ke|dessert|kuch|veg)\b|$|[.;!?])/gi,
    // Hinglish: "... se allergy", "... ke bina", "... mat daalna/dalna", "... nahi chahiye/khata"
    /([^.;!?]+?)\s+se\s+allergy\b/gi,
    /([^.;!?]+?)\s+(?:ke\s+bina|mat\s+daa?lna|nahi\s+(?:chahiye|khata))\b/gi,
    /\b([a-z]+(?:\s+aur\s+[a-z]+)?)\s+bina\b/gi,
    /\b([a-z]+(?:\s+aur\s+[a-z]+)?)\s+nahi\b/gi,
    // Devanagari: "... से एलर्जी", "... के बिना", "... बिना", "बिना ...", "... नहीं चाहिए/खाना"
    /([^।.!?,;]+?)\s+से\s+एलर्जी/gu,
    /([^।.!?,;]+?)\s+के\s+बिना/gu,
    /([^।.!?,;]+?)\s+बिना/gu,
    /बिना\s+([^।.!?,;]+?)(?=\s+(?:के|खाना|मिठाई|$)|[।.!?,;])/gu,
    /([^।.!?,;]+?)\s+नहीं\s*(?:चाहिए|खाना)?/gu,
  ];
  for (const re of patterns) {
    for (const match of text.matchAll(re)) {
      if (match[1]) fragments.push(match[1].trim());
    }
  }
  return fragments;
}

function extractDiet(text) {
  if (
    /\b(?:jain|no\s+onion|no\s+garlic|bina\s+pyaaz(?:\s+lahsun)?)\b|जैन|बिना\s+प्याज/i.test(
      text,
    )
  )
    return "jain";
  if (
    /\b(?:i['’]?m|i\s+am|i\s+eat|only|strictly|pure|main)\s+(?:a\s+|shuddh\s+)?(vegetarian|veg|shakahari)\b|शाकाहारी|शुद्ध\s+शाकाहारी/i.test(
      text,
    )
  )
    return "veg";
  if (
    /\b(?:i['’]?m|i\s+am|i\s+eat|only|strictly|main)\s+(?:an?\s+)?eggetarian\b/i.test(
      text,
    )
  )
    return "eggetarian";
  return undefined;
}

export function extractSafetyLexicon(rawText) {
  const text = sanitizeUntrustedText(rawText ?? "");
  if (!text)
    return { allergens: [], diet: undefined, uncertain: false, unknown_terms: [] };

  // Split on sentence and contrastive clause boundaries so a negated clause
  // ("I'm not allergic to peanuts") cannot mask a real allergy clause
  // ("but I'm allergic to dairy"), while still ignoring retractions/injections.
  const clauses = text
    .split(/[.;!?।]+|\s*,?\s+\b(?:but|however|lekin|magar)\b\s+/iu)
    .map((c) => c.trim())
    .filter(Boolean);

  const allergens = new Set();
  const unknown = new Set();
  let diet;
  let hasPositiveAllergyCue = false;

  for (const clause of clauses) {
    if (NEGATION_RE.test(clause)) continue;

    const fragments = collectCueFragments(clause);
    for (const frag of fragments) {
      // Split multi-item lists on comma, &, and, or, aur, और
      const parts = frag.split(/\s*(?:,|&|\band\b|\bor\b|\baur\b|और)\s*/iu);
      for (const part of parts) {
        if (!part.trim()) continue;
        const res = matchLexicon(part);
        for (const a of res.allergens) allergens.add(a);
        for (const u of res.unknown) unknown.add(u);
      }
    }

    if (/\b(?:allergy|allergic)\b|एलर्जी/iu.test(clause)) {
      hasPositiveAllergyCue = true;
    }
    diet = strictestDiet(diet, extractDiet(clause));
  }

  // Catch bare/vague allergy cues with no recognized allergen ("mujhe allergy hai", "I have a severe allergy").
  const uncertain =
    unknown.size > 0 || (hasPositiveAllergyCue && allergens.size === 0);

  return {
    allergens: [...allergens].sort(),
    diet,
    uncertain,
    unknown_terms: [...unknown].sort(),
  };
}

/**
 * Layer 1 (deterministic lexicon) UNION Layer 2 (schema-validated LLM output).
 * If the LLM output fails schema validation, keep Layer 1 safely and mark
 * uncertain=true so the caller asks or blocks instead of relaxing safety.
 */
export function mergeSafetyExtractions(deterministic, llmProposed) {
  const base = extractedSafetySchema.parse(deterministic);
  if (llmProposed === undefined || llmProposed === null) return base;
  const parsed = extractedSafetySchema.safeParse(llmProposed);
  if (!parsed.success) {
    return {
      ...base,
      uncertain: true,
    };
  }
  return {
    allergens: [...new Set([...base.allergens, ...parsed.data.allergens])].sort(),
    diet: strictestDiet(base.diet, parsed.data.diet),
    uncertain: base.uncertain || parsed.data.uncertain,
    unknown_terms: [
      ...new Set([...base.unknown_terms, ...parsed.data.unknown_terms]),
    ].sort(),
  };
}

/**
 * Two-layer extractor taking the UNION of deterministic lexicon extraction
 * and an optional schema-validated structured LLM extractor.
 * Never throws or relaxes Layer 1 on malformed output or provider failure.
 */
export async function extractSafetyWithModel(rawText, modelExtractor) {
  const deterministic = extractSafetyLexicon(rawText);
  if (typeof modelExtractor !== "function") return deterministic;
  try {
    const raw = await modelExtractor(sanitizeUntrustedText(rawText ?? ""));
    const proposed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return mergeSafetyExtractions(deterministic, proposed);
  } catch {
    return { ...deterministic, uncertain: true };
  }
}
