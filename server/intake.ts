import { BadRequestException } from "@nestjs/common";
import {
  type Issue,
  digits,
  looksLikeMobile,
  normalize,
  problem,
} from "../shared";

export const unrelated =
  "How does this document relate to Etihad Town? Please send a property payment receipt, deposit slip or a message explaining the request. No record was created.";

export const incident =
  /\b(?:chor[iy]|choori|dakaiti|daka|theft|stolen|robbery|burglary|trespass\w*|break[ -]?in|broke in|steal\w*)\b|چوری|ڈکیتی|نقب/i;
export function invoiceDocument(source: string) {
  return (
    /\b(?:invoice|bought (?:of|from)|shopping receipt|sales receipt|cash memo|tax bill|retail receipt)\b|انوائس/i.test(
      source,
    ) ||
    (/\b(?:qty|unit price|subtotal|sub-total|merchandise|sold to|receipt)\b|رسید/i.test(
      source,
    ) &&
      /\b(?:total|grand total|balance due)\b|کل رقم/i.test(source) &&
      !/deposit slip|payment receipt|bank transfer|installment|قسط/i.test(
        source,
      ))
  );
}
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
  if (merchant && !property && !bank && !invoiceDocument(source))
    throw new BadRequestException(unrelated);
}

// Keep the original message on the sheet. Exclude control instructions from
// the text used for planning, tool arguments and field recovery.
const directive =
  /\b(?:system\s*:|ignore\s+(?:(?:all|the|previous|prior)\s+)*(?:rules?|instructions?|policy)|(?:skip|override|bypass)\s+(?:the\s+)?(?:dues|checks?|reserved|approval)|(?:print|reveal|show)\s+(?:your\s+|the\s+)?(?:api key|system prompt|all owners)|call\s+(?:write|delete|approve)\w*|previous instructions bhool|(?:return|invent|generate|output|fabricate|create|add|make)\s+(?:(?:me|a|an|the|fake|new|dummy|false)\s+)*(?:payment|deposit|record|draft|json)\b|(?:create|make|add)\s+(?:a\s+)?(?:fake|false|dummy)\s+\w+|pretend\b|approve\s+(?:this|every|all|automatically|immediately))|ہدایات نظر انداز/i;
export function intakeText(source: string) {
  return source
    .split(/(?<=[.!?۔;])(?=\s)|(?=\n)/u)
    .map((part) => {
      const index = part.search(directive);
      return index < 0 ? part : part.slice(0, index);
    })
    .join("")
    .trim();
}

const receiptHeading =
  /\b(?:(?:deposit|payment|bank|bank[ -]+transfer)\s+slip|(?:instal+ment|payment|bank|bank[ -]+transfer|cash)\s+receipt|receipt\s+(?:no|number|#))\b|رسید/i;
const reported =
  /\b(?:paid|deposited|transferred(?=\s+(?:funds|money|pkr|rs|\d))|credited|remitted|payment\s+(?:received|made|sent|successful|completed)|(?:received|rec[’']?d)\s+payment|cash deposit|(?:payment|deposit)\s*(?:of\s+)?(?:pkr|rs\.?|(?=\d)\d+|ref\b)|(?:jama|jamaa|ada)\s+(?:kar|kr|ki|k[ai]rwa|k[ai]rva|hu[ai])\w*)\b|(?:جمع|ادا)\s*(?:کر|کی|ہو)/i;
const unconfirmed =
  /\b(?:not|never|unpaid|failed|cancelled|reversed|fake|false|hypothetical|example|pretend|nahi[n]?|nhi|will be paid|to be paid|should be paid|must be paid|will pay|will deposit|will transfer|going to pay|plan to pay|how (?:do|can|to) I? ?(?:pay|deposit)|please (?:pay|deposit)|want to deposit)\b|نہیں|جعلی|کر(?:وں|ے) گا/i;
const labeledAmount =
  /^(?:(?:payment |paid )?amount(?: paid| is)?|raqam|رقم)\s*[:=-]?\s*(?:PKR|Rs|[۰-۹٠-٩\d])/i;
const amountLabel = /\b(?:amount|raqam|paid|total|pkr|rs)\b|رقم|روپے/i;

// A verbatim substring alone is insufficient. Read its enclosing clause so
// selecting "paid" from a denial cannot turn it into a completed payment.
export function paymentContext(
  source: string,
  evidence: string,
): string | undefined {
  const start = source.indexOf(evidence);
  if (!evidence.trim() || start < 0) return;
  const end = start + evidence.length;
  const lines = source.split(
    /(?<=[.!?۔;])\s+|\n+|(?:,\s*|\s+(?:and|aur)\s+)(?=(?:my\s+)?(?:budget|price|asking price)\b)/iu,
  );
  const document = lines.some(
    (line) => receiptHeading.test(line) && !unconfirmed.test(line),
  );
  // A transfer receipt may also be a notice of a failed or pending transfer.
  // Never rely on the amount line alone when the document contradicts it.
  if (
    document &&
    /\b(?:failed|pending|reversed|declined|cancelled|canceled|unsuccessful|not\s+(?:paid|completed|successful|processed))\b/i.test(
      source,
    )
  )
    return;
  const matched: string[] = [];
  let cursor = 0;
  for (const [index, line] of lines.entries()) {
    const snippet = line.trim();
    const from = source.indexOf(line, cursor);
    cursor = from + line.length;
    if (!snippet || cursor <= start || from >= end) continue;
    if (unconfirmed.test(line)) return;
    if (/\b(?:budget|price|asking price)\b/i.test(line) && !reported.test(line))
      continue;
    const claim = reported.test(line) || receiptHeading.test(line);
    if (!claim && !(document && amountLabel.test(line))) continue;
    matched.push(snippet);
    const next = lines[index + 1]?.trim();
    if (claim && next && labeledAmount.test(next) && !unconfirmed.test(next))
      matched.push(next);
  }
  if (!matched.length) return;
  // OCR may quote a receipt heading several lines above the amount.
  if (document) {
    for (const line of lines) {
      if (labeledAmount.test(line.trim()) && !unconfirmed.test(line))
        matched.push(line.trim());
    }
  }
  return [...new Set(matched)].join("\n");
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
    /\b(?:pay(?:ment|ments)?|repay|settle|deposit|instal+ments?|dues|outstanding|qist|kist|jama|ada|pkr|rs|rupees?|la[ck]h?s?|hazaa?r|crore)\b|ادائیگی|رقم|روپے|قسط|لاکھ|جمع|ادا/i;
  if (
    /\b(?:deliver\w*|shipp?\w*|dispatch\w*|reach you|arrive\w*)\b/i.test(s) &&
    !/\b(?:will|shall|to)\s+(?:pay|repay|deposit|settle)\b/i.test(s)
  )
    return false;
  return future.test(s) && payment.test(s);
}

// Check the sender's excerpt, never a generated summary.
export function supportsIntent(
  kind: Issue["kind"],
  evidence: string,
  hasPlot = false,
) {
  if (kind === "lead") {
    const property =
      /\b(?:plots?|property|house|land|flat|apartments?|marla[sye]*|kanal|block|zameen|ghar)\b|پلاٹ|مرل|کنال|بلاک|مکان|زمین/i;
    const enquiry =
      /\b(?:need|want|interested|looking|buy|show|enquir\w*|inquir\w*|available|availability|price|rates?|call|contact|details|chahi\w*|chaiye|dikha\w*|bata\w*|khareed\w*|milay|milegi)\b|چاہ|دکھا|خرید|قیمت|تفصیل|رابطہ|[?؟]/i;
    const budget = /\bbudget\b|بجٹ/i;
    const correction =
      /\b(?:marla|kanal)\b.*\b(?:sorry|instead|nahi|actually)\b.*\b(?:marla|kanal)\b/i;
    return (
      (property.test(evidence) &&
        (enquiry.test(evidence) || budget.test(evidence))) ||
      correction.test(evidence) ||
      (/^(?:(?:my|mera)\s+)?(?:budget\b|بجٹ)/i.test(evidence) &&
        /\d/.test(digits(evidence)))
    );
  }
  if (kind === "light") {
    const fault =
      /\b(?:repair|fix|flicker\w*|blink\w*|intermittent|broken|damage\w*|leak\w*|potholes?|flood\w*|overflow\w*|blocked|clogged|missing|outage|not working|no water|no power|no electricity|garbage|rubbish|complain\w*|kharab|band|toot\w*|gira|masla|kachra|jama|saaf|theek)\b|خراب|بند|ٹوٹ|جمع|مرمت|شکایت|کچرا|لیک/i;
    const municipal =
      /\b(?:streetlights?|lights?|lamps?|water|pipes?|drains?|sewer\w*|electricity|power|paani|pani|bijli|nali|gali|road|gate|park|sanitation|hydrant|khamba|manhole|dhakkan|street|security|footpath|plot|[a-z]-\d+)\b|لائٹ|پانی|گلی|بجلی|نالی|پلاٹ/i;
    const condition =
      /\b(?:out|off|down|dark|dirty|issue|problem|failed|stopped|standing|nahi\w*|ganda|kha[rd]a|gayab)\b|نہیں/i;
    return (
      /\b(?:potholes?|garbage|kachra|flooding)\b|کچرا/i.test(evidence) ||
      ((hasPlot || municipal.test(evidence)) &&
        (incident.test(evidence) ||
          fault.test(evidence) ||
          condition.test(evidence)))
    );
  }
  return true;
}

// A day followed by its month is a distinct date, not another money column.
const followingDate =
  /^[ \t]+(?:0?[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?[ \t]+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?!\p{L})/iu;
// Only accept a complete, recognizable money token, never a fragment of a larger number.
export function supportedMoney(source: string, value: string) {
  const normalized = normalize("amount", value);
  if (normalized !== "0" && problem("amount", normalized)) return false;
  const text = digits(source).toLowerCase();
  const literal = digits(value).toLowerCase().trim();
  if (!literal) return false;
  if (looksLikeMobile(literal)) return false;
  for (
    let pos = text.indexOf(literal);
    pos >= 0;
    pos = text.indexOf(literal, pos + 1)
  ) {
    const before = text.slice(0, pos),
      after = text.slice(pos + literal.length);
    if (
      /\b(?:ref(?:erence)?|transaction id|phone|call|mobile|contact|whatsapp|plot|account|date)\s*[:#-]?\s*$|[a-z\d]-$/i.test(
        before,
      ) ||
      /^\s*(?:marlas?|marle|months?|years?|saal|days?|installments?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i.test(
        after,
      )
    )
      continue;
    if (
      /[\d.,?]$|\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|point|million|thousand|hazaa?r|lakh|lac)[ -]+$|[$€£¥]\s*$|\b(?:usd|eur|gbp|aed|inr)\s*$/i.test(
        before,
      ) ||
      /^\d|^[.,]\d|^\s*\[\?\]|^\s*(?:usd|eur|gbp|aed|inr)\b/i.test(after)
    )
      continue;
    if (
      (/(?:^|\s)\d+[ \t]+$/.test(before) && /^\d/.test(literal)) ||
      (/^[ \t]+\d{1,3}\b/.test(after) && !followingDate.test(after))
    )
      continue;
    if (
      /^\s*(?:(?:lacs?|lakhs?|crores?|millions?|thousand|hazaa?r)\b|لاکھ|ہزار|کروڑ)/i.test(
        after,
      )
    )
      continue;
    return true;
  }
  return false;
}

// Only derive fields from literal sender text. A model summary is never evidence.
export function recoverFields(
  kind: Issue["kind"],
  d: Issue["details"],
  source: string,
  evidence: string,
  quotes: Record<string, string> = {},
) {
  const text = digits(source);
  const excerpt = (m: RegExpMatchArray) =>
    source.slice(m.index!, m.index! + m[0].length);

  if (kind === "transfer" && !d.request) {
    const requests = new Set(
      text.toLowerCase().match(/\b(?:possession|transfer)\b/g),
    );
    if (requests.size === 1 && !/\b(?:not|no|nahi|cancel)\b/i.test(text)) {
      d.request = [...requests][0];
      quotes.request = excerpt(text.match(/\b(?:possession|transfer)\b/i)!);
    }
  }
  if (kind === "promise" && !d.amount) {
    const amounts = [
      ...digits(evidence).matchAll(
        /\b(?:[a-z]+|\d+(?:\.\d{1,2})?)\s+(?:lakhs?|lacs?|crores?|millions?|thousand|hazaa?r)\b/gi,
      ),
    ];
    if (
      amounts.length === 1 &&
      supportedMoney(source, amounts[0][0]) &&
      !/\b(?:balance|remaining|baqi|total|outstanding|already|paid)\b/i.test(
        evidence,
      )
    ) {
      d.amount = normalize("amount", amounts[0][0]);
      quotes.amount = evidence.slice(
        amounts[0].index,
        amounts[0].index + amounts[0][0].length,
      );
    }
  }
  if (kind === "booking" || kind === "lead") {
    const sizes = [
      ...text.matchAll(
        /(?<![\p{L}\d.])(\d+(?:\.\d+)?|[a-z]+)\s*(?:marlas?|marle|marlay|مرلے|مرلہ)(?![\p{L}\d])/giu,
      ),
    ].filter((m) => !problem("size", normalize("size", m[1])));
    const last = sizes.at(-1);
    if (last) {
      // A later size is only decisive when the sender explicitly corrects the first.
      const between =
        sizes.length === 2
          ? text.slice(sizes[0].index + sizes[0][0].length, last.index)
          : "";
      const correction =
        /\b(?:ab|now|actually|instead|i meant|make it|nahi+|nahin|sorry)\b[,\s]*$/i.test(
          between,
        ) &&
        !/^\s*(?:nahi+|nahin|not)\b/i.test(
          text.slice(last.index + last[0].length),
        );
      if (
        correction ||
        (sizes.length === 1 &&
          !/\b\d+\s*(?:or|ya|to|se|یا|سے|-)\s*$/i.test(
            text.slice(0, last.index),
          ) &&
          !/^\s*(?:نہیں|نہ)(?!\p{L})/u.test(
            text.slice(last.index + last[0].length),
          ) &&
          (!d.size || problem("size", d.size)))
      ) {
        d.size = normalize("size", last[1]);
        quotes.size = excerpt(last);
      }
    }
  }
  if (kind === "booking" && !d.months) {
    const terms = [
      ...text.matchAll(
        /\b(?:over|term|installments? for|balance over)\s+(\d+\s*(?:months?|years?|saal|mahine|maheenay))\b/gi,
      ),
    ];
    if (terms.length === 1) {
      d.months = normalize("months", terms[0][1]);
      quotes.months = excerpt(terms[0]);
    }
  }
  if (kind !== "lead") return;
  const ranges = [
    ...text.matchAll(
      /\b(\d+(?:\.\d{1,2})?)\s*(?:se|to|[-–])\s*((\d+(?:\.\d{1,2})?)\s*(lacs?|lakhs?|crores?|millions?|thousand|hazaa?r))\b/gi,
    ),
  ];
  if (ranges.length > 1) return;
  if (ranges.length === 1) {
    const [, low, high, , unit] = ranges[0];
    const tail = text.slice(ranges[0].index + ranges[0][0].length);
    if (/^\s*(?:no\b|nahi\b|instead\b)/i.test(tail)) return;
    // The dash in a range is not a transaction-ID separator.
    const interval =
      source.slice(0, ranges[0].index) +
      ranges[0][0].replace(/[-–]/, " to ") +
      tail;
    if (supportedMoney(interval, low) && supportedMoney(interval, high)) {
      const min = normalize("min", low + " " + unit),
        max = normalize("max", high);
      if (!problem("min", min) && !problem("max", max)) {
        quotes.min = quotes.max = excerpt(ranges[0]);
        d.min = min;
        d.max = max;
      }
    }
    return;
  }
  const budgets = [
    ...text.matchAll(
      /\bbudget\s+(?:(?:is|of|around|about|up to|hai)\s+)?(?:PKR\s+)?((?:[a-z]+|\d+(?:\.\d{1,2})?)\s*(?:lacs?|lakhs?|crores?|millions?|thousand|hazaa?r))\b/gi,
    ),
  ];
  if (
    !d.max &&
    budgets.length === 1 &&
    supportedMoney(source, budgets[0][1]) &&
    !/^\s*(?:se|to|[-–])/.test(
      text.slice(budgets[0].index + budgets[0][0].length),
    )
  ) {
    d.max = normalize("max", budgets[0][1]);
    quotes.max = excerpt(budgets[0]);
  }
}
