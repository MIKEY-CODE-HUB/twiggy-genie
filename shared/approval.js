const yes =
  /^(yes|yes please|yes,? (?:place|confirm) (?:it|the order)|confirm|place it|haan|haan ji|ha(?:an|n),? (?:kar do|order kar do)|bilkul|हाँ)[.!\s]*$/iu;
export const isApproval = (text) => yes.test(text.trim());
