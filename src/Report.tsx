import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleX,
  Copy,
  Info,
  ListFilter,
  TriangleAlert,
  Scissors,
  Plus,
} from 'lucide-react';
import { displayText, type Inspection, type Finding } from './inspect';

export type Source = 'Pasted link' | 'Page link' | 'QR code' | 'Example' | 'Embedded link';
export type Target = { url: string; label: string; source: Source };
type Props = {
  report: Inspection;
  source: Source;
  partial: boolean;
  missingClaim: boolean;
  back: () => void;
  reset: () => void;
  follow: (url: string) => void;
  settings: () => void;
};

function CopyButton({ text, clean = false }: { text: string; clean?: boolean }) {
  const [state, set] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => set('idle'), state === 'failed' ? 8000 : 2200);
    return () => clearTimeout(timer);
  }, [state]);
  const fallback = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === 'failed') fallback.current?.select();
  }, [state]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      set('copied');
    } catch {
      set('failed');
    }
  }
  return (
    <div className="copy-block">
      <button
        className={clean ? 'secondary' : 'inline-copy'}
        onClick={copy}
        type="button"
        aria-live="polite"
      >
        {state === 'copied' ? (
          <>
            <Check size={15} />
            Copied
          </>
        ) : clean ? (
          <>
            <Scissors size={15} />
            Copy filtered URL
          </>
        ) : (
          <>
            <Copy size={14} />
            Copy URL
          </>
        )}
      </button>
      {state === 'failed' && (
        <div role="alert" className="manual-copy">
          Copy blocked. Select the address and copy it manually.
          <textarea aria-label="Address to copy" dir="ltr" readOnly ref={fallback} value={text} />
        </div>
      )}
    </div>
  );
}

function Signal({ item }: { item: Finding }) {
  const Icon =
    item.severity === 'warning' ? TriangleAlert : item.severity === 'notice' ? CircleAlert : Info;
  return (
    <div className={'signal ' + item.severity}>
      <Icon size={17} aria-hidden="true" />
      <div>
        <h3>{item.title}</h3>
        <p>{displayText(item.detail)}</p>
      </div>
    </div>
  );
}

export function Report({
  report: r,
  source,
  partial,
  missingClaim,
  back,
  follow,
  reset,
  settings,
}: Props) {
  const warnings = r.findings.some((f) => f.severity === 'warning');
  const attention = r.findings.some((f) => f.severity === 'notice');
  const level = warnings
    ? 'warning'
    : attention
      ? 'notice'
      : r.findings.length || partial
        ? 'info'
        : 'clear';
  const Icon = warnings
    ? TriangleAlert
    : attention
      ? CircleAlert
      : r.findings.length || partial
        ? Info
        : CircleCheck;
  const status = warnings
    ? 'Warning signs'
    : attention
      ? 'Worth reviewing'
      : r.findings.length
        ? 'Tracking detected'
        : partial
          ? 'Limited check'
          : 'No flags found';
  const nested = source === 'Embedded link';
  return (
    <>
      <div className="crumb">
        <button onClick={back}>
          <ArrowLeft size={16} />
          {nested ? 'Back' : 'New check'}
        </button>
        <span>{source}</span>
      </div>
      <div className="report view">
        <section className={'verdict ' + level} aria-label="Inspection result">
          <div className="status">
            <Icon size={17} />
            {status}
          </div>
          <div className="eyebrow">Destination domain</div>
          <h1 className="domain" dir="ltr" tabIndex={-1}>
            {r.domain}
          </h1>
          {r.hostname !== r.domain && (
            <div className="host-row">
              <span>Full host</span>
              <bdi dir="ltr">{r.hostname}</bdi>
            </div>
          )}
          {r.unicodeHostname !== r.hostname && (
            <div className="host-row">
              <span>Unicode</span>
              <bdi dir="ltr">{r.unicodeHostname}</bdi>
            </div>
          )}
          {r.labelHost && (
            <div className="host-row">
              <span>Link text</span>
              <bdi dir="ltr">{r.labelHost}</bdi>
            </div>
          )}
          {missingClaim && !r.labelHost && (
            <p className="no-claim">No domain was available in the link text to compare.</p>
          )}
        </section>
        {partial && (
          <button className="partial" onClick={settings}>
            <ListFilter size={15} />
            Some checks are off
            <ArrowRight size={14} />
          </button>
        )}
        <div className="url-heading">
          <h2>Parsed URL</h2>
          <CopyButton text={r.url} />
        </div>
        <div className="parsed" tabIndex={0} role="region" aria-label="Parsed address" dir="ltr">
          {displayText(r.url)}
        </div>
        {r.findings.length > 0 && (
          <section className="findings" aria-label="Findings">
            {r.findings.map((item) => (
              <div key={item.id} className="finding">
                <Signal item={item} />
                {item.id === 'tracking' && (
                  <div className="extras">
                    <div className="tracking-tags">
                      {r.trackers.slice(0, 12).map((t) => (
                        <code key={t}>{displayText(t)}</code>
                      ))}
                      {r.trackers.length > 12 && <span>+{r.trackers.length - 12} more</span>}
                    </div>
                    <details>
                      <summary>
                        Preview filtered URL
                        <ChevronDown size={14} />
                      </summary>
                      <div dir="ltr" tabIndex={0} className="parsed">
                        {displayText(r.cleanedUrl)}
                      </div>
                    </details>
                    <CopyButton text={r.cleanedUrl} clean />
                  </div>
                )}
                {item.id === 'embedded' && (
                  <div className="extras embedded">
                    {r.embedded.map((url) => (
                      <button key={url} onClick={() => follow(url)}>
                        <span dir="ltr">{displayText(url)}</span>
                        <strong>
                          Inspect <ArrowRight size={14} />
                        </strong>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
        {nested && (
          <button className="secondary restart" onClick={reset}>
            <Plus size={16} />
            New check
          </button>
        )}
        <div className="disclaimer">
          <Info size={15} />
          <p>LinkLens checks the address only. It can’t verify site safety or follow redirects.</p>
        </div>
      </div>
    </>
  );
}

export function ErrorNote({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="error" role="alert">
      <CircleX size={16} />
      <span>{message}</span>
    </div>
  );
}
