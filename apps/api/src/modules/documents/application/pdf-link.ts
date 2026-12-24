// A short read link to a sent invoice's PDF (B410), signed with the caller's own token, so
// Storage RLS (documents.may_read_invoice) checks it too.
import { INVOICE_PDF_LINK_SECONDS, ok, type Result } from "@jovi/shared";
import { invoiceFileName } from "./invoice-file";
import type {
  InvoiceLinkSigner,
  InvoiceRefusal,
  InvoicesRepo,
  SignedLink,
  SignFailure,
} from "./ports";

/** Storage did not sign: the route logs `storage` and picks the code. */
export interface PdfLinkFailed {
  ok: false;
  storage: SignFailure;
}

export const pdfLink =
  ({ invoices, signer }: { invoices: Pick<InvoicesRepo, "pdf">; signer: InvoiceLinkSigner }) =>
  async (
    userId: string,
    accessToken: string,
    input: Parameters<InvoicesRepo["pdf"]>[1],
  ): Promise<Result<SignedLink, InvoiceRefusal> | PdfLinkFailed> => {
    const file = await invoices.pdf(userId, input);
    if (!file.ok) return file;
    const { number, ...saved } = file.value;
    const signed = await signer.read(
      { ...saved, downloadName: invoiceFileName(number) },
      accessToken,
      INVOICE_PDF_LINK_SECONDS,
    );
    return signed.ok ? ok(signed.link) : { ok: false, storage: signed.failure };
  };
