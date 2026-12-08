/** An upload in progress (or just finished) for one field of the editor. */
export interface UploadState {
  field: string;
  name: string;
  loaded: number;
  total: number;
  started: number; // Date.now() when sending began
  phase: 'upload' | 'finishing' | 'thumbs' | 'done';
}

const mb = (n: number) => (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0);

function eta(seconds: number) {
  if (!isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `about ${Math.max(1, Math.round(seconds))} s left`;
  const m = Math.round(seconds / 60);
  return `about ${m} min left`;
}

/** Progress bar with MB sent, speed and time left, and Cancel; then a "saved? not yet" reminder. */
export default function UploadPanel({ up, onCancel }: { up: UploadState; onCancel: () => void }) {
  const pct = up.total ? Math.min(100, (up.loaded / up.total) * 100) : 0;
  const secs = (Date.now() - up.started) / 1000;
  const speed = secs > 0.5 ? up.loaded / secs : 0; // bytes per second, averaged since the start
  const left = speed ? (up.total - up.loaded) / speed : Infinity;
  const done = up.phase === 'done';
  const label =
    up.phase === 'upload'
      ? `${mb(up.loaded)} of ${mb(up.total)} MB${speed ? ` · ${mb(speed)} MB/s` : ''}${pct < 100 ? ` · ${eta(left)}` : ''}`
      : up.phase === 'finishing'
        ? 'Putting the parts together…'
        : up.phase === 'thumbs'
          ? 'Making thumbnails…'
          : 'Uploaded. Save to keep it.';
  return (
    <div className={`upload-panel${done ? ' is-done' : ''}`} role="status" aria-live="polite">
      <div className="upload-head">
        <span className="upload-name" title={up.name}>
          {done ? '✓ ' : ''}
          {up.name}
        </span>
        <span className="upload-pct">{done ? '' : `${Math.floor(pct)}%`}</span>
        {!done && (
          <button type="button" className="linkish dim small" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      <div
        className={`upload-bar${up.phase !== 'upload' && !done ? ' is-busy' : ''}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(pct)}
        aria-label={`Uploading ${up.name}`}
      >
        <div style={{ width: `${done ? 100 : pct}%` }} />
      </div>
      <div className="upload-meta small dim">{label}</div>
    </div>
  );
}
