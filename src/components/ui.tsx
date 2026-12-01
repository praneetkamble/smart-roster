import { useEffect, useState } from 'react';
import type { InputHTMLAttributes } from 'react';

/** Text input that only commits on blur / Enter, so typing doesn't re-run the scheduler per keystroke. */
export function CommitInput({
  value,
  onCommit,
  validate,
  ...rest
}: { value: string; onCommit: (v: string) => void; validate?: (v: string) => string | null } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setV(value), [value]);
  const commit = () => {
    const t = v.trim();
    if (t === value) return setErr(null);
    const e = !t ? 'Cannot be empty' : validate?.(t) ?? null;
    setErr(e);
    if (e) return;
    onCommit(t);
  };
  return (
    <span className="field">
      <input
        {...rest}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            setV(value);
            setErr(null);
          }
        }}
        aria-invalid={!!err}
      />
      {err && <span className="field-err">{err}</span>}
    </span>
  );
}

/** Whole-number input clamped to [min, max]; blank commits nothing. */
export function IntInput({
  value,
  min = 0,
  max = 99,
  onCommit,
  allowBlank,
  ...rest
}: { value: number | undefined; min?: number; max?: number; onCommit: (v: number | undefined) => void; allowBlank?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'>) {
  const [v, setV] = useState(value === undefined ? '' : String(value));
  useEffect(() => setV(value === undefined ? '' : String(value)), [value]);
  const commit = () => {
    if (v.trim() === '') {
      if (allowBlank) { if (value !== undefined) onCommit(undefined); }
      else setV(value === undefined ? '' : String(value));
      return;
    }
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return setV(value === undefined ? '' : String(value));
    const c = Math.min(max, Math.max(min, n));
    setV(String(c));
    if (c !== value) onCommit(c);
  };
  return (
    <input
      {...rest}
      inputMode="numeric"
      value={v}
      onChange={(e) => setV(e.target.value.replace(/[^0-9-]/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function FormMsg({ msg }: { msg: { kind: 'ok' | 'err'; text: string } | null }) {
  if (!msg) return null;
  return <div className={`form-msg ${msg.kind}`} role={msg.kind === 'err' ? 'alert' : 'status'}>{msg.text}</div>;
}
