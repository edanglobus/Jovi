/** The API has one address field: the apt or gate note goes after the street (F1). */
export function addressWithNote(street: string, note: string): string {
  const apt = note.trim();
  return apt === "" ? street.trim() : `${street.trim()} · ${apt}`;
}

/** A town or a street alone: no number before the first comma. Only for a hint: such a place can be right. */
export const lacksStreetNumber = (address: string): boolean => {
  const [start = ""] = address.split(",");
  return start.trim() !== "" && !/\d/.test(start);
};
