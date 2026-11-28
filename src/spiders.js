/**
 * Spiders Module
 * Adds spooky spider webs to the result card and 3D-looking spiders that
 * dangle from them, blink their red eyes, and scurry away right after the
 * clown runs off.
 *
 * No libraries: the 3D look comes from CSS perspective, rotateX/rotateY,
 * shaded radial gradients and soft drop shadows (styles in style.css,
 * section "Spiders & webs"). This keeps the bundle tiny.
 *
 * Everything here is decorative: aria-hidden="true", pointer-events: none.
 * animation.js only calls this when prefers-reduced-motion is OFF.
 *
 * POSITIONING
 * ───────────
 * Webs live INSIDE the card (absolute, top corners) and stay after the
 * spiders leave. Spiders go in a page-sized layer on <body> (absolute,
 * page coordinates) so they scroll with the card and can run off the edge
 * of the screen without being clipped by the card.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const delay = (ms) => new Promise((res) => setTimeout(res, ms));

// ─── Webs ─────────────────────────────────────────────────────────────────────

/**
 * Build one corner web as an SVG. The corner is at (0,0); spokes fan out
 * across 90°, joined by sagging silk rings.
 * @param {'left'|'right'} side
 * @returns {SVGSVGElement}
 */
function buildWeb(side) {
  const size = 96;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', `spider-web spider-web--${side}`);

  const spokes = 7;
  const radius = size - 4;
  const angles = [];
  for (let i = 0; i < spokes; i++) {
    angles.push((Math.PI / 2) * (i / (spokes - 1)));
  }

  let d = '';
  // Spokes
  for (const a of angles) {
    d += `M0 0 L${(Math.cos(a) * radius).toFixed(1)} ${(Math.sin(a) * radius).toFixed(1)} `;
  }
  // Rings: curve between neighbouring spokes, sagging towards the corner
  for (const r of [16, 30, 45, 61, 78]) {
    for (let i = 0; i < angles.length - 1; i++) {
      const a1 = angles[i];
      const a2 = angles[i + 1];
      const mid = (a1 + a2) / 2;
      const sag = r * 0.82;
      d += `M${(Math.cos(a1) * r).toFixed(1)} ${(Math.sin(a1) * r).toFixed(1)} `;
      d += `Q${(Math.cos(mid) * sag).toFixed(1)} ${(Math.sin(mid) * sag).toFixed(1)} `;
      d += `${(Math.cos(a2) * r).toFixed(1)} ${(Math.sin(a2) * r).toFixed(1)} `;
    }
  }

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d.trim());
  path.setAttribute('class', 'spider-web__silk');
  svg.appendChild(path);
  return svg;
}

/**
 * Put a web in each top corner of the card. Safe to call twice.
 * @param {HTMLElement} cardEl
 */
export function addSpiderWebs(cardEl) {
  if (cardEl == null || cardEl.querySelector('.spider-web')) return;
  cardEl.classList.add('result-card--webbed');
  cardEl.appendChild(buildWeb('left'));
  cardEl.appendChild(buildWeb('right'));
}

// ─── Spiders ──────────────────────────────────────────────────────────────────

// Leg angles (degrees). 0° points right; the knee bends downward.
const RIGHT_LEGS = [-42, -14, 14, 42];
const LEFT_LEGS = [222, 194, 166, 138];

/**
 * Build one spider element.
 * @param {{ x:number, y:number, thread:number, scale:number, blink:number, sit?:boolean }} opts
 * @returns {HTMLElement}
 */
function buildSpider(opts) {
  const root = document.createElement('div');
  root.className = `spider ${opts.sit ? 'spider--sit' : 'spider--dangle'}`;
  root.setAttribute('aria-hidden', 'true');
  root.style.left = `${opts.x}px`;
  root.style.top = `${opts.y}px`;
  root.style.setProperty('--thread', `${opts.thread}px`);
  root.style.setProperty('--scale', String(opts.scale));
  root.style.setProperty('--blink', `${opts.blink}s`);

  if (!opts.sit) {
    const thread = document.createElement('div');
    thread.className = 'spider__thread';
    root.appendChild(thread);
  }

  const drop = document.createElement('div');
  drop.className = 'spider__drop';

  const shadow = document.createElement('div');
  shadow.className = 'spider__shadow';
  drop.appendChild(shadow);

  const turn = document.createElement('div');
  turn.className = 'spider__turn';

  const body = document.createElement('div');
  body.className = 'spider__body3d';

  const legs = [
    ...RIGHT_LEGS.map((a) => ({ a, knee: 58 })),
    ...LEFT_LEGS.map((a) => ({ a, knee: -58 })),
  ];
  legs.forEach(({ a, knee }, i) => {
    const leg = document.createElement('span');
    leg.className = 'spider__leg';
    leg.style.setProperty('--a', `${a}deg`);
    leg.style.setProperty('--knee', `${knee}deg`);
    // Alternate legs move out of step, like a real spider
    leg.style.animationDelay = `${(i % 2) * -0.25 - (i % 4) * 0.07}s`;
    const shin = document.createElement('span');
    shin.className = 'spider__shin';
    leg.appendChild(shin);
    body.appendChild(leg);
  });

  const abdomen = document.createElement('span');
  abdomen.className = 'spider__abdomen';
  body.appendChild(abdomen);

  const head = document.createElement('span');
  head.className = 'spider__head';
  for (const mod of ['big', 'big', 'small', 'small']) {
    const eye = document.createElement('span');
    eye.className = `spider__eye spider__eye--${mod}`;
    head.appendChild(eye);
  }
  body.appendChild(head);

  turn.appendChild(body);
  drop.appendChild(turn);
  root.appendChild(drop);
  return root;
}

/**
 * Spawn spiders around the card: one dangling from each web, plus a small
 * one sitting near the bottom-left corner.
 *
 * @param {HTMLElement} cardEl
 * @returns {{ crawlAway: () => Promise<void>, remove: () => void }}
 */
export function spawnSpiders(cardEl) {
  const rect = cardEl.getBoundingClientRect();
  const win = typeof window !== 'undefined' ? window : {};
  const vw = win.innerWidth || 400;
  const sx = win.scrollX || 0;
  const sy = win.scrollY || 0;

  // A page-sized layer that scrolls WITH the page (the app scrolls the card
  // into view right after the result appears) and clips spiders that run
  // off the edge, so no sideways scrollbar appears.
  const layer = document.createElement('div');
  layer.className = 'spider-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.height = `${document.documentElement.scrollHeight || 0}px`;
  document.body.appendChild(layer);

  // Page coordinates of the card
  const left = rect.left + sx;
  const right = rect.right + sx;
  const top = rect.top + sy;

  const configs = [
    { x: left + 30, y: top + 24, thread: 64, scale: 1, blink: 2.6, side: 'left' },
    { x: right - 30, y: top + 24, thread: 92, scale: 0.85, blink: 3.3, side: 'right' },
    { x: left + 26, y: top + 190, thread: 0, scale: 0.6, blink: 2.1, side: 'left', sit: true },
  ];

  const spiders = configs.map((cfg) => {
    const el = buildSpider(cfg);
    layer.appendChild(el);
    return { el, cfg };
  });

  let removed = false;
  const remove = () => {
    if (removed) return;
    removed = true;
    layer.remove();
  };

  /**
   * Make every spider snap its thread, turn, and scurry off the screen.
   * Always resolves.
   */
  const crawlAway = async () => {
    spiders.forEach(({ el, cfg }, i) => {
      const dx = cfg.side === 'left'
        ? -(cfg.x - sx + 140)
        : (vw - (cfg.x - sx)) + 140;
      const dy = cfg.sit ? 70 : -90 - 30 * i;
      // Spiders face "down" by default, so subtract 90° to face the way they run
      const rot = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
      el.style.setProperty('--flee-x', `${dx.toFixed(0)}px`);
      el.style.setProperty('--flee-y', `${dy.toFixed(0)}px`);
      el.style.setProperty('--flee-rot', `${rot.toFixed(0)}deg`);
      el.style.transitionDelay = `${i * 110}ms`;
      el.classList.add('spider--flee');
    });
    await delay(1350);
    remove();
  };

  return { crawlAway, remove };
}
