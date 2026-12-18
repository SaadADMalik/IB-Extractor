import { BadRequestException } from "@nestjs/common";
import { digits, normalize, problem } from "../shared";

export const unrelated =
  "How does this document relate to Etihad Town? Please send a property payment receipt, deposit slip or a message explaining the request. No record was created.";

// A vendor's sales invoice may contain both a paid stamp and a shipping promise.
export function checkScope(source: string) {
  const merchant =
    /\b(?:invoice|bought (?:of|from)|sold (?:to|by)|purchase order|sales tax|merchandise|unit price|qty|goods sold|shopping receipt)\b|خریداری/i.test(
      source,
    );
  const property =
    /\b(?:etihad town|plot|marla|kanal|property|allotment|installments?|instalments?|possession|booking|qist|kist)\b|پلاٹ|قسط|مرلہ/i.test(
      source,
    );
  const bank =
    /\b(?:bank transfer|deposit slip|cash deposit|transaction (?:id|reference)|beneficiary|IBAN)\b/i.test(
      source,
    );
  if (merchant && !property && !bank) throw new BadRequestException(unrelated);
}

export function isPaymentCommitment(evidence: string) {
  const s = digits(evidence);
  if (
    /\b(?:will not|won't|cannot|can't|refuses? to|not going to)\s+(?:pay|deposit)|نہیں دوں/i.test(
      s,
    )
  )
    return false;
  const future =
    /\b(?:will|shall|promis\w*|agreed|commit\w*|pledge\w*|undertak\w*|wada|waada|vad[ah]|dunga|doonga|dengi|dega|denge|karunga|karega|de doon ga|de ga|kar doon ga)\b|وعدہ|دوں گا|دے گا|دیں گے|کروں گا/i;
  const payment =
    /\b(?:pay(?:ment|ments)?|repay|settle|deposit|instal+ments?|dues|outstanding|qist|kist|jama|ada|pkr|rs|rupees?|la[ck]h?s?|crore)\b|ادائیگی|رقم|روپے|قسط|لاکھ|جمع|ادا/i;
  if (
    /\b(?:deliver\w*|shipp?\w*|dispatch\w*|reach you|arrive\w*)\b/i.test(s) &&
    !/\b(?:will|shall|to)\s+(?:pay|repay|deposit|settle)\b/i.test(s)
  )
    return false;
  return future.test(s) && payment.test(s);
}

// Only accept a complete, recognizable money token, never a fragment of a larger number.
export function supportedMoney(source: string, value: string) {
  const normalized = normalize("amount", value);
  if (normalized !== "0" && problem("amount", normalized)) return false;
  const text = digits(source).toLowerCase();
  const literal = digits(value).toLowerCase().trim();
  if (!literal) return false;
  for (
    let pos = text.indexOf(literal);
    pos >= 0;
    pos = text.indexOf(literal, pos + 1)
  ) {
    const before = text.slice(0, pos),
      after = text.slice(pos + literal.length);
    if (
      /[\d.,?]$|[$€£¥]\s*$|\b(?:usd|eur|gbp|aed|inr)\s*$/i.test(before) ||
      /^\d|^[.,]\d|^\s*\[\?\]|^\s*(?:usd|eur|gbp|aed|inr)\b/i.test(after)
    )
      continue;
    if (
      (/(?:^|\s)\d+[ \t]+$/.test(before) && /^\d/.test(literal)) ||
      /^[ \t]+\d{1,3}\b/.test(after)
    )
      continue;
    if (/^\s*(?:lac|lakh|crore|لاکھ|کروڑ)\b/i.test(after)) continue;
    return true;
  }
  return false;
}
