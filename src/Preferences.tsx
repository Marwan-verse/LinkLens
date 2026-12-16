import { ArrowLeft, RotateCcw } from 'lucide-react';
import { defaults, inExtension, type Settings } from './settings';

const labels: [keyof Settings, string, string][] = [
  ['hover', 'Alt + hover', 'Preview links on websites. Use Option on Mac.'],
  ['mismatch', 'Domain mismatch', 'Compare a domain in the link text with its target.'],
  ['unicode', 'Lookalike characters', 'Check mixed alphabets and invisible characters.'],
  ['formatting', 'Address formatting', 'Flag short links, unusual hosts, ports and HTTP.'],
  ['embedded', 'Embedded links', 'Look for other web addresses inside the URL.'],
  ['tracking', 'Tracking parameters', 'Identify tracking fields and offer a filtered copy.'],
];
type Props = { settings: Settings; set: (value: Settings) => void; close: () => void };

export function Preferences({ settings, set, close }: Props) {
  return (
    <div className="preferences view">
      <div className="settings-title">
        <button type="button" className="icon-btn" onClick={close} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <h1 tabIndex={-1}>Settings</h1>
        <button
          type="button"
          className="quiet"
          onClick={() => set({ ...defaults })}
          disabled={labels.every(([key]) => settings[key] === defaults[key])}
        >
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
      {labels.map(
        ([key, title, description]) =>
          (key !== 'hover' || inExtension) && (
            <button
              className="switch-row"
              role="switch"
              aria-checked={settings[key]}
              key={key}
              aria-labelledby={key + '-name'}
              aria-describedby={key + '-desc'}
              onClick={() => set({ ...settings, [key]: !settings[key] })}
            >
              <span>
                <strong id={key + '-name'}>{title}</strong>
                <small id={key + '-desc'}>{description}</small>
              </span>
              <span className="switch" aria-hidden="true" />
            </button>
          ),
      )}
      <p className="privacy">
        Only preferences are saved. Link and image checks run on this device. No browsing history is kept
        by LinkLens.
      </p>
    </div>
  );
}
