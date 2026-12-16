# Using LinkLens

[Downloads and installation](../README.md#get-started) · [Reading a report](#read-the-address) · [QR screenshots](#scan-a-screenshot) · [Privacy](#what-stays-on-your-device) · [Troubleshooting](#troubleshooting)

## Choose where to check a link

Use the **extension** when the link is on a web page. Hold <kbd>Alt</kbd> over the link for a preview, or right-click and choose **Inspect with LinkLens**. The report can compare the text you saw with the address behind it.

Use the **offline app** when you're working from a message, a document, or a screenshot. Extract [the portable ZIP](../downloads/LinkLens-Portable.zip?raw=true) and open `LinkLens.html`. It works without installing the extension. Keep the HTML file anywhere convenient.

<p align="center"><img src="images/portable.png" width="510" alt="The standalone LinkLens file open in a browser with Link and QR code tabs"></p>

## Read the address

Suppose a message displays `news.example.org`. You copy the link address and get `https://news.example.net/read`.

1. Paste the copied address into **Link**.
2. Select **Compare link text** and enter `news.example.org`.
3. Press **Inspect link** or <kbd>Enter</kbd>. Look at the destination domain before reading the rest of the address.

| What you entered | What LinkLens found |
| --- | --- |
| <img src="images/compare.png" width="365" alt="Manual inspection with the .net target above the .org label"> | <img src="images/mismatch.png" width="365" alt="A warning explains that the label and destination domain differ"> |

| Report field | Meaning in this example |
| --- | --- |
| **Destination domain** | `example.net` is the registrable domain identified using bundled suffix data. If a registrable domain can't be identified, LinkLens shows the host. |
| **Full host** | `news.example.net` includes the subdomain. It appears when the host differs from the destination domain. |
| **Link text** | `news.example.org` comes from the displayed label. Generic wording such as “read more” supplies no domain to compare. |
| **Parsed URL** | `https://news.example.net/read` is the browser's normalized address. A bare domain is interpreted as HTTPS. |

A mismatch is a reason to double-check the source. It can also happen with mailing lists and link wrappers. If the address is unexpected, verify it independently before following it.

## Know what a warning means

| Mixed writing systems | No flags found |
| --- | --- |
| <img src="images/scripts.png" width="365" alt="A mixed-script host shown in ASCII and Unicode, with a warning about similar letters"> | <img src="images/clear.png" width="365" alt="A normal example.org address with no findings, plus a reminder about the limits of URL checks"> |
| The first letter of the subdomain is a Cyrillic character that resembles a Latin “a”. Compare the encoded and displayed forms. | The enabled checks found no recognized issue in this address. The page itself has not been checked. |

The spelling checks recognize some combinations of Latin, Greek and Cyrillic letters, hidden characters and internationalized hostnames. A multilingual name can be legitimate. Other notices cover HTTP, numeric hosts, unusual ports and some link shorteners. A shortened address can hide a destination that only the server knows.

## Remove tracking fields from a copy

Try pasting the following example.

```text
https://news.example.net/read?article=12&utm_source=email&utm_campaign=weekly
```

Open **Preview filtered URL**. The article number stays in the address, while the two recognized campaign fields disappear. **Copy filtered URL** copies that preview. **Copy URL** copies the parsed version with the tracking fields still present.

<p align="center"><img src="images/filter.png" width="396" alt="Expanded filtered URL showing article=12 retained and both UTM fields removed"></p>

The filter recognizes common top-level fields, including `utm_*`, `gclid` and `fbclid`. Other fields may still contain private information. Check the preview before sharing. Removing fields can invalidate signed links. To check a URL inside another address, [inspect it separately](../README.md#inspect-an-address-inside-another-link).

## Scan a screenshot

Choose **QR code** and paste or drop an image into LinkLens. You can also use **Choose image**. Try the [sample QR](../tests/fixtures/link.png) or a [4K screenshot with a small QR code](../tests/fixtures/screenshot.png).

| A web link | Other QR content |
| --- | --- |
| <img src="images/qr-report.png" width="365" alt="The example.org link read from the sample QR image"> | <img src="images/qr-text.png" width="365" alt="LinkLens explains that a text-only QR code has no usable web address and offers Choose image again"> |
| The first sample contains `https://example.org/article?utm_source=qr`. You can inspect and filter it like any pasted URL. | A text note, Wi-Fi code or other non-web payload won't produce a link report. Choose a different image. |

Use one QR code per image, with a little blank space on all sides. For a small or blurry code, crop closer to it. Supported images are PNG, JPEG, GIF and WebP, up to 16 MB and 32 megapixels, with a maximum side of 16,384 pixels.

## Customize checks

Open the sliders button in the top right. Each change applies immediately. **Reset** restores all checks and, in the extension, Alt previews.

| Choose a rule | Review the consequences |
| --- | --- |
| <img src="images/settings.png" width="365" alt="Settings with Tracking parameters switched off and the other checks enabled"> | <img src="images/partial.png" width="365" alt="Limited check on the sample tracking URL with a shortcut back to settings"> |
| Turn off **Tracking parameters** to reproduce this example. | LinkLens leaves the campaign field in the URL and reports a limited check. Select **Some checks are off** to change the settings. |

## What stays on your device

- **Saved data.** Only preferences are stored. The extension and portable app have independent settings. Local file storage depends on the browser.
- **Page access.** The page script runs in HTTP and HTTPS documents and matching frames. It reads a link for an Alt preview or a right-click. It holds the right-click address and visible label in memory for up to 45 seconds. The worker's one-time handoff to the popup expires after 15 seconds.
- **Network.** The inspector has no reputation service, analytics or remote dependencies. It parses the supplied address without visiting it or following redirects. The site hosting the original link can still run its own code.
- **Images and clipboard.** Screenshots are decoded locally. You choose when to paste or copy. No background clipboard reader or camera is used. A direct username and password before the host are removed from the parsed address, but paths and query strings can still contain private values.
- **Limits.** Inputs can contain up to 16,384 characters. The label parser examines up to 2,048 characters and the first 32 words. Nested inspection is bounded at 128 candidates, six results and three levels.

## Troubleshooting

| What happened | What to try |
| --- | --- |
| Chrome can't find the manifest | Extract the Chrome ZIP and select the folder that directly contains `manifest.json`. If you built from source, choose `dist/LinkLens`. |
| No Alt preview appears | Refresh the page, check the extension's site access and enable **Alt + hover**. Use **Option** on a Mac. Browser settings pages and some sites restrict extension access. |
| The site replaces the right-click menu | Use the toolbar or the portable file. Paste the link address and enter the visible text separately. |
| Copying is blocked | LinkLens shows a selectable address. Copy it manually. |
| The QR scanner finds nothing | Crop around one code without cutting off its margin. Try a sharper screenshot. |
| The domain looks correct but the link still seems unexpected | LinkLens can't verify the sender, the site or the final destination. Use an independently known route to the service. |

[Back to the project](../README.md) · [Build and test](../README.md#build-and-test)
