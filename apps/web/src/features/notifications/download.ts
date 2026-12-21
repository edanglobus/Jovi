// Opens a signed file link through a hidden link (B303). The link is never shown, kept or logged.

/** Starts the download of `url`; the link leaves the page at once. */
export function downloadLink(doc: Document, url: string) {
  const link = doc.createElement("a");
  link.href = url;
  link.download = "";
  link.rel = "noopener";
  link.style.display = "none";
  doc.body.append(link);
  link.click();
  link.remove();
}
