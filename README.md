![LinkLens. Hold Alt over a link labeled news.example.org and the preview shows that it points to news.example.net.](docs/images/linklens.png)

**LinkLens** shows where a link points without opening it. Check a link on a web page, paste one from a message, or drop in a screenshot of a QR code. The checks run on your device.

**[Download for Chrome](downloads/LinkLens-Chrome.zip?raw=true)** · **[Download the offline app](downloads/LinkLens-Portable.zip?raw=true)** · [Illustrated guide](docs/guide.md) · [How it works](#how-it-works)

## Get started

| If you want to… | Choose | First step |
| --- | --- | --- |
| Preview links while browsing | [Chrome extension](downloads/LinkLens-Chrome.zip?raw=true) | Extract the ZIP, then [load the folder in Chrome](#install-in-chrome). |
| Check a link or QR screenshot without installing anything | [Offline app](downloads/LinkLens-Portable.zip?raw=true) | Extract the ZIP and open `LinkLens.html` in a browser. |

If GitHub opens a file page, choose **Download raw file**. Both downloads include their dependencies. You can also [verify the files](downloads/SHA256SUMS.txt) or [build them yourself](#build-and-test).

### Try a link that looks right at first glance

Open LinkLens and select **Try example**. The text says `news.example.org`. The address points to `news.example.net`. The difference is three letters at the end of the host.

| 1 · Start with a link | 2 · Compare the domains |
| --- | --- |
| <img src="docs/images/inspector.png" alt="The Link tab with the paste field and Try example button" width="365"> | <img src="docs/images/sample.png" alt="The example report flags a domain mismatch and lists the two tracking parameters" width="365"> |
| Paste a web address or use the built-in example. | Read **Destination domain** first, then compare **Full host** with **Link text**. |

## Install in Chrome

1. Extract [LinkLens-Chrome.zip](downloads/LinkLens-Chrome.zip?raw=true) into a folder you can keep. Use desktop Chrome 127 or later.
2. Enter `chrome://extensions` in the address bar. Enable **Developer mode**, then choose **Load unpacked**.

   <img src="docs/images/load.png" width="728" alt="Extensions toolbar with Developer mode enabled and Load unpacked on the left">

3. Select the extracted folder containing `manifest.json`. Check that LinkLens is enabled, then refresh any tabs you already had open.

   <img src="docs/images/installed.png" width="728" alt="LinkLens version 1.0.0 shown as enabled on the extension details page">

4. Hold <kbd>Alt</kbd> and hover over a link. On a Mac, use <kbd>Option</kbd>. You can also focus a link with <kbd>Tab</kbd> and press <kbd>Alt</kbd>. Release the key or press <kbd>Esc</kbd> to dismiss the preview.
5. Right-click a link and choose **Inspect with LinkLens** for the full report. If a site uses its own menu, paste the address into the toolbar popup instead.

The extension runs a small script on HTTP and HTTPS pages to support previews and read the text of a selected link. This is why Chrome may ask for access to websites. The offline app works independently of your tabs. See [Chrome’s unpacked extension instructions](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked).

## Inspect a QR screenshot

Select **QR code**, then choose an image, drop it on the window, or paste it with <kbd>Ctrl</kbd> + <kbd>V</kbd> or <kbd>⌘</kbd> + <kbd>V</kbd>. No camera is required.

| 1 · Choose a screenshot | 2 · Read the decoded address |
| --- | --- |
| <img src="docs/images/qr.png" width="365" alt="The QR code tab accepts dropped and pasted images or a chosen file"> | <img src="docs/images/qr-report.png" width="365" alt="The example QR points to example.org and includes the tracking field utm_source"> |
| Try this [sample QR image](tests/fixtures/link.png). | The **QR code** label shows where the address came from. The site stays unopened. |

## Inspect an address inside another link

A link can include a second address in its query, path, or fragment. Select **Inspect** beside a decoded address to check it separately. Use **Back** to return to the original report.

| Outer address | Embedded address |
| --- | --- |
| <img src="docs/images/outer.png" width="365" alt="A link on go.example.org contains an encoded example.net address"> | <img src="docs/images/inner.png" width="365" alt="The embedded example.net address has its own tracking parameter and a Back button"> |

Finding another address doesn't prove a redirect will happen. LinkLens never follows it. The [illustrated guide](docs/guide.md) also covers lookalike letters, filtered copies, disabled checks and troubleshooting.

## How it works

```mermaid
flowchart TD
  A["Alt + hover or right-click"] --> B["Address and visible link text"]
  C["Pasted address"] --> E["Parse the web address locally"]
  D["QR screenshot"] --> F["Decode image on device"]
  F --> E
  B --> E
  E --> G["Find the domain and compare the label"]
  E --> H["Check spelling, encoding and format"]
  E --> I["Identify nested URLs and tracking fields"]
  G --> J["Show the preview or full report"]
  H --> J
  I --> J
```

- [The page script](src/content.ts) collects a link for a preview or right-click. [The extension worker](src/worker.ts) routes the selected link to the popup.
- [The parser](src/inspect.ts) uses the browser URL parser, a bundled suffix list and Punycode. It compares domain names, checks for unusual formatting, and decodes embedded web addresses.
- [The QR reader](src/qr.ts) scans local image pixels. [The report](src/Report.tsx) displays the result and offers an optional copy with recognized top-level tracking fields removed.

> [!IMPORTANT]
> **No flags found** means the enabled checks found nothing to highlight. LinkLens cannot verify the page, its reputation, or what a server will do after you click. It keeps no inspection history. [Read about privacy and limits](docs/guide.md#what-stays-on-your-device).

## Build and test

Use Node.js 24 and npm. From the project root, run

```sh
npm ci
npm run build
```

Load `dist/LinkLens` in Chrome or open `dist/LinkLens.html`. For a full verification run, install Playwright's Chromium once.

```sh
npx playwright install chromium
npm run verify
```

The [parser tests](tests/inspect.test.ts) cover domains, encodings, tracking fields and bounded nested checks. The [browser tests](tests/browser.mjs) exercise both builds in an isolated profile. The [interaction test](tests/interaction.mjs) uses a real hover preview and toolbar popup. It simulates the native menu selection by dispatching its click event.

To refresh the application screenshots after building, run `node docs/capture.mjs`. The two Chrome settings screenshots are captured separately. Run `npm run package` to refresh both ZIP files and their SHA-256 checksums.
