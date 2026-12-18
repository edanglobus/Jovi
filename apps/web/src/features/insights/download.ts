// Saves bytes the API answered as a file: a Blob, a hidden link clicked, then the URL freed.
// Bytes, not a signed link, until exports move to Storage (B27).

/** Downloads base64 `bytes` as `name`. The link leaves the page at once; the URL a moment later. */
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
