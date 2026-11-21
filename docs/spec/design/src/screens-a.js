// Batch A: splash, home, search, filters, categories, brands, product lists, product, options.

def('01-splash', function () {
  return (
    '<div class="device" style="background:var(--color-pastel-sky);align-items:center;justify-content:center">' +
    '<div class="col center" style="gap:18px;display:flex;align-items:center"><span data-mark="112" data-rounded></span>' +
    '<div class="col" style="align-items:center;gap:2px"><span class="wordmark" style="font-size:22px">Bharawan Di Hatti</span><span class="tagline" style="font-size:14px">Kids, Toys &amp; Stationery</span></div></div></div>'
  );
});

function heroBanner() {
  return (
    '<div style="border-radius:28px;padding:22px 18px;background:linear-gradient(160deg,var(--color-surface),var(--color-banner-2) 55%,var(--color-banner-3));box-shadow:var(--shadow-card)" class="col">' +
    '<h1 class="t-hero" style="margin-bottom:10px">Your stationery shop <span style="background:var(--color-surface);border-radius:12px;padding:0 6px">in Sahiwal</span></h1>' +
    '<p class="t-body soft">Everything on your school and office list, in one place: pens, paper, files, art supplies and everyday essentials from your neighbourhood store. Get delivered to your door, or send us your list on WhatsApp.</p>' +
    '<div class="col" style="gap:10px;margin-top:16px"><span class="btn solid lg block">Shop products' +
    I('arrowRight', 18) +
    '</span><span class="btn outline lg block">' +
    I('whatsApp', 19) +
    'Send your list on WhatsApp</span></div>' +
    '<p class="t-small soft" style="margin-top:12px">Not satisfied with your purchase? You can return eligible items according to our <span class="link">return policy</span>.</p>' +
    heroCollage() +
    '</div>'
  );
}

/**
 * The banner's collage, as the website's phone layout draws it (components/home/hero.tsx): three tilted
 * cards at the bottom, each one product's cover (featured products with photos first, then the first
 * page's). Decorative and not tappable.
 */
function heroCollage() {
  const cards = [
    [P.notebook, 'left:60px;top:0;width:140px;height:104px;transform:rotate(5deg)'],
    [P.glue, 'left:0;top:70px;width:130px;height:100px;transform:rotate(-6deg)'],
    [P.pencil, 'right:0;top:76px;width:124px;height:96px;transform:rotate(4deg)'],
  ];
  return (
    '<div aria-hidden="true" style="position:relative;width:280px;height:180px;margin:14px auto 0">' +
    cards
      .map(function (c) {
        return (
          '<div style="position:absolute;' +
          c[1] +
          ';border-radius:22px;background:var(--color-surface);padding:8px;box-shadow:var(--shadow-card)"><div class="photo center" data-photo="1" style="border-radius:16px;overflow:hidden">' +
          I(c[0].glyph, 40, 1.2) +
          '</div></div>'
        );
      })
      .join('') +
    '</div>'
  );
}

function trustRow() {
  const items = [
    ['cash', 'Cash on delivery', 'Pay when it arrives'],
    ['truck', 'Home delivery', 'Urgent in Sahiwal, at your time'],
    ['tag', 'Free delivery', 'On orders of ₨2,000 or more'],
    ['whatsApp', 'Order on WhatsApp', '0326 7888 628'],
  ];
  return (
    '<div class="grid2" style="gap:0;background:var(--color-surface);border-radius:24px;overflow:hidden">' +
    items
      .map(function (t) {
        return (
          '<div class="row" style="gap:10px;padding:14px 12px;align-items:flex-start;border:0.5px solid var(--color-line)"><span class="ring" style="width:36px;height:36px">' +
          I(t[0], 20) +
          '</span><div class="col"><span class="t-label" style="font-size:14px">' +
          t[1] +
          '</span><span class="t-small muted" style="font-size:12px">' +
          t[2] +
          '</span></div></div>'
        );
      })
      .join('') +
    '</div>'
  );
}

function whatsappBand() {
  return (
    '<div class="card fill-pink col" style="gap:12px"><div class="row" style="gap:12px"><span class="center" style="width:52px;height:52px;border-radius:999px;background:var(--color-pastel-navy);color:var(--color-surface);display:flex;flex-shrink:0">' +
    I('whatsApp', 28) +
    '</span><span class="t-card-title" style="font-weight:900">Short on time? Send us your list and we\'ll pack it.</span></div><p class="t-body soft">Type it out or send a photo of the list on WhatsApp. We\'ll reply with the total and deliver it to your door.</p><span class="btn solid block">' +
    I('whatsApp', 19) +
    'Chat on WhatsApp</span></div>'
  );
}

function footerBlock() {
  const link = function (t) {
    return '<span class="t-body" style="color:var(--color-on-deep);min-height:32px;display:flex;align-items:center">' + t + '</span>';
  };
  return (
    '<div style="background:var(--color-pastel-blue);border-radius:28px;padding:22px 18px;color:var(--color-on-deep)" class="col">' +
    '<div class="row" style="gap:28px;align-items:flex-start"><div class="col grow"><span class="t-caps" style="color:var(--color-on-deep-muted);margin-bottom:6px">Shop</span>' +
    link('All products') +
    link('Categories') +
    link('Brands') +
    '</div><div class="col grow"><span class="t-caps" style="color:var(--color-on-deep-muted);margin-bottom:6px">Help</span>' +
    link('How to order') +
    link('FAQ') +
    link('Return policy') +
    link('Privacy policy') +
    link('Contact us') +
    '</div></div><div class="col" style="margin-top:14px"><span class="t-caps" style="color:var(--color-on-deep-muted);margin-bottom:6px">Contact</span>' +
    link(I('phone', 18) + '&nbsp;0326 7888 628') +
    link(I('whatsApp', 18) + '&nbsp;WhatsApp') +
    link(I('pin', 18) + '&nbsp;Directions') +
    link(I('star', 18) + '&nbsp;Rate us on Google') +
    '</div><div class="col" style="margin-top:14px;gap:6px"><span class="t-caps" style="color:var(--color-on-deep-muted)">Our locations</span>' +
    OUTLETS.map(function (o) {
      return (
        '<div class="row between" style="min-height:44px"><span class="t-label" style="color:var(--color-on-deep)">' +
        o[0] +
        ', ' +
        o[1] +
        '</span><span class="t-small" style="color:var(--color-on-deep);text-decoration:underline">Open in Google Maps</span></div>'
      );
    }).join('') +
    '<span class="t-small" style="color:var(--color-on-deep-muted);margin-top:8px">Sahiwal, Pakistan</span></div></div>'
  );
}

function homeBody(brands) {
  return (
    heroBanner() +
    (brands === false ? '' : brandStrip()) +
    '<div class="col" style="gap:10px">' +
    secHead('Shop by category', 'View all') +
    categoryTiles() +
    '<span class="btn outline block">Browse all products</span></div>' +
    trustRow() +
    '<div class="col" style="gap:10px">' +
    secHead('Featured products', 'View all') +
    rail([P.geo, P.notebook, P.glue]) +
    '</div><div class="col" style="gap:12px">' +
    secHead('Shop our products') +
    '<div class="row between"><span class="t-small muted">15 products</span><span class="row" style="background:var(--color-surface);border-radius:999px;padding:3px"><span class="icon-btn" style="width:40px;height:38px;background:var(--color-pastel-navy);color:var(--color-surface)" aria-label="Card view">' +
    I('layout-grid', 18) +
    '</span><span class="icon-btn" style="width:40px;height:38px;background:transparent" aria-label="List view">' +
    I('menu', 18) +
    '</span></span></div>' +
    '<div class="search" style="height:46px"><span class="grow">Search products...</span><span class="go" style="height:46px">' +
    I('search', 20, 2.2) +
    '</span></div>' +
    '<div class="hscroll">' +
    ['All', 'Stationery', 'Art Supplies', 'General Store']
      .map(function (c, i) {
        return '<span class="chip' + (i === 0 ? ' on' : '') + '">' + c + '</span>';
      })
      .join('') +
    '</div>' +
    grid([P.geo, P.notebook, P.pencil, P.sketch]) +
    '<span class="btn outline block" style="border-width:2.5px">Show more products</span></div>' +
    whatsappBand() +
    '<div class="col" style="gap:10px">' +
    secHead('Visit or call us') +
    outletsCard() +
    hoursCard() +
    callCard() +
    '</div>' +
    footerBlock()
  );
}

def('02-home', function () {
  return screen({ header: homeHeader({ wish: 3 }), body: homeBody(), tab: 'home' });
});

def('02b-home-no-brands', function () {
  return screen({ header: homeHeader({ wish: 3 }), body: homeBody(false), tab: 'home' });
});

function suggestionRow(p) {
  return (
    '<div class="li" style="gap:12px">' +
    cover(p, 48) +
    '<div class="col grow"><span class="t-name">' +
    p.name +
    '</span><span class="t-small muted">' +
    p.cat +
    '</span></div><span class="t-price" style="font-size:16px">₨' +
    p.price +
    '</span></div>'
  );
}

def('03-search', function () {
  const head = innerHeader('Search', {
    back: false,
    below:
      '<div class="col" style="gap:10px"><div class="search focus-ring" style="box-shadow:0 0 0 2px var(--color-pastel-navy)"><span class="grow" style="color:var(--color-pastel-navy)">pen</span><span class="icon-btn" style="width:40px;height:40px;background:transparent" aria-label="Clear">' +
      I('close', 18) +
      '</span><span class="go">' +
      I('search', 22, 2.2) +
      '</span></div><div class="row" style="gap:8px"><span class="t-small soft">Search in</span><span class="chip" style="height:40px">All products' +
      I('chevronDown', 16) +
      '</span></div></div>',
  });
  const body =
    '<div class="list"><div class="li" style="background:var(--color-pastel-sky-soft)"><span class="label-sm">Brands</span></div>' +
    '<div class="li"><span class="ring">' +
    I('store', 20) +
    '</span><div class="col grow"><span class="t-name">Dollar</span><span class="t-small muted">Stationery, Art Supplies</span></div></div>' +
    '<div class="li" style="background:var(--color-pastel-sky-soft)"><span class="label-sm">Products</span></div>' +
    suggestionRow({ name: 'Ball Pen (Blue)', cat: 'Stationery', kind: 'blue', glyph: 'pen', price: '20' }) +
    suggestionRow({ name: 'Gel Pen Set', cat: 'Stationery', kind: 'blue', glyph: 'pen', price: '150' }) +
    suggestionRow(P.pencil) +
    suggestionRow({ name: 'Marker Pen', cat: 'Stationery', kind: 'blue', glyph: 'marker', price: '60' }) +
    '<div class="li"><span class="link">View all results for "pen"</span><span class="chev">' +
    I('arrowRight', 18) +
    '</span></div></div>' +
    '<p class="t-small muted">Suggestions appear as you type (up to 8), as in the website header.</p>';
  return screen({ header: head, body: body, tab: 'search' });
});

def('03b-search-in', function () {
  const opt = function (label, on) {
    return (
      '<div class="row" style="gap:12px;min-height:48px"><span class="radio' +
      (on ? ' on' : '') +
      '"></span><span class="t-body" style="font-weight:700">' +
      label +
      '</span></div>'
    );
  };
  const body =
    '<div class="col" style="gap:2px;overflow:hidden">' +
    opt('All products', true) +
    '<span class="label-sm" style="margin-top:8px">Categories</span>' +
    opt('Stationery') +
    opt('Art Supplies') +
    opt('General Store') +
    '<span class="label-sm" style="margin-top:8px">Brands</span>' +
    opt('Dollar') +
    opt('Piano') +
    '</div>';
  const base = window.BDH_SCREENS['03-search']();
  return base.replace(/<\/div>$/, sheet('Search in', body) + '</div>');
});

function listHeader(title, sub, search) {
  return innerHeader(title, {
    sub: sub,
    back: title !== 'Products',
    below:
      '<div class="search" style="height:46px">' +
      (search ? '<span class="grow" style="color:var(--color-pastel-navy)">' + search + '</span>' : '<span class="grow">Search products...</span>') +
      '<span class="go" style="height:46px">' +
      I('search', 20, 2.2) +
      '</span></div>',
  });
}

function listTools(count, n) {
  return (
    '<div class="row" style="gap:8px"><span class="btn control sm" aria-expanded="false">' +
    I('filter', 18, 2) +
    'Filters' +
    (count ? ' <span class="badge-count">' + count + '</span>' : '') +
    '</span><span class="btn control sm">Sort: Newest' +
    I('chevronDown', 16) +
    '</span><span class="grow"></span><span class="t-small muted">' +
    n +
    '</span></div>'
  );
}

function activeFilters(list) {
  return (
    '<div class="row wrap" style="gap:8px" role="group" aria-label="Active filters">' +
    list
      .map(function (f) {
        return (
          '<span class="chip active-filter" aria-label="Remove filter ' +
          f[0] +
          ': ' +
          f[1] +
          '"><span class="k">' +
          f[0] +
          ':</span>' +
          f[1] +
          I('close', 16) +
          '</span>'
        );
      })
      .join('') +
    '<span class="btn outline sm">Clear filters</span></div>'
  );
}

def('04-filters', function () {
  const body =
    '<span class="label-sm">Category</span>' +
    chips(['All', 'Stationery', 'Art Supplies', 'General Store'], 'Stationery') +
    '<span class="label-sm">Brand</span>' +
    chips(['All brands', 'Dollar', 'Piano'], 'Dollar') +
    '<span class="label-sm">Sort by</span><span class="input">Newest' +
    '<span class="grow"></span>' +
    I('chevronDown', 18) +
    '</span><span class="label-sm">Price range</span><div class="row" style="gap:10px"><span class="input grow"><span class="ph">Min</span></span><span class="input grow"><span class="ph">Max</span></span><span class="btn navy">Apply</span></div>' +
    '<span class="t-small muted">Enter prices in rupees, like 50 or 120.50.</span><span class="btn solid lg block">Done</span>';
  const base = screen({ header: listHeader('Products', null, 'pen'), body: listTools(2, '3 products') + grid([P.pencil, P.geo]), tab: 'search' });
  return base.replace(/<\/div>$/, sheet('Filters', body) + '</div>');
});

def('05-results', function () {
  const body =
    listTools(2, '3 products') +
    activeFilters([
      ['Category', 'Stationery'],
      ['Brand', 'Dollar'],
      ['Search', 'pen'],
    ]) +
    grid([
      P.pencil,
      { name: 'Gel Pen Set', cat: 'Stationery', kind: 'blue', glyph: 'pen', price: '150' },
      { name: 'Ball Pen (Blue)', cat: 'Stationery', kind: 'blue', glyph: 'pen', price: '20', inCart: 2 },
    ]);
  return screen({ header: listHeader('Products', null, 'pen'), body: body, tab: 'search' });
});

def('06-categories', function () {
  const body =
    '<p class="t-body soft">Browse our full range of quality stationery and general store items.</p>' +
    CATEGORIES.map(function (c, i) {
      return (
        '<div class="tile" style="min-height:72px"><div class="row" style="gap:12px">' +
        thumb([P.notebook, P.sketch, P.glue][i], 48) +
        '<span>' +
        c +
        '</span></div><span style="color:var(--color-ink-muted)">' +
        I('chevronRight', 20) +
        '</span></div>'
      );
    }).join('') +
    '<span class="btn outline block">Browse all products</span>';
  return screen({ header: innerHeader('Categories', { back: false }), body: body, tab: 'categories' });
});

def('07-brands', function () {
  const tile = function (b, i) {
    return (
      '<div class="col" style="align-items:center;gap:8px;background:var(--color-surface);border-radius:22px;padding:14px;display:flex">' +
      (b[1]
        ? '<span class="logo-tile" style="width:56px;height:56px;border-radius:999px;font-size:22px">' + b[1] + '</span>'
        : '<span class="center" style="width:56px;height:56px;border-radius:999px;background:var(--color-pastel-' +
          ['lilac', 'mint', 'pink'][i % 3] +
          '-soft);display:flex;font-size:22px;font-weight:900">' +
          b[0].charAt(0) +
          '</span>') +
      '<span class="t-name">' +
      b[0] +
      '</span><span class="t-small muted">' +
      b[2] +
      ' products</span></div>'
    );
  };
  const all = BRANDS.concat([
    ['Brand 005', null, 6],
    ['Brand 006', null, 5],
    ['Brand 007', null, 5],
    ['Brand 008', null, 3],
  ]);
  const body =
    field('Find a brand', '', { ph: 'Type a brand name', right: I('search', 18) }) +
    '<div class="grid2">' +
    all
      .map(function (b, i) {
        return tile(b, i);
      })
      .join('') +
    '</div>';
  return screen({ header: innerHeader('Brands', { sub: '12 brands' }), body: body, tab: 'home' });
});

def('08-category', function () {
  const body = '<p class="t-body soft">Pens, notebooks and more</p>' + listTools(0, '8 products') + grid([P.geo, P.notebook, P.pencil, P.file]);
  return screen({ header: listHeader('Stationery'), body: body, tab: 'categories' });
});

def('09-brand', function () {
  const body =
    listTools(0, '12 products') +
    '<div class="hscroll">' +
    ['All in Dollar', 'Stationery 9', 'Art Supplies 3']
      .map(function (c, i) {
        return '<span class="chip' + (i === 0 ? ' on' : '') + '">' + c + '</span>';
      })
      .join('') +
    '</div>' +
    grid([P.pencil, P.geo, P.file, P.glue]);
  return screen({ header: listHeader('Dollar', '12 products'), body: body, tab: 'home' });
});

function sizeOption(name, price, on, extra) {
  return (
    '<div class="option' +
    (on ? ' on' : '') +
    (extra && extra.off ? ' off' : '') +
    '"><div class="row between"><span class="t-label">' +
    name +
    '</span><span class="t-label">' +
    price +
    '</span></div>' +
    (extra && extra.sub ? '<span class="t-small muted">' + extra.sub + '</span>' : '') +
    '</div>'
  );
}

/** The product screen; `pictures` is the gallery's state (gallery() in app.js): the product's own count by default (Pencil 5, Geometry Box none). */
function productBody(bulk, pictures) {
  const p = bulk ? P.geo : P.pencil;
  return (
    gallery(p, pictures || {}) +
    '<div class="col" style="gap:8px"><span class="t-caps muted" style="font-size:14px">' +
    p.cat +
    ' · <span class="link">Dollar</span></span><h1 class="t-hero" style="font-size:28px">' +
    p.name +
    '</h1><span class="btn control sm" style="align-self:flex-start">' +
    I('heart', 18) +
    'Save to wishlist</span></div>' +
    (bulk
      ? '<div class="row wrap" style="gap:8px;align-items:baseline"><span class="t-price-lg">₨85</span><span class="t-small muted">per piece</span></div><span class="tag" style="align-self:flex-start;font-size:13px;padding:5px 11px">Bulk price per piece, for 12 pieces or more</span>' +
        '<span class="t-label">Buy as</span><div class="grid2">' +
        sizeOption('Single piece', '₨100', false, { sub: '1 piece' }) +
        sizeOption('Bulk (12+)', '₨85', true, { sub: '12+ pieces · per piece' }) +
        '</div>'
      : '<div class="row wrap" style="gap:8px;align-items:baseline"><span class="t-small muted">From</span><span class="t-price-lg">₨25</span><span class="t-small strike">₨35</span></div><span class="save" style="font-size:14px">Save ₨10</span>' +
        '<span class="t-label">Size <span class="muted">(choose one)</span></span><div class="grid2">' +
        sizeOption('HB', '₨25', true, { sub: 'Single or pack of 10' }) +
        sizeOption('2B', '₨30', false, { sub: 'Single or pack of 10' }) +
        '</div><span class="t-label">Buy as</span><div class="grid2">' +
        sizeOption('Single piece', '₨25', true, { sub: '1 piece' }) +
        sizeOption('Pack of 10', '₨230', false, { sub: '10 pieces · ₨23 per piece' }) +
        '</div><span class="t-label">Color</span><div class="row" style="gap:10px">' +
        ['var(--color-sale)', 'var(--color-tint-blue-ink)', 'var(--color-tint-green-ink)', 'var(--color-tint-violet-ink)', 'var(--color-pastel-navy)']
          .map(function (c, i) {
            return (
              '<span class="center" style="width:44px;height:44px;border-radius:999px;display:flex;' +
              (i === 1 ? 'box-shadow:0 0 0 2px var(--color-pastel-navy)' : '') +
              '"><span style="width:32px;height:32px;border-radius:999px;background:' +
              c +
              '"></span></span>'
            );
          })
          .join('') +
        '</div>' +
        notice(
          'info',
          'Please note: Product colors may vary slightly from the images due to lighting, photography, and screen display conditions. In some cases, a color may also be unavailable and an alternative color may be provided, subject to availability.',
        )) +
    '<div class="row" style="gap:8px"><span class="pill green"><span class="dot"></span>' +
    (bulk ? '120 available' : '8 available') +
    '</span>' +
    (bulk ? '' : '<span class="t-small muted">1 piece in your cart</span>') +
    '</div>' +
    '<div class="row" style="gap:12px;color:var(--color-ink-muted)"><span class="divider grow"></span>or<span class="divider grow"></span></div>' +
    '<span class="btn solid lg block">' +
    I('whatsApp', 20) +
    'Order on WhatsApp</span><div class="row" style="gap:10px"><span class="btn outline lg grow">' +
    I('phone', 20) +
    'Call to order</span><span class="btn outline lg grow">' +
    I('share-2', 20) +
    'Share</span></div>' +
    '<div class="col" style="gap:8px"><span class="t-label" style="font-size:17px;font-weight:800">About this product</span><ul class="t-body soft" style="padding-left:20px"><li>Smooth graphite for school and drawing</li><li>Sharpens cleanly</li><li>Sold single or in packs of 10</li></ul></div>' +
    hoursCard() +
    '<div class="col" style="gap:10px">' +
    secHead('Related products') +
    rail([P.notebook, P.geo, P.file]) +
    '</div>'
  );
}

function productSticky(bulk) {
  return (
    '<div class="row" style="gap:10px">' +
    stepper(bulk ? 12 : 1, true) +
    '<span class="btn solid xl grow">' +
    I('cart', 18, 2) +
    'Add to cart</span></div>' +
    (bulk ? '<span class="t-small muted">Bulk starts at 12 pieces; − stops there.</span>' : '')
  );
}

def('10-product', function () {
  return screen({
    header: innerHeader('Café Crème Pencil'),
    body: productBody(false),
    sticky: productSticky(false),
  });
});

def('10b-product-bulk', function () {
  return screen({
    header: innerHeader('Geometry Box'),
    body: productBody(true),
    sticky: productSticky(true),
  });
});

// The gallery's states (the website's ProductGallery): one picture, none, the large view, offline, the
// last of five, and the pictures still loading.
def('10c-product-one-picture', function () {
  return screen({ header: innerHeader('Café Crème Pencil'), body: productBody(false, { count: 1 }), sticky: productSticky(false) });
});

def('10d-product-no-picture', function () {
  return screen({ header: innerHeader('Café Crème Pencil'), body: productBody(false, { count: 0 }), sticky: productSticky(false) });
});

def('10e-product-zoom', function () {
  return screen({
    header: innerHeader('Café Crème Pencil'),
    body: productBody(false, { count: 5, at: 2 }),
    sticky: productSticky(false),
    overlay: zoomView(P.pencil, 2, 5),
  });
});

def('10f-product-offline', function () {
  return screen({
    header: innerHeader('Café Crème Pencil'),
    offline: true,
    // Seen online up to picture 2, so 3 was prefetched; 4 and 5 were never saved.
    body: productBody(false, { count: 5, at: 4, missing: [4, 5] }),
    sticky: productSticky(false),
  });
});

def('10g-product-five-last', function () {
  return screen({ header: innerHeader('Café Crème Pencil'), body: productBody(false, { count: 5, at: 5 }), sticky: productSticky(false) });
});

def('10h-product-loading', function () {
  return screen({ header: innerHeader('Café Crème Pencil'), body: productBody(false, { count: 5, at: 1, loading: true }), sticky: productSticky(false) });
});

def('11-options', function () {
  const body =
    '<div class="row" style="gap:12px">' +
    cover(P.pencil, 64) +
    '<div class="col"><span class="t-name">Café Crème Pencil</span><span class="t-price">₨25</span></div></div>' +
    '<span class="t-label">Size <span class="muted">(choose one)</span></span><div class="grid2">' +
    sizeOption('HB', '₨25', true) +
    sizeOption('2B', '₨30', false) +
    '</div><span class="t-label">Buy as</span><div class="grid2">' +
    sizeOption('Single piece', '₨25', true) +
    sizeOption('Pack of 10', '₨230', false) +
    '</div><span class="t-label err-text" style="font-size:15px">Color</span>' +
    '<span class="row err-text" style="gap:6px">' +
    I('circle-alert', 16) +
    'Please select a color of "Café Crème Pencil" before adding it to your cart.</span><div class="row" style="gap:10px">' +
    ['var(--color-sale)', 'var(--color-tint-blue-ink)', 'var(--color-tint-green-ink)']
      .map(function (c) {
        return (
          '<span class="center" style="width:44px;height:44px;border-radius:999px;display:flex"><span style="width:32px;height:32px;border-radius:999px;background:' +
          c +
          '"></span></span>'
        );
      })
      .join('') +
    '</div><div class="row" style="gap:10px">' +
    stepper(1, true) +
    '<span class="btn solid lg grow disabled">Choose color</span></div>';
  const base = screen({ header: listHeader('Stationery'), body: listTools(0, '8 products') + grid([P.geo, P.notebook, P.pencil, P.file]), tab: 'categories' });
  return base.replace(/<\/div>$/, sheet('Choose options', body) + '</div>');
});

function listRow(p) {
  return (
    '<div class="row" style="gap:12px;background:var(--color-surface);border-radius:22px;padding:12px;box-shadow:var(--shadow-card)">' +
    cover(p, 96) +
    '<div class="col grow" style="gap:4px"><span class="t-small muted">' +
    p.cat +
    '</span><span class="t-name">' +
    p.name +
    '</span><div class="row wrap" style="gap:6px;align-items:baseline">' +
    (p.from ? '<span class="t-small muted">From</span>' : '') +
    '<span class="t-price">₨' +
    p.price +
    '</span>' +
    (p.old ? '<span class="t-small strike">₨' + p.old + '</span>' : '') +
    '</div><span class="btn solid sm' +
    (p.out ? ' disabled' : '') +
    '" style="align-self:flex-start">' +
    (p.out ? 'Out of stock' : p.choose ? p.choose : I('cart', 17, 2) + 'Add to cart') +
    '</span></div></div>'
  );
}

def('08b-list-view', function () {
  const body =
    '<div class="row between"><span class="t-small muted">8 products</span><span class="row" style="background:var(--color-surface);border-radius:999px;padding:3px"><span class="icon-btn" style="width:40px;height:38px;background:transparent" aria-label="Card view">' +
    I('layout-grid', 18) +
    '</span><span class="icon-btn" style="width:40px;height:38px;background:var(--color-pastel-navy);color:var(--color-surface)" aria-label="List view">' +
    I('menu', 18) +
    '</span></span></div>' +
    listTools(0, '') +
    [P.geo, P.notebook, P.pencil, P.sketch].map(listRow).join('');
  return screen({ header: listHeader('Stationery'), body: body, tab: 'categories' });
});
