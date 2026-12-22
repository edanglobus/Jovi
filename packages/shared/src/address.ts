/** The API has one address field: the apt or gate note goes after the street (F1). */
export function addressWithNote(street: string, note: string): string {
  const apt = note.trim();
  return apt === "" ? street.trim() : `${street.trim()} · ${apt}`;
}
