import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUpRight,
  ArrowLeft,
  ImageUp,
  Link2,
  LoaderCircle,
  LockKeyhole,
  Minus,
  MousePointer2,
  Plus,
  QrCode,
  ScanSearch,
  Settings2,
  X,
} from 'lucide-react';
import { inspectLink, defaultRules, type Rules } from './inspect';
import { readQr } from './qr';
import {
  defaults,
  inExtension,
  readSettings,
  writeSettings,
  type Settings,
  type MenuSelection,
} from './settings';
import { Lens, Mark } from './Illustration';
import { Report, ErrorNote, type Target } from './Report';
import { Preferences } from './Preferences';
import './style.css';

const example: Target = {
  source: 'Example',
  label: 'news.example.org',
  url: 'https://news.example.net/read?article=12&utm_source=email&utm_campaign=weekly',
};
const isMac = /mac/i.test(navigator.platform);
const messageFor = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Please try again.';

async function takeSelection(): Promise<MenuSelection | null> {
  if (!inExtension) return null;
  const { id } = await chrome.windows.getCurrent();
  return await chrome.runtime.sendMessage({ type: 'takeSelection', windowId: id });
}

function Inspector({
  initial,
  selection,
  storageWarning,
}: {
  initial: Settings;
  selection: MenuSelection | null;
  storageWarning: boolean;
}) {
  const [settings, setSettings] = useState(initial);
  const [cannotSave, setCannotSave] = useState(storageWarning);
  const [preferences, showPreferences] = useState(false);
  const [tab, setTab] = useState<'link' | 'qr'>('link');
  const [input, setInput] = useState('');
  const [label, setLabel] = useState('');
  const [compare, setCompare] = useState(false);
  const [stack, setStack] = useState<Target[]>(() =>
    selection ? [{ ...selection, source: 'Page link' }] : [],
  );
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const address = useRef<HTMLInputElement>(null);
  const linkedText = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const target = stack.at(-1);
  const result = useMemo(() => {
    if (!target) return null;
    try {
      return { report: inspectLink(target.url, target.label, settings) };
    } catch (e) {
      return { message: messageFor(e) };
    }
  }, [target, settings]);
  const partial = Object.keys(defaultRules).some((key) => !settings[key as keyof Rules]);

  function update(value: Settings) {
    setSettings(value);
    void writeSettings(value).then(
      () => setCannotSave(false),
      () => setCannotSave(true),
    );
  }
  function reset() {
    setStack([]);
    setInput('');
    setLabel('');
    setCompare(false);
    setError('');
  }
  function closePreferences() {
    showPreferences(false);
    requestAnimationFrame(() => gear.current?.focus({ preventScroll: true }));
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const text = compare && settings.mismatch ? label : '';
    try {
      inspectLink(input, text, settings);
      setError('');
      setStack([{ url: input, label: text, source: 'Pasted link' }]);
      setInput('');
      setLabel('');
      setCompare(false);
    } catch (e) {
      setError(messageFor(e));
      address.current?.focus();
    }
  }
  async function scan(blob: Blob) {
    if (busy) return;
    setTab('qr');
    setBusy(true);
    setError('');
    setDragging(false);
    try {
      const url = await readQr(blob);
      try {
        inspectLink(url, '', settings);
      } catch {
        setError('This QR code doesn’t contain a usable HTTP or HTTPS link. Try another image.');
        return;
      }
      setStack([{ url, label: '', source: 'QR code' }]);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    window.scrollTo(0, 0);
    if (preferences || target) document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    else if (tab === 'link') address.current?.focus({ preventScroll: true });
  }, [preferences, target, tab]);
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (preferences || target || busy) return;
      const image = event.clipboardData?.files[0];
      if (image) {
        event.preventDefault();
        void scan(image);
      } else if (tab === 'qr')
        setError('Paste a screenshot containing a QR code, or choose an image file.');
    }
    function key(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (preferences) {
        event.preventDefault();
        closePreferences();
      } else if (target) {
        event.preventDefault();
        setStack((s) => s.slice(0, -1));
      }
    }
    window.addEventListener('paste', paste);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('paste', paste);
      window.removeEventListener('keydown', key);
    };
  });

  function changeTab(next: 'link' | 'qr') {
    setError('');
    setTab(next);
    if (next === 'qr') requestAnimationFrame(() => chooser.current?.focus({ preventScroll: true }));
  }
  const qr = tab === 'qr';
  return (
    <div
      className="shell"
      onDragOver={(e) => {
        e.preventDefault();
        if (!preferences && !target && !busy && e.dataTransfer.types.includes('Files'))
          setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (preferences || target || busy) return;
        const image = e.dataTransfer.files[0];
        if (image) void scan(image);
        else {
          const url =
            e.dataTransfer
              .getData('text/uri-list')
              .split(/\r?\n/)
              .find((t) => !t.startsWith('#')) || e.dataTransfer.getData('text/plain');
          if (url) {
            changeTab('link');
            setInput(url);
            address.current?.focus();
          }
        }
      }}
    >
      <header>
        <div className="brand">
          <Mark />
          LinkLens
        </div>
        <div className="local">
          <span aria-hidden="true" />
          Local only
        </div>
        <button
          className="icon-btn gear"
          ref={gear}
          aria-label={preferences ? 'Close settings' : 'Settings'}
          title={preferences ? 'Close settings' : 'Settings'}
          disabled={busy}
          onClick={() => (preferences ? closePreferences() : showPreferences(true))}
        >
          {preferences ? <X size={19} /> : <Settings2 size={19} />}
        </button>
      </header>
      <main>
        {cannotSave && (
          <div className="save-notice" role="status">
            Storage is unavailable. Changes apply in this window only.
          </div>
        )}
        {preferences ? (
          <Preferences settings={settings} set={update} close={closePreferences} />
        ) : target && result ? (
          result.report ? (
            <Report
              key={stack.length}
              report={result.report}
              source={target.source}
              partial={partial}
              missingClaim={
                settings.mismatch && (target.source === 'Page link' || Boolean(target.label))
              }
              back={() => setStack((s) => s.slice(0, -1))}
              reset={reset}
              follow={(url) => setStack((s) => [...s, { url, label: '', source: 'Embedded link' }])}
              settings={() => showPreferences(true)}
            />
          ) : (
            <div className="failed">
              <h1 tabIndex={-1}>Can’t inspect this link</h1>
              <ErrorNote message={result.message || 'Check the address.'} />
              <button type="button" className="secondary" onClick={reset}>
                <ArrowLeft size={16} />
                New check
              </button>
            </div>
          )
        ) : (
          <>
            <div className="tabs" role="group" aria-label="Input type">
              <button type="button" disabled={busy} aria-pressed={!qr} onClick={() => changeTab('link')}>
                <Link2 size={17} />
                Link
              </button>
              <button type="button" disabled={busy} aria-pressed={qr} onClick={() => changeTab('qr')}>
                <QrCode size={16} />
                QR code
              </button>
            </div>
            {qr ? (
              <section className="qr view">
                <h1>Scan a QR code</h1>
                <p className="subtitle">Check a screenshot without opening its link.</p>
                <div className={'drop-zone' + (dragging ? ' active' : '')} aria-busy={busy}>
                  <input
                    ref={file}
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    hidden
                    aria-label="QR image"
                    onChange={(e) => {
                      const blob = e.currentTarget.files?.[0];
                      e.currentTarget.value = '';
                      if (blob) void scan(blob);
                    }}
                  />
                  {busy ? (
                    <div className="scanning" role="status">
                      <LoaderCircle size={32} />
                      Reading QR code…
                    </div>
                  ) : (
                    <>
                      <div className="qr-mark">
                        <QrCode size={44} strokeWidth={1.8} />
                      </div>
                      <strong>Drop an image or paste it here</strong>
                      <span>PNG, JPG, GIF or WebP up to 16 MB</span>
                    </>
                  )}
                </div>
                <ErrorNote message={error} />
                <button
                  ref={chooser}
                  disabled={busy}
                  type="button"
                  className="primary"
                  onClick={() => file.current?.click()}
                >
                  <ImageUp size={18} />
                  Choose image
                </button>
              </section>
            ) : (
              <form className="compose view" onSubmit={submit} autoComplete="off">
                <Lens />
                <h1>Inspect a link</h1>
                <p className="subtitle">See where a link points without opening it.</p>
                <div className={'field' + (error ? ' invalid' : '')}>
                  <Link2 size={18} aria-hidden="true" />
                  <input
                    type="text"
                    ref={address}
                    value={input}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    inputMode="url"
                    dir="ltr"
                    aria-label="Web address"
                    aria-invalid={Boolean(error)}
                    placeholder="Paste a link here…"
                    onChange={(e) => {
                      setInput(e.target.value);
                      setError('');
                    }}
                  />
                  {input && (
                    <button
                      className="icon-btn"
                      type="button"
                      aria-label="Clear link"
                      onClick={() => {
                        setInput('');
                        setError('');
                        address.current?.focus();
                      }}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
                {compare && settings.mismatch && (
                  <div className="field">
                    <input
                      aria-label="Displayed link text"
                      autoComplete="off"
                      spellCheck={false}
                      ref={linkedText}
                      type="text"
                      value={label}
                      maxLength={2048}
                      placeholder="Text shown on the link"
                      onChange={(e) => setLabel(e.target.value)}
                    />
                  </div>
                )}
                <ErrorNote message={error} />
                <div className="tools">
                  {settings.mismatch ? (
                    <button
                      className="quiet"
                      type="button"
                      aria-expanded={compare}
                      onClick={() => {
                        setCompare(!compare);
                        if (!compare) requestAnimationFrame(() => linkedText.current?.focus());
                      }}
                    >
                      {compare ? <Minus size={14} /> : <Plus size={14} />}
                      {compare ? 'Remove link text' : 'Compare link text'}
                    </button>
                  ) : (
                    <button className="quiet" type="button" onClick={() => showPreferences(true)}>
                      Checks customized
                    </button>
                  )}
                  <button
                    type="button"
                    className="quiet example"
                    onClick={() => {
                      setError('');
                      setStack([example]);
                    }}
                  >
                    Try example
                    <ArrowUpRight size={14} />
                  </button>
                </div>
                <button className="primary" type="submit">
                  <ScanSearch size={19} />
                  Inspect link
                </button>
              </form>
            )}
            <footer>
              {qr ? (
                <>
                  <LockKeyhole size={15} />
                  Images are processed on this device.
                </>
              ) : inExtension && settings.hover ? (
                <>
                  <MousePointer2 size={16} />
                  <span>
                    Hold <kbd>{isMac ? 'Option' : 'Alt'}</kbd> and hover over a link to preview it.
                  </span>
                </>
              ) : (
                <>
                  <LockKeyhole size={15} />
                  LinkLens keeps no link history.
                </>
              )}
            </footer>
          </>
        )}
      </main>
      {dragging && !qr && (
        <div className="drop-overlay">
          <ImageUp size={30} />
          Drop a QR screenshot
        </div>
      )}
    </div>
  );
}

async function start() {
  document.body.className = inExtension ? 'extension' : 'standalone';
  const [initial, selection] = await Promise.all([
    readSettings().catch(() => null),
    takeSelection().catch(() => null),
  ]);
  createRoot(document.getElementById('root')!).render(
    <Inspector initial={initial ?? defaults} selection={selection} storageWarning={!initial} />,
  );
}
void start();
