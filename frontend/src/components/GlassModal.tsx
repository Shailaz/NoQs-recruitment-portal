import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

interface GlassModalProps {
  open: boolean;
  title: string;
  description?: string;
  tone?: 'primary' | 'danger';
  confirmLabel?: string;
  cancelLabel?: string;
  inputLabel?: string;
  inputPlaceholder?: string;
  inputType?: 'text' | 'url' | 'textarea';
  initialValue?: string;
  inputRequired?: boolean;
  busy?: boolean;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}

export default function GlassModal({
  open,
  title,
  description,
  tone = 'primary',
  confirmLabel = 'Confirm',
  cancelLabel = 'Go Back',
  inputLabel,
  inputPlaceholder,
  inputType = 'text',
  initialValue = '',
  inputRequired = false,
  busy = false,
  children,
  onCancel,
  onConfirm,
}: GlassModalProps) {
  const [value, setValue] = useState(initialValue);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setLocalError('');
    }
  }, [open, initialValue]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (inputLabel && inputRequired && !trimmed) {
      setLocalError(`Please enter ${inputLabel.toLowerCase()}.`);
      return;
    }
    if (inputLabel && inputType === 'url' && trimmed && !/^https?:\/\/\S+$/i.test(trimmed)) {
      setLocalError('Please enter a valid http:// or https:// URL.');
      return;
    }
    setLocalError('');
    onConfirm(trimmed);
  };

  return (
    <div
      className="glass-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className={`glass-modal glass-modal--${tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="glass-modal-title"
      >
        <form onSubmit={handleSubmit} className="stack">
          <div className="row-between">
            <h2 id="glass-modal-title" className="glass-modal__title">
              {title}
            </h2>
            <button
              type="button"
              className="glass-modal__close"
              onClick={onCancel}
              disabled={busy}
              aria-label="Close dialog"
            >
              ×
            </button>
          </div>

          {description && <p className="glass-modal__desc">{description}</p>}

          {children}

          {inputLabel && (
            <div className="field">
              <label htmlFor="glass-modal-input">{inputLabel}</label>
              {inputType === 'textarea' ? (
                <textarea
                  id="glass-modal-input"
                  className="textarea"
                  placeholder={inputPlaceholder}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  disabled={busy}
                  autoFocus
                />
              ) : (
                <input
                  id="glass-modal-input"
                  type={inputType === 'url' ? 'url' : 'text'}
                  className="input"
                  placeholder={inputPlaceholder}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  disabled={busy}
                  autoFocus
                />
              )}
            </div>
          )}

          {localError && <div className="alert alert--error">{localError}</div>}

          <div className="glass-modal__actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onCancel}
              disabled={busy}
            >
              {cancelLabel}
            </button>
            <button
              type="submit"
              className={`btn ${tone === 'danger' ? 'btn--danger' : 'btn--primary'}`}
              disabled={busy}
            >
              {busy ? 'Processing...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
