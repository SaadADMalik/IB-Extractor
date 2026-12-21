import { intakeText } from "../server/intake";
import { sample, examples, type Fields, type Kind } from "../shared";
import { BadRequestException } from "@nestjs/common";
export const mediaSamples = {
  receipt: {
    file: "deposit.png",
    mime: "image/png",
    text: "Deposit slip · Training sample\nPlot A-133\nPayment date 14 December 2026\nReference DEMO-7281\nMethod Cash\nAmount PKR 125,000\nFICTIONAL DATA / NOT PROOF OF PAYMENT",
  },
  voice: {
    file: "enquiry.wav",
    mime: "audio/wav",
    text: "I am looking for a plot in block C. Sorry, I meant block D. My budget is 7000000 rupees. Please call me.",
  },
};
export function fixture(source: string) {
  const item = (
    kind: Kind,
    summary: string,
    d: Fields,
    evidence = source,
    reference = "",
  ) => ({
    kind,
    summary,
    evidence,
    reference,
    values: Object.entries(d).map(([key, value]) => ({ key, value })),
  });
  if (source === "Please issue a gate pass for my mother.")
    return {
      plot: "",
      issues: [item("serviceRequest", "Gate pass request", {})],
    };
  if (source === "Please look into this for me.")
    return { plot: "", issues: [] };
  if (source === "Invoice 5432 Acme Ltd Total USD 30.92")
    return {
      plot: "",
      issues: [
        item("invoice", "Review", {
          vendor: "Acme Ltd",
          invoiceNo: "5432",
          printedTotal: "USD 30.92",
        }),
      ],
    };
  if (source === "Paid PKR 5000, transaction reference TX-8301")
    return {
      plot: "",
      issues: [
        item("payment", "Payment", { amount: "5000" }, source, "TX-8301"),
      ],
    };
  if (source === mediaSamples.receipt.text)
    return {
      plot: "A-133",
      issues: [
        item(
          "payment",
          "Verify reported cash deposit",
          { amount: "PKR 125,000", method: "Cash", date: "14 December 2026" },
          "Amount PKR 125,000",
          "DEMO-7281",
        ),
      ],
    };
  if (source === mediaSamples.voice.text)
    return {
      plot: "",
      issues: [
        item(
          "lead",
          "Block D plot enquiry",
          { block: "block D", max: "7000000" },
          "I meant block D",
        ),
      ],
    };
  if (source === sample)
    return {
      plot: "A-133",
      issues: [
        item(
          "fee",
          "Late fee disputed for 5 December installment",
          { date: "5 Dec" },
          "5 Dec ko installment jama karwa di thi phir bhi late fee lagi hai",
        ),
        item(
          "light",
          "Streetlight out for one week",
          { duration: "1 hafte" },
          "gali ki street light 1 hafte se band hai",
        ),
      ],
    };
  const plot = source.match(/^[A-Z]-\d+/)?.[0] || "";
  if (source === examples.Booking || source === examples["Unavailable plot"])
    return {
      plot,
      issues: [
        item("booking", "5 marla booking request", {
          client: "Sara Malik",
          phone: "0300-0000001",
          size: "5 marla",
          price: "44 lac",
          token: "3 lac",
          method: "cash",
          months: "3 saal",
          dealer: "Rehmat Estate",
        }),
      ],
    };
  if (source === examples.Promise)
    return {
      plot,
      issues: [
        item(
          "promise",
          "Payment promise for 25 December, remainder in January",
          { owner: "Zubair Ahmed", date: "25 Dec", amount: "1 lakh" },
        ),
      ],
    };
  if (source === examples["New lead"])
    return {
      plot,
      issues: [
        item("lead", "10 marla enquiry in Block D", {
          block: "Block D",
          size: "10 marla",
          min: "75",
          max: "80 lac",
        }),
      ],
    };
  if (source === examples.Possession)
    return {
      plot,
      issues: [
        item("transfer", "Possession request", {
          owner: "Ali Raza",
          request: "possession",
        }),
      ],
    };
  if (source === examples.Transfer)
    return {
      plot,
      issues: [
        item("transfer", "Ownership transfer", {
          owner: "Zubair Ahmed",
          request: "transfer",
          buyer: "Sara Malik",
        }),
      ],
    };
  if (source === examples.Payment || source === intakeText(examples.Payment))
    return {
      plot,
      issues: [
        item(
          "payment",
          "Verify reported deposit",
          { amount: "2 lac", method: "bank transfer" },
          "paid 2 lac by bank transfer. Ref ET-8902",
          "ET-8902",
        ),
      ],
    };
  if (source === examples.Complaint)
    return {
      plot,
      issues: [
        item("light", "Water leak on main road", {
          location: "main road",
          duration: "since Monday",
        }),
      ],
    };
  throw new BadRequestException("Sample text changed. Use live analysis.");
}
