import type { ReceiptMark, ReceiptPolicy } from "@/lib/halden/types";

/** Status and view-once paths must not confirm a read to any server. */
export function serverReceiptForbidden(caller: string): never {
  throw new Error(`RECEIPT_FORBIDDEN:${caller}`);
}

export function localReceiptDecision(policy: ReceiptPolicy): ReceiptMark {
  return policy === "after-download" ? "local-ack" : "not-sent";
}

export function receiptLabel(mark: ReceiptMark): string {
  return mark === "local-ack" ? "Local ack only · nothing sent" : "Receipt not sent";
}
