// Files the browser saves or opens: bytes the API answered, and signed links.

/** Downloads base64 `bytes` as `name`: a Blob and a hidden link. The link leaves the page at once; the URL a moment later. */
export function downloadFile(
  doc: Document,
  file: { name: string; mimeType: string; base64: string },
) {
  const binary = atob(file.base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mimeType }));
  const link = doc.createElement("a");
  link.href = url;
  link.download = file.name;
  link.style.display = "none";
  doc.body.append(link);
  link.click();
  link.remove();
  // Freed after the click has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Opens a signed file link through a hidden link that leaves the page at once (B303). Never shown,
 * kept or logged. `newTab`: for a PDF, which the browser would show in place of the app.
 */
export function downloadLink(doc: Document, url: string, { newTab = false } = {}) {
  const link = doc.createElement("a");
  link.href = url;
  link.download = "";
  link.rel = "noopener";
  if (newTab) link.target = "_blank";
  link.style.display = "none";
  doc.body.append(link);
  link.click();
  link.remove();
}
