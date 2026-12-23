// The one line under a field (Input, Textarea): its error, else its hint. Not in the door.
type FieldLineProps = { [Key in "id" | "hint" | "error"]: string | undefined } & {
  /** The request field the error is about, as `data-error`: a form finds its first problem by it. */
  errorPath?: string | undefined;
};

export function FieldLine({ id, hint, error, errorPath }: FieldLineProps) {
  if (error) {
    return (
      <p
        id={id}
        role="alert"
        data-error={errorPath}
        className="m-0 text-caption text-status-danger"
      >
        {error}
      </p>
    );
  }
  return hint ? (
    <p id={id} className="m-0 text-caption font-[400] text-text-tertiary">
      {hint}
    </p>
  ) : null;
}
