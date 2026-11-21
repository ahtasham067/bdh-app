// BDH app screens (screen.html?id=…). Every screen follows the website's page, wording and step order;
// only the presentation is mobile (tab bar, bottom sheets, sticky action bars, safe areas, 44pt targets).
// Shared components first, then the screens, registered in window.BDH_SCREENS by id.

/* --- Building blocks ------------------------------------------------------------------------------ */

function I(name, size, sw, fill) {
  return (
    '<span data-icon="' +
    name +
    '" data-size="' +
    (size || 20) +
    '"' +
    (sw ? ' data-sw="' + sw + '"' : '') +
    (fill ? ' data-fill="' + fill + '"' : '') +
    '></span>'
  );
}

function statusBar(onNavy) {
  return (
    '<div class="sbar' +
    (onNavy ? ' on-navy' : '') +
    '">9:41<span class="island"></span><span class="row" style="gap:6px">' +
    I('signal', 17) +
    I('wifi', 17) +
    I('battery-full', 22) +
    '</span></div>'
  );
}

const SEARCH_PILL = '<div class="search"><span class="grow">Search products...</span><span class="go">' + I('search', 22, 2.2) + '</span></div>';

/** The home header: the logo lockup, the wishlist heart (as the website header) and the search. */
function homeHeader(opts) {
  const o = opts || {};
  return (
    '<div class="app-head">' +
    statusBar() +
    '<div class="inner"><div class="row" style="gap:10px"><span class="logo-tile">BDH</span><div class="col grow"><span class="wordmark">Bharawan Di Hatti</span><span class="tagline">Kids, Toys &amp; Stationery</span></div><span class="head-btn">' +
    I('heart', 22) +
    (o.wish ? '<span class="badge-count">' + o.wish + '</span>' : '') +
    '</span></div>' +
    (o.search === false ? '' : o.searchHtml || SEARCH_PILL) +
    '</div></div>'
  );
}

/** An inner screen's header: back (when not a tab's root), the title, an optional right button. */
function innerHeader(title, opts) {
  const o = opts || {};
  return (
    '<div class="app-head">' +
    statusBar() +
    '<div class="title-row">' +
    (o.back === false ? '' : '<span class="head-btn" aria-label="Back">' + I('arrow-left', 22) + '</span>') +
    '<div class="col grow"><span class="t-card-title" style="font-size:20px;line-height:24px;font-weight:900">' +
    title +
    '</span>' +
    (o.sub ? '<span class="tagline" style="font-size:13px">' + o.sub + '</span>' : '') +
    '</div>' +
    (o.right || '') +
    '</div>' +
    (o.below ? '<div style="padding:0 16px 14px" class="col">' + o.below + '</div>' : '') +
    '</div>'
  );
}

function tabBar(active, cart) {
  const tabs = [
    ['home', 'house', 'Home'],
    ['categories', 'layout-grid', 'Categories'],
    ['search', 'search', 'Search'],
    ['cart', 'cart', 'Cart'],
    ['account', 'user', 'Account'],
  ];
  return (
    '<div class="tabbar">' +
    tabs
      .map(function (t) {
        return (
          '<span class="tab' +
          (t[0] === active ? ' on' : '') +
          '"><span class="pad">' +
          I(t[1], 22) +
          '</span>' +
          (t[0] === 'cart' && cart ? '<span class="badge-count">' + cart + '</span>' : '') +
          t[2] +
          '</span>'
        );
      })
      .join('') +
    '</div>'
  );
}

const HOME_INDICATOR = '<div class="home-ind"><span></span></div>';

const OFFLINE_BAR = '<div class="offline-bar" role="alert">' + I('wifi-off', 18) + 'You are offline, showing saved items</div>';

function cached(when) {
  return '<span class="cached">' + I('history', 14) + 'Saved ' + (when || '2 h ago') + '</span>';
}

function secHead(title, more) {
  return (
    '<div class="sec-head"><span class="t-section">' +
    title +
    '</span>' +
    (more ? '<span class="more">' + more + I('arrowRight', 16) + '</span>' : '') +
    '</div>'
  );
}

function notice(tone, text, title) {
  const icons = { error: 'circle-alert', success: 'circle-check', info: 'info', warning: 'triangle-alert' };
  return (
    '<div class="notice ' +
    tone +
    '">' +
    I(icons[tone], 20) +
    '<div class="col" style="gap:2px">' +
    (title ? '<span style="font-weight:900">' + title + '</span>' : '') +
    '<span>' +
    text +
    '</span></div></div>'
  );
}

function field(label, value, o) {
  const opts = o || {};
  return (
    '<div class="field"><span class="t-label">' +
    label +
    '</span><span class="input' +
    (opts.error ? ' error' : '') +
    (opts.focus ? ' focus-ring' : '') +
    (opts.area ? ' textarea' : '') +
    '">' +
    (value ? value : '<span class="ph">' + (opts.ph || '') + '</span>') +
    (opts.right ? '<span class="grow"></span>' + opts.right : '') +
    '</span>' +
    (opts.error ? '<span class="row err-text" style="gap:6px;align-items:flex-start">' + I('circle-alert', 16) + opts.error + '</span>' : '') +
    (opts.hint ? '<span class="t-small muted">' + opts.hint + '</span>' : '') +
    '</div>'
  );
}

function chips(list, on) {
  return (
    '<div class="row wrap" style="gap:8px">' +
    list
      .map(function (c) {
        return '<span class="chip' + (c === on ? ' on' : '') + '">' + c + '</span>';
      })
      .join('') +
    '</div>'
  );
}

/* --- Sample data (seed products, the website's placeholder illustrations) ------------------------- */

// `pics`: how many pictures the product has (0 to 5, lib/product-images.ts). With any, cards and lines
// show the cover (picture 1 here) as the photo stand-in; with none, the kind's tint and drawing (the
// website's placeholder). Only the product screen shows them all (gallery()).

const P = {
  geo: { name: 'Geometry Box', cat: 'Stationery', kind: 'stone', glyph: 'clipboard', price: '100', old: '150', save: '50', disc: 33, pics: 0 },
  notebook: { name: 'Red Notebook', cat: 'Stationery', kind: 'sky', glyph: 'paper', price: '120', pics: 1 },
  pencil: {
    name: 'Café Crème Pencil',
    cat: 'Stationery',
    kind: 'blue',
    glyph: 'pen',
    price: '25',
    from: true,
    swatches: true,
    choose: 'Choose color',
    pics: 5,
  },
  glue: { name: 'Glue Stick', cat: 'General Store', kind: 'stone', glyph: 'clipboard', price: '40', old: '60', save: '20', disc: 33, pics: 2 },
  sketch: { name: 'Sketch Pad', cat: 'Art Supplies', kind: 'violet', glyph: 'palette', price: '100', out: true, pics: 3 },
  eraser: { name: 'Eraser', cat: 'General Store', kind: 'teal', glyph: 'eraser', price: '10', out: true, pics: 0 },
  stapler: { name: 'Stapler', cat: 'General Store', kind: 'stone', glyph: 'clipboard', price: '250', old: '350', save: '100', disc: 29, pics: 1 },
  file: { name: 'Clear File Folder', cat: 'Stationery', kind: 'green', glyph: 'folder', price: '45', unit: 'Pack of 10', pics: 4 },
};
const FILLS = ['pink', 'butter', 'mint', 'lilac'];

function card(p, i, extra) {
  const e = extra || {};
  const fill = FILLS[i % 4];
  return (
    '<div class="product fill-' +
    fill +
    '"' +
    (e.width ? ' style="width:' + e.width + 'px;flex-shrink:0"' : '') +
    '><div class="well" style="position:relative">' +
    // One image per card: the cover (the photo stand-in) or, without pictures, the placeholder.
    (p.pics ? '<div class="art photo" data-photo="1">' : '<div class="art k-' + p.kind + '">') +
    I(p.glyph, e.width ? 44 : 52, 1.2) +
    '</div>' +
    (p.inCart ? '<span class="tag navy" style="position:absolute;left:8px;bottom:8px">' + p.inCart + ' in cart</span>' : '') +
    (p.out
      ? '<div class="center" style="position:absolute;inset:0;display:flex;background:color-mix(in srgb,var(--color-pastel-sky-soft) 60%,transparent)"><span class="tag navy">Out of stock</span></div>'
      : '') +
    '</div>' +
    (p.disc ? '<span class="tag disc">-' + p.disc + '%</span>' : '') +
    '<span class="heart">' +
    I('heart', 18, null, p.saved ? 'currentColor' : null) +
    '</span><div class="body"><span class="t-caps muted">' +
    p.cat +
    '</span><span class="t-name" style="min-height:40px">' +
    p.name +
    '</span>' +
    (p.swatches
      ? '<div class="row" style="gap:4px"><span class="swatch" style="background:var(--color-sale)"></span><span class="swatch" style="background:var(--color-tint-blue-ink)"></span><span class="swatch" style="background:var(--color-tint-green-ink)"></span><span class="t-micro soft">+2</span></div>'
      : '') +
    '<div class="row wrap" style="gap:6px;align-items:baseline">' +
    (p.from ? '<span class="t-small muted">From</span>' : '') +
    '<span class="t-price">₨' +
    p.price +
    '</span>' +
    (p.old ? '<span class="t-small strike">₨' + p.old + '</span>' : '') +
    (p.unit ? '<span class="t-small muted">' + p.unit + '</span>' : '') +
    '</div>' +
    (p.save ? '<span class="save">Save ₨' + p.save + '</span>' : '') +
    (e.noButton
      ? ''
      : '<span class="btn solid sm block' +
        (p.out ? ' disabled' : '') +
        '" style="margin-top:6px">' +
        (p.out ? 'Out of stock' : p.choose ? p.choose : I('cart', 17, 2) + 'Add to cart') +
        '</span>') +
    '</div></div>'
  );
}

function grid(list) {
  return (
    '<div class="grid2">' +
    list
      .map(function (p, i) {
        return card(p, i);
      })
      .join('') +
    '</div>'
  );
}

function rail(list) {
  return (
    '<div class="hscroll">' +
    list
      .map(function (p, i) {
        return card(p, i, { width: 160 });
      })
      .join('') +
    '</div>'
  );
}

function thumb(p, size) {
  const s = size || 64;
  return (
    '<div class="k-' +
    p.kind +
    ' center" style="width:' +
    s +
    'px;height:' +
    s +
    'px;border-radius:16px;display:flex;flex-shrink:0">' +
    I(p.glyph, s * 0.5, 1.2) +
    '</div>'
  );
}

/**
 * A product's one image in a row or line (suggestions, list rows, the options sheet, cart, checkout,
 * orders, wishlist): the cover's photo stand-in, or the placeholder (`thumb`) without pictures.
 */
function cover(p, size, o) {
  const s = size || 64;
  const opts = o || {};
  if (!p.pics || opts.missing) return thumb(p, s);
  return (
    '<div class="photo center" data-photo="1" style="width:' +
    s +
    'px;height:' +
    s +
    'px;border-radius:16px;flex-shrink:0;overflow:hidden">' +
    I(p.glyph, s * 0.5, 1.2) +
    '</div>'
  );
}

const BRANDS = [
  ['Dollar', 'D', 12],
  ['Piano', 'P', 4],
  ['Brand 003', null, 9],
  ['Brand 004', null, 7],
];

function brandStrip() {
  return (
    '<div class="col" style="gap:10px">' +
    secHead('Shop by brand') +
    '<div class="row wrap" style="gap:8px">' +
    BRANDS.map(function (b) {
      return b[1]
        ? '<span class="chip brand"><span class="logo">' + b[1] + '</span>' + b[0] + '</span>'
        : '<span class="chip brand no-logo">' + b[0] + '</span>';
    }).join('') +
    '<span class="chip more" aria-label="View all 8 more brands">+8 more</span></div></div>'
  );
}

const CATEGORIES = ['Stationery', 'Art Supplies', 'General Store'];

function categoryTiles() {
  return (
    '<div class="grid2">' +
    CATEGORIES.map(function (c) {
      return '<div class="tile" style="font-size:15px">' + c + '<span style="color:var(--color-ink-muted)">' + I('chevronRight', 20) + '</span></div>';
    }).join('') +
    '</div>'
  );
}

const HOURS = [
  ['Monday – Thursday', '8:00 AM – 9:00 PM'],
  ['Friday', '8:00 AM – 11:00 AM, 3:00 PM – 9:00 PM'],
  ['Saturday – Sunday', '8:00 AM – 9:00 PM'],
];

function hoursCard(title) {
  return (
    '<div class="card fill-butter col" style="gap:10px"><span class="t-card-title" style="font-weight:900">' +
    (title || 'Store hours') +
    '</span>' +
    HOURS.map(function (h) {
      return (
        '<div class="row between" style="gap:12px;align-items:flex-start"><span class="t-body soft">' +
        h[0] +
        '</span><span class="t-label" style="text-align:right;max-width:190px">' +
        h[1] +
        '</span></div>'
      );
    }).join('') +
    '</div>'
  );
}

const OUTLETS = [
  ['Outlet 1', 'Urdu Bazar'],
  ['Outlet 2', 'Pakpattan Bazar'],
  ['Outlet 3', 'Sadar Bazar'],
];

function outletsCard() {
  return (
    '<div class="card col" style="gap:4px"><span class="t-card-title" style="font-weight:900">Our outlets</span>' +
    OUTLETS.map(function (o) {
      return (
        '<div class="row between" style="gap:10px;min-height:52px;border-bottom:1px solid var(--color-line)"><div class="row" style="gap:10px"><span class="ring">' +
        I('pin', 20) +
        '</span><div class="col"><span class="t-label">' +
        o[0] +
        '</span><span class="t-small muted">' +
        o[1] +
        ', Sahiwal</span></div></div><span class="link t-small" aria-label="Open in Google Maps: ' +
        o[1] +
        '">Open in Google Maps</span></div>'
      );
    }).join('') +
    '</div>'
  );
}

function callCard() {
  return (
    '<div class="card col" style="gap:10px"><span class="t-card-title" style="font-weight:900">Call or WhatsApp</span><span class="t-body soft">0326 7888 628</span><div class="row" style="gap:10px"><span class="btn outline sm grow">' +
    I('phone', 18) +
    'Call</span><span class="btn solid sm grow">' +
    I('whatsApp', 18) +
    'Chat on WhatsApp</span></div></div>'
  );
}

function bill(rows, total, extra) {
  return (
    '<div class="bill">' +
    rows
      .map(function (r) {
        return '<div class="r"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>';
      })
      .join('') +
    '<div class="r total"><span>Total</span><span>' +
    total +
    '</span></div>' +
    (extra || '') +
    '</div>'
  );
}

function stepper(value, minDisabled) {
  return (
    '<div class="row" style="border:1.5px solid var(--color-pastel-navy);border-radius:999px;height:46px;background:var(--color-surface);flex-shrink:0"><span class="icon-btn" style="background:transparent' +
    (minDisabled ? ';opacity:.4' : '') +
    '" aria-label="One less">' +
    I('minus', 18) +
    '</span><span class="t-label" style="width:34px;text-align:center">' +
    value +
    '</span><span class="icon-btn" style="background:transparent" aria-label="One more">' +
    I('plus', 18) +
    '</span></div>'
  );
}

/**
 * A product photo stand-in: the designs keep real photos for later (DESIGN_HANDOFF.md), so a photo is
 * a white well with pale sky stripes and the product's glyph. The tinted drawing (`thumb`, cards) is
 * the website's no-picture placeholder.
 */
function photo(p, size, n) {
  return '<div class="photo center" data-photo="' + (n || 1) + '">' + I(p.glyph, size || 140, 1.2) + '</div>';
}

/**
 * The product screen's pictures (the website's ProductGallery below 1024px): a square well, swiped;
 * "2 / 5" bottom-right from 2 pictures; the zoom hint bottom-left on a picture. `count` (default: the
 * product's `pics`) 0 is the placeholder; `at` the picture shown; `missing` lists the pictures not
 * saved on the device (offline: the placeholder); `loading` shows the placeholder until the photo comes.
 */
function gallery(p, o) {
  const opts = o || {};
  const count = opts.count === undefined ? p.pics || 0 : opts.count;
  const at = opts.at || 1;
  if (count === 0) {
    // The tint sits inside the well (the well's own surface would cover it).
    return '<div class="gallery-well"><div class="k-' + p.kind + ' center">' + I(p.glyph, 140, 1.2) + '</div></div>';
  }
  const missing = (opts.missing || []).indexOf(at) >= 0;
  // Loading: the placeholder until the photo arrives (the website's ProductImage), with the counter and
  // hint already there. Missing (offline, or failed): the placeholder without the hint.
  const drawn = missing || opts.loading;
  return (
    '<div class="gallery-well" role="region" aria-label="Pictures of ' +
    p.name +
    '">' +
    (drawn ? '<div class="k-' + p.kind + ' center">' + I(p.glyph, 140, 1.2) + '</div>' : photo(p, 140, at)) +
    (count > 1 ? '<span class="g-count">' + at + ' / ' + count + '</span>' : '') +
    (missing ? '' : '<span class="g-zoom">' + I('zoom-in', 18) + '</span>') +
    '</div>'
  );
}

/** A picture large (the website's zoom dialog): title, the picture, previous / next around "2 / 5". */
function zoomView(p, at, count) {
  const title = count > 1 ? p.name + ', image ' + at + ' of ' + count : p.name;
  return (
    '<div class="overlay middle zoom-overlay"><div class="zoom-dialog"><div class="row between" style="gap:12px"><span class="t-card-title" style="font-size:16px;font-weight:900">' +
    title +
    '</span><span class="icon-btn" aria-label="Close">' +
    I('close', 22) +
    '</span></div><div class="zoom-frame">' +
    photo(p, 200, at) +
    '</div>' +
    (count > 1
      ? '<div class="row between"><span class="round-btn" aria-label="Previous image">' +
        I('chevron-left', 20) +
        '</span><span class="t-label" style="font-size:15px">' +
        at +
        ' / ' +
        count +
        '</span><span class="round-btn" aria-label="Next image">' +
        I('chevron-right', 20) +
        '</span></div>'
      : '') +
    '</div></div>'
  );
}

function sheet(title, body, o) {
  const opts = o || {};
  return (
    '<div class="overlay"><div class="sheet"' +
    (opts.height ? ' style="height:' + opts.height + '"' : '') +
    '><span class="grab"></span><div class="row between"><span class="t-card-title" style="font-weight:900">' +
    title +
    '</span><span class="icon-btn" aria-label="Close">' +
    I('close', 22) +
    '</span></div>' +
    body +
    '<div style="height:' +
    (opts.bottom || 34) +
    'px;flex-shrink:0"></div></div></div>'
  );
}

/** A screen: header, optional offline bar, scrolling content, bottom (sticky bar, tab bar, home indicator), overlay. */
function screen(parts) {
  return (
    '<div class="device">' +
    parts.header +
    (parts.offline ? OFFLINE_BAR : '') +
    '<div class="scroll">' +
    (parts.flush ? parts.body : '<div class="content">' + parts.body + '</div>') +
    '</div><div class="bottom">' +
    (parts.sticky ? '<div class="sticky">' + parts.sticky + '</div>' : '') +
    (parts.tab ? tabBar(parts.tab, parts.cart === undefined ? 3 : parts.cart) : '') +
    HOME_INDICATOR +
    '</div>' +
    (parts.overlay || '') +
    '</div>'
  );
}

window.BDH_SCREENS = {};
function def(id, render) {
  window.BDH_SCREENS[id] = render;
}

// The helpers the screen files (screens-a/b/c.js) use, listed so they read as used.
window.BDH_APP = {
  homeHeader,
  innerHeader,
  cached,
  notice,
  field,
  chips,
  P,
  grid,
  rail,
  thumb,
  cover,
  photo,
  gallery,
  zoomView,
  brandStrip,
  categoryTiles,
  hoursCard,
  outletsCard,
  callCard,
  bill,
  stepper,
  sheet,
  screen,
  def,
};
