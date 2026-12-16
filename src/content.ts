// This script runs in Chrome's isolated world. Only an explicit Alt gesture
// sends a link to the worker. A right-click label stays here until requested.
(() => {
  type Link = HTMLAnchorElement | HTMLAreaElement | SVGAElement;
  type Summary = {
    hostname: string;
    domain: string;
    titles: string[];
    level: 'warning' | 'notice' | 'clear';
  };
  type Response = Summary | { error: string } | { disabled: true };
  const maxLength = 16_384;

  function linkFrom(event: Event): Link | undefined {
    return event
      .composedPath()
      .find(
        (node): node is Link =>
          (node instanceof HTMLAnchorElement ||
            node instanceof HTMLAreaElement ||
            node instanceof SVGAElement) &&
          node.hasAttribute('href'),
      );
  }

  function href(link: Link): string {
    if (!(link instanceof SVGAElement)) return link.href;
    try {
      return new URL(link.href.baseVal, link.baseURI).href;
    } catch {
      return link.href.baseVal;
    }
  }

  function visibleLabel(link: Link): string {
    const text = link instanceof SVGAElement ? link.textContent : link.innerText;
    return (text ?? '').trim().slice(0, 2_048);
  }

  let clicked: { url: string; label: string } | undefined;
  let expiry: number | undefined;
  function forgetClick() {
    clicked = undefined;
    window.clearTimeout(expiry);
  }
  window.addEventListener(
    'contextmenu',
    (event) => {
      if (!event.isTrusted) return;
      forgetClick();
      const link = linkFrom(event);
      if (!link) return;
      const url = href(link);
      if (url.length > maxLength) return;
      clicked = { url, label: visibleLabel(link) };
      expiry = window.setTimeout(forgetClick, 45_000);
    },
    true,
  );
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type !== 'label') return;
    reply({ label: clicked && clicked.url === message.url ? clicked.label : '' });
    forgetClick();
  });

  const styles = `
    :host {
      all: initial !important; position: fixed !important; display: block !important;
      pointer-events: none !important; z-index: 2147483647 !important;
      width: min(298px, calc(100vw - 16px)) !important; direction: ltr !important;
    }
    * { box-sizing: border-box; pointer-events: none; }
    section {
      background: #fbfaf6; color: #1b211e; font: 13px/1.42 "Segoe UI", sans-serif;
      border: 1px solid #1b211e24; border-radius: 12px; overflow: hidden;
      max-height: calc(100vh - 16px); overflow-wrap: anywhere;
      box-shadow: 0 8px 26px #14191924, 0 1px 5px #14191912;
    }
    header { display: flex; align-items: center; gap: 7px; padding: 13px 15px 0; }
    svg { flex: none; width: 21px; height: 21px; background: #ff642d; border-radius: 26%; }
    strong { font-size: 15px; letter-spacing: -.5px; }
    span { margin-left: auto; font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 20px; }
    .warning { color: #972e10; background: #ffe4d8; }
    .notice { color: #80420c; background: #ffedc9; }
    .clear { color: #215744; background: #dcf1e7; }
    main { padding: 12px 15px; }
    b, code { display: block; font-family: Consolas, monospace; unicode-bidi: isolate; }
    b { font-size: 18px; letter-spacing: -.55px; }
    code { color: #525c57; font-size: 12px; }
    div { margin-top: 5px; font-weight: 500; }
    footer { border-top: 1px solid #1b211e1a; padding: 8px 15px; color: #525c57; font-size: 12px; }
  `;

  function element(tag: string, text?: string) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function mark() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 128 128');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M56 40H40a24 24 0 0 0 0 48h16M72 40h16a24 24 0 0 1 0 48H72M44 64h40');
    path.setAttribute('transform', 'rotate(-45 64 64)');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#181d1b');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-width', '12.5');
    svg.append(path);
    return svg;
  }

  function render(link: Link, result: Summary | { error: string }) {
    const host = element('div');
    host.setAttribute('data-linklens-preview', '');
    const root = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(styles);
    root.adoptedStyleSheets = [sheet];
    const panel = element('section');
    panel.setAttribute('role', 'status');
    const header = element('header');
    const body = element('main');
    const level = 'error' in result ? 'warning' : result.level;
    const status = element(
      'span',
      'error' in result
        ? 'Unavailable'
        : { warning: 'Caution', notice: 'Review', clear: 'No flags' }[level],
    );
    status.className = level;
    header.append(mark(), element('strong', 'LinkLens'), status);
    if ('error' in result) {
      body.textContent = result.error;
    } else {
      body.append(element('b', result.domain));
      if (result.hostname !== result.domain) body.append(element('code', result.hostname));
      for (const title of result.titles.slice(0, 2)) body.append(element('div', title));
    }
    panel.append(header, body, element('footer', 'Right-click to inspect with LinkLens'));
    root.append(panel);
    document.documentElement.append(host);

    const target = link.getBoundingClientRect();
    const { width, height } = host.getBoundingClientRect();
    const view = document.compatMode === 'CSS1Compat' ? document.documentElement : document.body;
    const x = Math.max(8, Math.min(target.left, view.clientWidth - width - 8));
    const y =
      target.bottom + height + 18 <= view.clientHeight
        ? target.bottom + 10
        : Math.max(8, Math.min(target.top - height - 10, view.clientHeight - height - 8));
    const style = (sheet.cssRules[0] as CSSStyleRule).style;
    style.setProperty('left', `${x}px`, 'important');
    style.setProperty('top', `${y}px`, 'important');
    return host;
  }

  let hovered: Link | undefined;
  let active: { link: Link; host?: HTMLElement } | undefined;
  const observer = new MutationObserver(dismiss);
  function dismiss() {
    observer.disconnect();
    active?.host?.remove();
    active = undefined;
  }

  async function preview(link: Link) {
    if (active?.link === link || !link.isConnected) return;
    dismiss();
    const request = { link };
    active = request;
    const url = href(link);
    // Drop a stale preview if the page replaces the text or destination.
    observer.observe(link, {
      attributeFilter: ['href'],
      subtree: true,
      childList: true,
      characterData: true,
    });
    try {
      // Keep messages bounded. One character over the limit lets the worker
      // reject oversized links after checking the user's hover preference.
      const result: Response = await chrome.runtime.sendMessage({
        type: 'preview',
        url: url.slice(0, maxLength + 1),
        label: visibleLabel(link),
      });
      if (active !== request) return;
      if (!result || 'disabled' in result || !link.isConnected || href(link) !== url) return dismiss();
      active.host = render(link, result);
    } catch {
      // The extension can be reloaded while this document is still alive.
      if (active === request) dismiss();
    }
  }

  // Avoid layout reads, URL extraction and messages during ordinary browsing.
  window.addEventListener(
    'pointerover',
    (event) => {
      if (!event.isTrusted || event.pointerType === 'touch') return;
      hovered = linkFrom(event);
      if (event.altKey && !event.ctrlKey && !event.metaKey && hovered) void preview(hovered);
    },
    true,
  );
  window.addEventListener(
    'pointerout',
    (event) => {
      if (!event.isTrusted || !hovered) return;
      if (event.relatedTarget instanceof Node && hovered.contains(event.relatedTarget)) return;
      if (active?.link === hovered) dismiss();
      hovered = undefined;
    },
    true,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (!event.isTrusted || event.repeat) return;
      if (event.key !== 'Alt' || event.ctrlKey || event.metaKey || event.isComposing) return dismiss();
      const focused = linkFrom(event);
      const link = focused?.matches(':focus-visible') ? focused : (hovered ?? focused);
      if (link) void preview(link);
    },
    true,
  );
  window.addEventListener(
    'keyup',
    (event) => {
      if (event.key === 'Alt' || !event.altKey) dismiss();
    },
    true,
  );
  window.addEventListener('pagehide', forgetClick);
  window.addEventListener('blur', dismiss);
  window.addEventListener('resize', dismiss);
  window.addEventListener('pointerdown', dismiss, true);
  window.addEventListener('pointercancel', dismiss, true);
  window.addEventListener(
    'scroll',
    () => {
      if (active) dismiss();
    },
    true,
  );
  document.addEventListener('visibilitychange', dismiss);
})();
