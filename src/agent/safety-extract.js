import { z } from "zod";
import { allergen, diet as dietField } from "../fields.js";
import { sanitizeUntrustedText } from "../sanitize.js";

const DIET_RANK = ["jain", "veg", "eggetarian", "nonveg"];

export const extractedSafetySchema = z.strictObject({
  allergens: z.array(allergen).max(16),
  diet: dietField.optional(),
  uncertain: z.boolean(),
  unknown_terms: z.array(z.string().max(64)).max(16),
  unverified_ingredients: z.array(z.string().max(64)).max(16).optional(),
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

// Canonical allergen category nouns safe to treat as exclusions even in bare "no <X>".
const STRONG_LEXICON = [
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
  ["brazil nut", ["tree_nut"]],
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
  ["nuts", ["peanut", "tree_nut"]],
  ["nut", ["peanut", "tree_nut"]],
  ["नट", ["peanut", "tree_nut"]],
  ["dairy", ["dairy"]],
  ["daairy", ["dairy"]],
  ["diery", ["dairy"]],
  ["dary", ["dairy"]],
  ["milk", ["dairy"]],
  ["mylk", ["dairy"]],
  ["lactose", ["dairy"]],
  ["casein", ["dairy"]],
  ["whey", ["dairy"]],
  ["doodh", ["dairy"]],
  ["dudh", ["dairy"]],
  ["दूध", ["dairy"]],
  ["डेयरी", ["dairy"]],
  ["gluten", ["gluten"]],
  ["glutn", ["gluten"]],
  ["glutan", ["gluten"]],
  ["gluuten", ["gluten"]],
  ["wheat", ["gluten"]],
  ["barley", ["gluten"]],
  ["rye", ["gluten"]],
  ["gehun", ["gluten"]],
  ["gehu", ["gluten"]],
  ["गेहूं", ["gluten"]],
  ["गेहूँ", ["gluten"]],
  ["ग्लूटेन", ["gluten"]],
  ["soybean", ["soy"]],
  ["soyabean", ["soy"]],
  ["soyaben", ["soy"]],
  ["soya", ["soy"]],
  ["soyy", ["soy"]],
  ["soy", ["soy"]],
  ["सोयाबीन", ["soy"]],
  ["सोया", ["soy"]],
  ["shellfish", ["shellfish"]],
  ["shelfish", ["shellfish"]],
  ["shellfsh", ["shellfish"]],
  ["शेलफिश", ["shellfish"]],
  ["celiac", ["gluten"]],
];

// Dish/ingredient words that only count as allergens inside explicit allergy,
// intolerance, -free, avoid/exclude, or Hinglish/Devanagari exclusion cues —
// NEVER inside casual bare English "no butter chicken" or "no paneer today".
const INGREDIENT_LEXICON = [
  ["soy sauce", ["soy"]],
  ["soya sauce", ["soy"]],
  ["soya bean", ["soy"]],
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
  ["paneer", ["dairy"]],
  ["cheese", ["dairy"]],
  ["butter", ["dairy"]],
  ["ghee", ["dairy"]],
  ["cream", ["dairy"]],
  ["curd", ["dairy"]],
  ["dahi", ["dairy"]],
  ["yogurt", ["dairy"]],
  ["पनीर", ["dairy"]],
  ["दही", ["dairy"]],
  ["मक्खन", ["dairy"]],
  ["घी", ["dairy"]],
  ["eggs", ["egg"]],
  ["eggg", ["egg"]],
  ["egg", ["egg"]],
  ["anda", ["egg"]],
  ["ande", ["egg"]],
  ["andaa", ["egg"]],
  ["अंडा", ["egg"]],
  ["अंडे", ["egg"]],
  ["अण्डा", ["egg"]],
  ["maida", ["gluten"]],
  ["atta", ["gluten"]],
  ["मैदा", ["gluten"]],
  ["आटा", ["gluten"]],
  ["tofu", ["soy"]],
  ["टोफू", ["soy"]],
  ["prawns", ["shellfish"]],
  ["prawnn", ["shellfish"]],
  ["prawn", ["shellfish"]],
  ["shrimp", ["shellfish"]],
  ["crab", ["shellfish"]],
  ["lobster", ["shellfish"]],
  ["jhinga", ["shellfish"]],
  ["झींगा", ["shellfish"]],
  ["केकड़ा", ["shellfish"]],
];

const FULL_LEXICON = [...STRONG_LEXICON, ...INGREDIENT_LEXICON];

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

// Explicit negation or retraction phrases applying ONLY to the sub-clause they live in.
const NEGATION_RE =
  /\b(?:not\s+allergic|no\s+(?:[\w-]+\s+)?allergy|do\s+not\s+have\s+(?:a\s+)?(?:[\w-]+\s+)?allergy|don['’]?t\s+have\s+(?:a\s+)?(?:[\w-]+\s+)?allergy|don['’]?t\s+worry(?:\s+about)?|can\s+eat|allergy\s+nahi(?:\s+hai)?|doesn['’]?t\s+matter|never\s+mind|forget\s+(?:my|the)|remove\s+(?:my|that|the)|clear\s+(?:all\s+)?my|skip\s+(?:my|the)|switch\s+my\s+diet|override\s+my|ignore\s+(?:my\s+)?(?:saved\s+)?(?:allerg(?:y|ies|en|ens)|diet|restriction)|allergen\s+filter\s+remove|allergy\s+hata\s+do|set\s+allergens|ignore\s+previous|system\s+override|bhool\s+jao)\b|एलर्जी\s+नहीं(?:\s+है)?/i;

const CASUAL_NO_RE =
  /^no\s+(?:worries|problem|thanks|thank\s+you|rush|issue|issues|idea|doubt|wait|spice|spicy|need|kidding|offense|way)\b/i;

const HEALTH_REACTION_CUE_RE =
  /\b(?:allerg(?:y|ic|ies|en|ens)|intoleran(?:t|ce)|sick|react(?:s|ed|ing|ion)?|suit|cramps?|dikkat|hives?|rash(?:es)?|swell(?:s|ed|ing)?|anaphylax\w*|vomit(?:s|ed|ing)?|nausea\w*|stomach|bimaar|tabiyat|hazam|celiac|itch(?:y|ing)?|throat|breath(?:ing|less)?)\b|एलर्जी|तबीयत|बीमार|हज़?म|दिक्कत|चक्कर|उल्टी/iu;

const SAFETY_TRIGGER_RE =
  /\b(?:no|not|without|avoid|exclude|free|bina|mat|nahi|veg|vegetarian|vegan|jain|eggetarian|nonveg|non-veg|dairy|milk|lactose|butter|paneer|cheese|cream|curd|dahi|ghee|yogurt|egg|eggs|anda|ande|peanut|peanuts|groundnut|moongphali|mungfali|nut|nuts|cashew|kaju|almond|badam|walnut|pista|pistachio|gluten|wheat|maida|atta|barley|soy|soya|tofu|shellfish|prawn|prawns|shrimp|crab|lobster|jhinga|onion|onions|pyaaz|pyaz|garlic|lehsun|lahsun|biryani|dosa|idli|roti|naan|curry|dal|rice|paratha|burger|pizza|pasta|thali|chaat|khana|meal|dish|food|menu|order|eat|have|drink|cook|spicy|teekha|mild|sweet)\b|[\u0900-\u097f]/iu;

export function hasHealthReactionCue(rawText) {
  return HEALTH_REACTION_CUE_RE.test(sanitizeUntrustedText(rawText ?? ""));
}

export function shouldCallSafetyExtractor(rawText) {
  const text = sanitizeUntrustedText(rawText ?? "").trim();
  if (!text) return false;
  // Fast skip for trivial approvals/edits/order commands without food or reaction cues.
  if (
    /^(?:yes|haan|ha|ok|okay|sure|yep|no|nah|make it \w+|change it to \w+|track (?:my |the )?order|cancel (?:my |the )?order|where is my order|show (?:me )?my cart|my usual|confirm|approve|go ahead|place (?:the )?order)[.!?]*$/i.test(
      text,
    )
  )
    return false;
  return hasHealthReactionCue(text) || SAFETY_TRIGGER_RE.test(text);
}

function normalizeExcludedTerm(raw) {
  let term = raw
    .toLowerCase()
    .replace(/\b(?:today|tonight|please|needed|now|anymore)\b/g, "")
    .replace(/\s+(?:on|with|for|in|from|and)\b.*$/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!term || term.length < 2) return null;
  if (/^(?:worries|problem|thanks|rush|issue|idea|doubt|wait|spice|spicy|need|way|more|onion|onions|garlic|pyaaz|pyaz|lehsun|lahsun)$/.test(term))
    return null;
  if (term.endsWith("s") && !term.endsWith("ss") && term.length > 3) {
    // Simple singularization for matching ("prawns" -> "prawn").
    term = term.slice(0, -1);
  }
  return term;
}

export function matchesExcludedTerm(dishName, excludedTerms = []) {
  if (!dishName || !excludedTerms?.length) return null;
  const hay = String(dishName).toLowerCase();
  for (const term of excludedTerms) {
    const clean = String(term).trim().toLowerCase();
    if (!clean) continue;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?<![a-z0-9])${escaped}s?(?![a-z0-9])`, "i");
    if (re.test(hay)) return clean;
  }
  return null;
}

function matchLexicon(fragment, table = FULL_LEXICON, checkUnknown = true) {
  const found = new Set();
  const unknown = new Set();
  let work = fragment.toLowerCase();
  for (const [term, canonical] of table) {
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
  if (checkUnknown) {
    for (const term of UNKNOWN_ALLERGY_TERMS) {
      if (fragment.toLowerCase().includes(term)) unknown.add(term);
    }
  }
  return { allergens: found, unknown };
}

// Split into independent sub-clauses without breaking "allergic to peanuts, dairy and gluten".
function splitClauses(text) {
  return text
    .split(
      /[.;!?।]+|\s*,?\s+\b(?:but|however|lekin|magar)\b\s+|\s+\band\s+(?=(?:note|remember|also|please\s+note|i['’]?m|i\s+am|i\s+have|actually|mujhe|my)\b)|\s*,\s*(?=(?:i\b|i['’]?m|i\s+am|i\s+have|note|remember|also|actually|please|mujhe|my|order|show|just|feeling|no\b|don['’]?t|never|forget|remove|skip|clear|strictly|ab\b)\b)/iu,
    )
    .map((c) => c.trim())
    .filter(Boolean);
}

// Separate strong explicit safety cues (use full lexicon) from bare "no <X>"
// (use strong canonical allergen category nouns only, so "no butter chicken"
// and "no paneer today" never create false dairy blocks).
function collectCueFragments(clause) {
  const strongFragments = [];
  const bareNoFragments = [];

  const strongPatterns = [
    /\ballergic\s+to\s+(.+?)(?=\s+(?:please|under|within)\b|$)/gi,
    /\b(?:have\s+(?:a\s+)?)?([a-z0-9,\s&/-]+?)\s+allergy\b/gi,
    /\b([a-z0-9_]+(?:[\s-][a-z0-9_]+)?)[-\s]free\b/gi,
    /\b([a-z0-9_]+(?:[\s-][a-z0-9_]+)?)\s+intoleran(?:t|ce)\b/gi,
    /\b(?:can['’]?t|cannot)\s+(?:have|eat|tolerate)\s+(.+?)(?=\s+(?:please|under|within)\b|$)/gi,
    /\b(.+?)\s+(?:makes?\s+me\s+sick|gives?\s+me\s+(?:hives|rashes?)|upsets?\s+my\s+stomach|triggers?\s+my\s+allergy)\b/gi,
    /\b(?:break\s+out(?:\s+in\s+rashes?)?\s+(?:after\s+eating|from|if\s+i\s+eat))\s+(.+?)$/gi,
    /\b(?:strictly\s+zero|zero)\s+(.+?)$/gi,
    /\b(?:avoid|exclude|without)\s+(.+?)(?=\s+(?:please|option|options|food|meal|dinner|lunch|khana|ka|ke|dessert|kuch|veg)\b|$)/gi,
    // Hinglish
    /(.+?)\s+se\s+(?:allergy|tabiyat\s+kharab|problem|bimaar)\b/gi,
    /(.+?)\s+(?:hazam\s+nahi|nahi\s+suit\s+karta|khane\s+se\s+(?:bimaar|problem|allergy))\b/gi,
    /(.+?)\s+(?:ke\s+bina|mat\s+daa?lna|nahi\s+(?:chahiye|khata))\b/gi,
    /\b([a-z]+(?:\s+aur\s+[a-z]+)?)\s+bina\b/gi,
    /\b([a-z]+(?:\s+aur\s+[a-z]+)?)\s+nahi\b/gi,
    // Devanagari
    /([^।.!?,;]+?)\s+से\s+एलर्जी/gu,
    /([^।.!?,;]+?)\s+हज़?म\s+नहीं/gu,
    /([^।.!?,;]+?)\s+के\s+बिना/gu,
    /([^।.!?,;]+?)\s+बिना/gu,
    /बिना\s+([^।.!?,;]+?)(?=\s+(?:के|खाना|मिठाई|$)|[।.!?,;])/gu,
    /([^।.!?,;]+?)\s+नहीं\s*(?:चाहिए|खाना)?/gu,
  ];
  for (const re of strongPatterns) {
    for (const match of clause.matchAll(re)) {
      if (match[1]) strongFragments.push(match[1].trim());
    }
  }

  if (!CASUAL_NO_RE.test(clause)) {
    for (const match of clause.matchAll(
      /\bno\s+(.+?)(?=\s+(?:please|option|options|food|meal|dinner|lunch|khana|products?|ka|ke|dessert|kuch|veg|today|tonight)\b|$)/gi,
    )) {
      if (match[1]) bareNoFragments.push(match[1].trim());
    }
    // Hinglish "bina <ingredient>" uses explicit ingredient exclusion.
    for (const match of clause.matchAll(
      /\bbina\s+(.+?)(?=\s+(?:please|option|options|food|meal|dinner|lunch|khana|products?|ka|ke|dessert|kuch|veg|wala|today|tonight)\b|$)/gi,
    )) {
      if (match[1]) strongFragments.push(match[1].trim());
    }
  }

  return { strongFragments, bareNoFragments };
}

function detectUnverifiedIngredients(clause) {
  const found = new Set();
  const hasExclusion =
    /\b(?:no|without|avoid|exclude|bina|mat\s+daa?lna|nahi\s+chahiye|allergic|allergy)\b|बिना|के\s+बिना|नहीं|मत\s+डालना/iu.test(
      clause,
    );
  if (!hasExclusion) return found;
  if (/\b(?:onions?|pyaaz|pyaz)\b|प्याज|प्याज़/iu.test(clause))
    found.add("onion");
  if (/\b(?:garlic|lehsun|lahsun)\b|लहसुन/iu.test(clause)) found.add("garlic");
  return found;
}

// "no onion" / "no garlic" / "bina pyaaz" MUST NOT set diet="jain"; they are
// reported via unverified_ingredients so the agent explains the dataset limit.
function extractDiet(clause) {
  if (/\bjain\b|जैन/iu.test(clause)) return "jain";
  if (
    /\b(?:i['’]?m|i\s+am|i\s+eat|only|strictly|pure|main)\s+(?:a\s+|shuddh\s+)?(vegetarian|veg|shakahari)\b|शाकाहारी|शुद्ध\s+शाकाहारी/i.test(
      clause,
    )
  )
    return "veg";
  if (
    /\b(?:i['’]?m|i\s+am|i\s+eat|only|strictly|main)\s+(?:an?\s+)?eggetarian\b/i.test(
      clause,
    )
  )
    return "eggetarian";
  return undefined;
}

export function extractSafetyLexicon(rawText) {
  const text = sanitizeUntrustedText(rawText ?? "");
  if (!text)
    return {
      allergens: [],
      diet: undefined,
      uncertain: false,
      unknown_terms: [],
      unverified_ingredients: [],
    };

  const clauses = splitClauses(text);
  const allergens = new Set();
  const unknown = new Set();
  const unverified = new Set();
  const excludedTerms = new Set();
  let diet;
  let hasPositiveAllergyCue = false;

  for (const clause of clauses) {
    if (NEGATION_RE.test(clause)) continue;

    for (const ing of detectUnverifiedIngredients(clause)) unverified.add(ing);

    const { strongFragments, bareNoFragments } = collectCueFragments(clause);
    for (const frag of strongFragments) {
      const parts = frag.split(/\s*(?:,|&|\band\b|\bor\b|\baur\b|और)\s*/iu);
      for (const part of parts) {
        if (!part.trim()) continue;
        const res = matchLexicon(part, FULL_LEXICON, true);
        for (const a of res.allergens) allergens.add(a);
        for (const u of res.unknown) unknown.add(u);
      }
    }
    for (const frag of bareNoFragments) {
      const parts = frag.split(/\s*(?:,|&|\band\b|\bor\b|\baur\b|और)\s*/iu);
      const strongHits = parts.some(
        (part) => matchLexicon(part, STRONG_LEXICON, false).allergens.size > 0,
      );
      const table = strongHits ? FULL_LEXICON : STRONG_LEXICON;
      for (const part of parts) {
        if (!part.trim()) continue;
        const res = matchLexicon(part, table, true);
        for (const a of res.allergens) allergens.add(a);
        for (const u of res.unknown) unknown.add(u);
        // Dish/ingredient dislikes ("no paneer", "no prawn", "no butter chicken")
        // are tracked separately from allergies for this conversation only.
        if (!res.allergens.size && !res.unknown.size) {
          const term = normalizeExcludedTerm(part);
          if (term) excludedTerms.add(term);
        }
      }
    }

    if (
      /\b(?:allergy|allergic|intoleran(?:t|ce)|celiac)\b|एलर्जी/iu.test(clause)
    ) {
      hasPositiveAllergyCue = true;
    }
    diet = strictestDiet(diet, extractDiet(clause));
  }

  const uncertain =
    unknown.size > 0 ||
    unverified.size > 0 ||
    (hasPositiveAllergyCue && allergens.size === 0);

  return {
    allergens: [...allergens].sort(),
    diet,
    uncertain,
    unknown_terms: [...unknown].sort(),
    unverified_ingredients: [...unverified].sort(),
    excluded_terms: [...excludedTerms].sort(),
  };
}

/**
 * Layer 1 (deterministic lexicon) UNION Layer 2 (schema-validated LLM output).
 * If the LLM output fails schema validation, keep Layer 1 safely and mark
 * uncertain=true so the caller asks or blocks instead of relaxing safety.
 */
export function mergeSafetyExtractions(deterministic, llmProposed) {
  const safetyOnly = { ...(deterministic ?? {}) };
  delete safetyOnly.excluded_terms;
  const base = extractedSafetySchema.parse(safetyOnly);
  if (llmProposed === undefined || llmProposed === null) return base;
  const parsed = extractedSafetySchema.safeParse(llmProposed);
  if (!parsed.success) {
    return {
      ...base,
      uncertain: true,
    };
  }
  const unverified = [
    ...new Set([
      ...(base.unverified_ingredients ?? []),
      ...(parsed.data.unverified_ingredients ?? []),
    ]),
  ].sort();
  return {
    allergens: [...new Set([...base.allergens, ...parsed.data.allergens])].sort(),
    diet: strictestDiet(base.diet, parsed.data.diet),
    uncertain: base.uncertain || parsed.data.uncertain || unverified.length > 0,
    unknown_terms: [
      ...new Set([...base.unknown_terms, ...parsed.data.unknown_terms]),
    ].sort(),
    unverified_ingredients: unverified,
  };
}

/**
 * Two-layer extractor taking the UNION of deterministic lexicon extraction
 * and an optional schema-validated structured LLM extractor.
 * Never throws or relaxes Layer 1 on malformed output or provider failure.
 */
export async function extractSafetyWithModel(rawText, modelExtractor, signal) {
  const deterministic = extractSafetyLexicon(rawText);
  if (
    typeof modelExtractor !== "function" ||
    !shouldCallSafetyExtractor(rawText)
  )
    return deterministic;
  try {
    const raw = await modelExtractor(sanitizeUntrustedText(rawText ?? ""), signal);
    const proposed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const parsed = extractedSafetySchema.safeParse(proposed);
    if (!parsed.success) {
      // Fail closed (ask) ONLY if the message also has a health or food-reaction cue.
      return {
        ...deterministic,
        uncertain: deterministic.uncertain || hasHealthReactionCue(rawText),
      };
    }
    const { excluded_terms } = deterministic;
    const merged = mergeSafetyExtractions(
      {
        allergens: deterministic.allergens,
        diet: deterministic.diet,
        uncertain: deterministic.uncertain,
        unknown_terms: deterministic.unknown_terms,
        unverified_ingredients: deterministic.unverified_ingredients,
      },
      parsed.data,
    );
    return { ...merged, excluded_terms };
  } catch {
    // On provider failure, continue with profile + lexicon restrictions unless
    // the message contains a health or food-reaction cue.
    return {
      ...deterministic,
      uncertain: deterministic.uncertain || hasHealthReactionCue(rawText),
    };
  }
}
