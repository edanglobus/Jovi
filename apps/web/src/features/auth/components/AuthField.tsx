// One labeled field of the bare auth and setup pages, with its helper and its own error line.
import { type TextKey, t } from "../../../i18n";
import { authStyles } from "./styles";

interface AuthFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type: "text" | "password" | "email" | "tel";
  autoComplete: string;
  /** A short note under the field (hidden while its error shows). */
  helper?: string;
  error?: TextKey | null;
}

export function AuthField(props: AuthFieldProps) {
  const { error = null } = props;
  return (
    <>
      <label htmlFor={props.id} style={authStyles.label}>
        {props.label}
      </label>
      <div style={error ? { ...authStyles.field, ...authStyles.fieldError } : authStyles.field}>
        <input
          id={props.id}
          type={props.type}
          autoComplete={props.autoComplete}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          aria-invalid={error !== null}
          style={authStyles.input}
        />
      </div>
      {error ? <ErrorLine error={error} /> : null}
      {props.helper && !error ? <p style={authStyles.note}>{props.helper}</p> : null}
    </>
  );
}

/** A line read out at once (role alert). */
export function ErrorLine({ error }: { error: TextKey | null }) {
  return error ? (
    <p role="alert" style={authStyles.error}>
      {t(error)}
    </p>
  ) : null;
}
