// Batch B: cart, checkout (same sections and order as the website's /checkout), confirmation, orders,
// log in, register, passwords, account, wishlist, contact, stores and hours, About, help.

function tagNew(text) {
  return '<span class="mobile-diff">' + (text || 'NEW (decided in docs/APP)') + '</span>';
}

const CART_LINES = [
  { p: P.geo, opts: '', unit: '₨100', qty: 4, line: '₨400' },
  { p: P.pencil, opts: 'HB · Blue · Pack of 10 (10 pieces)', unit: '₨230', qty: 1, line: '₨230' },
  { p: P.notebook, opts: '', unit: '₨120', qty: 4, line: '₨480' },
];

function cartLine(l, problem) {
  return (
    '<div class="card col" style="gap:10px;padding:12px"><div class="row" style="gap:12px;align-items:flex-start">' +
    cover(l.p, 72) +
    '<div class="col grow" style="gap:2px"><span class="t-name">' +
    l.p.name +
    '</span>' +
    (l.opts ? '<span class="t-small muted">' + l.opts + '</span>' : '') +
    '<span class="t-small soft">' +
    l.unit +
    ' each</span></div><span class="icon-btn" style="background:transparent;color:var(--color-sale)" aria-label="Remove ' +
    l.p.name +
    '">' +
    I('trash-2', 20) +
    '</span></div><div class="row between">' +
    stepper(l.qty) +
    '<span class="t-price">' +
    l.line +
    '</span></div>' +
    (problem ? '<span class="row err-text" style="gap:6px;align-items:flex-start">' + I('circle-alert', 16) + problem + '</span>' : '') +
    '</div>'
  );
}

function cartSummary(o) {
  const opts = o || {};
  return (
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Order summary</span>' +
    bill(
      [
        ['Subtotal', opts.subtotal || '₨1,110'],
        ['Delivery charges', opts.delivery || '₨150'],
      ],
      opts.total || '₨1,260',
    ) +
    '<span class="t-small muted">' +
    (opts.rule || 'Delivery ₨150; free on orders of ₨2,000 or more') +
    '</span>' +
    (opts.extra || '') +
    '<span class="row t-small soft" style="gap:6px">' +
    I('cash', 18) +
    'Cash on delivery available</span></div>'
  );
}

def('12-cart', function () {
  const body =
    CART_LINES.map(function (l) {
      return cartLine(l);
    }).join('') +
    cartSummary() +
    '<span class="btn outline lg block">Continue shopping</span>';
  return screen({
    header: innerHeader('Your cart', { back: false }),
    body: body,
    sticky:
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">₨1,260</span></div><span class="btn solid lg block">Proceed to checkout</span>',
    tab: 'cart',
  });
});

def('12b-cart-attention', function () {
  const body =
    notice('warning', 'Add ₨210 more to reach the minimum order of ₨1,000.', 'Minimum order ₨1,000') +
    cartLine(CART_LINES[0]) +
    cartLine({ p: P.notebook, opts: '', unit: '₨120', qty: 5, line: '₨600' }, 'Only 3 pieces of "Red Notebook" are available.') +
    cartSummary({ subtotal: '₨790', total: '₨940' });
  return screen({
    header: innerHeader('Your cart', { back: false }),
    body: body,
    sticky:
      '<span class="t-small err-text">One item needs your attention before checkout. Please see the item above.</span><span class="btn solid lg block disabled">Proceed to checkout</span>',
    tab: 'cart',
  });
});

/* --- Checkout: Shipping information → Delivery location → Delivery → Payment method → Order instructions → Place order → Order summary */

function shippingCard(guest) {
  return (
    '<div class="card col" style="gap:14px"><span class="t-card-title" style="font-weight:900">Shipping information</span>' +
    (guest ? '<span class="t-small soft">No account needed. <span class="link">Have one? Log in</span></span>' : '') +
    field('Full name *', guest ? 'Sara Ahmed' : 'Ali Raza') +
    field('Email (optional)', guest ? '' : 'ali@example.com', { ph: 'you@example.com' }) +
    field('Phone number *', guest ? '0300 1234567' : '0300 1234567', { hint: 'A Pakistani mobile number, like 0300 1234567' }) +
    (guest
      ? ''
      : '<span class="t-label">Your saved addresses</span><div class="col" style="gap:8px"><div class="option on"><div class="row between"><span class="t-label">Home</span><span class="radio on"></span></div><span class="t-small muted">House 12, Street 4, Farid Town, Sahiwal</span></div><div class="option"><div class="row between"><span class="t-label">Office</span><span class="radio"></span></div><span class="t-small muted">2nd floor, High Street, Sahiwal</span></div></div>') +
    field('Address *', guest ? '' : 'House 12, Street 4, Farid Town, Sahiwal', { area: true, ph: 'House #, street, area and a nearby landmark' }) +
    (guest
      ? ''
      : '<div class="row" style="gap:10px;min-height:44px"><span class="check"></span><span class="t-body">Save this address to my account</span></div>') +
    '</div>'
  );
}

function mapBox(outside) {
  return (
    '<div class="map"><span class="road" style="left:0;right:0;top:92px;height:10px"></span><span class="road" style="top:0;bottom:0;left:150px;width:10px"></span><span class="road" style="left:0;right:0;top:170px;height:6px"></span><span class="area" style="width:200px;height:200px;left:60px;top:10px"></span><span class="pin" style="' +
    (outside ? 'left:300px;top:150px' : 'left:178px;top:58px') +
    '">' +
    I('pin', 34, 2.2) +
    '</span><span class="icon-btn" style="position:absolute;right:10px;top:10px" aria-label="Expand map">' +
    I('external-link', 18) +
    '</span></div>'
  );
}

function locationCard(state) {
  const result =
    state === 'outside'
      ? '<p role="status" class="t-label" style="background:var(--color-tint-amber);border-radius:14px;padding:10px 12px">Delivery charges will be discussed. The shopkeeper will tell you.</p>'
      : '<span class="t-label">Delivery ₨61.50 <span class="muted t-small">(4.1 km)</span></span>';
  return (
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Delivery location</span><p class="t-small soft">Delivery is priced by distance from our shop inside the shaded area; outside it the shop tells you the charge. Put the pin on the spot where the order should arrive.</p>' +
    field('Search your city or area', state === 'outside' ? 'Chak 90/9-L, Sahiwal' : 'Farid Town, Sahiwal', { right: I('search', 18) }) +
    mapBox(state === 'outside') +
    '<span class="btn control sm" style="align-self:flex-start">' +
    I('locate-fixed', 18) +
    'Use my current location</span><span class="t-small muted">Drag the pin, or tap the map where it should be. Use + and − to zoom.</span>' +
    result +
    '</div>'
  );
}

function deliveryCard(o) {
  const opts = o || {};
  return (
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Delivery</span>' +
    '<div class="option' +
    (opts.urgent ? '' : ' on') +
    '"><div class="row between"><span class="t-label">Normal delivery</span><span class="radio' +
    (opts.urgent ? '' : ' on') +
    '"></span></div><span class="t-small muted">Within 7 days · ' +
    (opts.fixed ? '₨150' : '₨61.50') +
    '</span></div>' +
    '<div class="option' +
    (opts.urgent ? ' on' : '') +
    (opts.urgentOff ? ' off' : '') +
    '"><div class="row between"><span class="t-label">Urgent delivery</span><span class="radio' +
    (opts.urgent ? ' on' : '') +
    '"></span></div><span class="t-small muted">Within the city, at a delivery time you choose. · ₨300</span></div>' +
    (opts.urgentOff ? '<span class="t-small soft">Urgent delivery is only available inside our delivery area. Please choose normal delivery.</span>' : '') +
    (opts.urgent
      ? '<span class="t-label">Delivery time slot</span><span class="t-small muted">Times close as the day goes on, in the shop\'s time.</span><span class="label-sm">Today</span><div class="row wrap" style="gap:8px"><span class="chip" style="opacity:.5">11:00 AM – 1:00 PM</span><span class="chip on">2:00 PM – 4:00 PM</span><span class="chip">5:00 PM – 7:00 PM</span></div><span class="label-sm">Tomorrow</span><div class="row wrap" style="gap:8px"><span class="chip">11:00 AM – 1:00 PM</span><span class="chip">2:00 PM – 4:00 PM</span></div>'
      : '') +
    (opts.fixed ? '<span class="t-small muted">A fixed delivery charge of ₨150; free on orders of ₨2,000 or more.</span>' : '') +
    '</div>'
  );
}

function paymentCard(online) {
  const opt = function (label, hint, on) {
    return (
      '<div class="row" style="gap:12px;align-items:flex-start;min-height:48px"><span class="radio' +
      (on ? ' on' : '') +
      '" style="margin-top:2px"></span><div class="col"><span class="t-label">' +
      label +
      '</span><span class="t-small muted">' +
      hint +
      '</span></div></div>'
    );
  };
  return (
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Payment method</span>' +
    opt('Cash on delivery (COD)', 'Pay when your order is delivered', !online) +
    (online
      ? opt('Card', 'Debit or credit card, on PayFast’s secure page.', true) +
        opt('Easypaisa', 'Pay from your Easypaisa wallet, on PayFast’s secure page.') +
        opt('JazzCash', 'Pay from your JazzCash wallet, on PayFast’s secure page.') +
        notice('info', 'You will pay on PayFast’s secure page, not on this site. The order is held for you for 30 minutes while you pay.')
      : '') +
    '</div>'
  );
}

function instructionsField() {
  return (
    '<div class="card">' +
    field('Order instructions (optional)', '', { area: true, ph: 'For example: call before coming' }) +
    '<span class="t-small muted" style="display:block;text-align:right;margin-top:6px">0 / 500</span></div>'
  );
}

function checkoutSummary(o) {
  const opts = o || {};
  return (
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Order summary</span>' +
    CART_LINES.map(function (l) {
      return (
        '<div class="row" style="gap:10px">' +
        cover(l.p, 44) +
        '<div class="col grow"><span class="t-small" style="font-weight:800">' +
        l.p.name +
        '</span><span class="t-small muted">× ' +
        l.qty +
        '</span></div><span class="t-label">' +
        l.line +
        '</span></div>'
      );
    }).join('') +
    bill(
      opts.rows || [
        ['Subtotal', '₨1,110'],
        ['Delivery charges', '₨61.50 (4.1 km)'],
        ['Rounding adjustment', '−₨0.50'],
      ],
      opts.total || '₨1,171',
    ) +
    '</div>'
  );
}

function checkoutScreen(o) {
  const opts = o || {};
  const body =
    (opts.top || '') +
    shippingCard(opts.guest) +
    (opts.fixed ? '' : locationCard(opts.outside ? 'outside' : 'inside')) +
    deliveryCard({ urgent: opts.urgent, fixed: opts.fixed, urgentOff: opts.outside }) +
    paymentCard(opts.online) +
    instructionsField() +
    checkoutSummary(opts.summary);
  return screen({
    header: innerHeader('Checkout'),
    body: opts.focus ? opts.focus : body,
    offline: opts.offline,
    sticky:
      opts.sticky ||
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">' +
        ((opts.summary && opts.summary.total) || '₨1,171') +
        '</span></div><span class="btn solid xl block">' +
        (opts.online ? 'Place order and pay' : 'Place order') +
        '</span>',
  });
}

def('13-checkout', function () {
  return checkoutScreen({});
});

def('14-checkout-guest', function () {
  return checkoutScreen({ guest: true });
});

def('15-location', function () {
  const body =
    '<div style="position:relative;height:100%;min-height:700px" class="col">' +
    '<div class="col" style="gap:10px;padding:12px 16px">' +
    field('Search your city or area', 'Farid', { focus: true, right: I('search', 18) }) +
    '<div class="list" style="box-shadow:var(--shadow-card)"><div class="li"><span class="ring">' +
    I('pin', 18) +
    '</span><div class="col"><span class="t-label">Farid Town</span><span class="t-small muted">Sahiwal, Pakistan</span></div></div><div class="li"><span class="ring">' +
    I('pin', 18) +
    '</span><div class="col"><span class="t-label">Faridabad Colony</span><span class="t-small muted">Sahiwal, Pakistan</span></div></div><div class="li" style="min-height:36px"><span class="t-small muted">Powered by Google</span></div></div></div>' +
    '<div class="map" style="height:420px;border-radius:0">' +
    '<span class="road" style="left:0;right:0;top:160px;height:12px"></span><span class="road" style="top:0;bottom:0;left:170px;width:12px"></span><span class="road" style="left:0;right:0;top:300px;height:8px"></span><span class="area" style="width:300px;height:300px;left:45px;top:40px"></span><span class="pin" style="left:186px;top:120px">' +
    I('pin', 40, 2.2) +
    '</span><div class="col" style="position:absolute;right:12px;bottom:12px;gap:8px"><span class="icon-btn" aria-label="Zoom in">' +
    I('plus', 20) +
    '</span><span class="icon-btn" aria-label="Zoom out">' +
    I('minus', 20) +
    '</span></div></div></div>';
  return screen({
    header: innerHeader('Delivery location', { right: '<span class="btn outline sm">Exit full map</span>' }),
    body: body,
    flush: true,
    sticky:
      '<span class="btn control lg block">' +
      I('locate-fixed', 18) +
      'Use my current location</span><span class="t-small muted">Drag the pin, or tap the map where it should be. Use + and − to zoom.</span>',
  });
});

def('16-delivery-fixed', function () {
  return checkoutScreen({
    fixed: true,
    summary: {
      rows: [
        ['Subtotal', '₨1,110'],
        ['Delivery charges', '₨150'],
      ],
      total: '₨1,260',
    },
  });
});

def('17-outside-radius', function () {
  return checkoutScreen({
    outside: true,
    summary: {
      rows: [
        ['Subtotal', '₨1,110'],
        ['Delivery charges', 'To be confirmed'],
      ],
      total: '₨1,110 + delivery',
    },
    focus:
      locationCard('outside') +
      deliveryCard({ urgentOff: true }) +
      paymentCard(false) +
      checkoutSummary({
        rows: [
          ['Subtotal', '₨1,110'],
          ['Delivery charges', 'To be confirmed'],
        ],
        total: '₨1,110 + delivery',
      }),
    sticky:
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">₨1,110 + delivery</span></div><span class="btn solid xl block">Place order</span>',
  });
});

def('18-urgent-slot', function () {
  return checkoutScreen({
    urgent: true,
    focus:
      deliveryCard({ urgent: true }) +
      paymentCard(false) +
      checkoutSummary({
        rows: [
          ['Subtotal', '₨1,110'],
          ['Delivery charges', '₨300'],
        ],
        total: '₨1,410',
      }),
    sticky:
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">₨1,410</span></div><span class="btn solid xl block">Place order</span>',
  });
});

def('19-bill-rounding', function () {
  const summary = {
    rows: [
      ['Subtotal', '₨1,108.60'],
      ['Delivery charges', '₨61.50 (4.1 km)'],
      ['Rounding adjustment', '−₨0.10'],
    ],
    total: '₨1,170',
  };
  return checkoutScreen({
    summary: summary,
    focus:
      paymentCard(false) +
      instructionsField() +
      checkoutSummary(summary) +
      '<span class="mobile-diff">Design note: paisa are kept; only the total is rounded (.50 up). The server works it out; the app only shows it.</span>',
    sticky:
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">₨1,170</span></div><span class="btn solid xl block">Place order</span>',
  });
});

def('20-payfast-later', function () {
  return checkoutScreen({
    online: true,
    focus:
      '<div class="row" style="gap:8px">' +
      tagNew('LATER · shown only when online payments are switched on') +
      '</div>' +
      paymentCard(true) +
      instructionsField() +
      checkoutSummary(),
  });
});

/* --- After the order: the website's /order-confirmation/<id> (also "View details" from My orders) */

function confirmationBody(o) {
  const opts = o || {};
  return (
    '<div class="col" style="gap:6px"><span class="ring" style="width:56px;height:56px;background:var(--color-tint-green);color:var(--color-tint-green-ink)">' +
    I('circle-check', 30) +
    '</span><h1 class="t-hero">' +
    (opts.old ? 'Thank you for your order' : 'Order confirmed!') +
    '</h1><span class="t-body soft">' +
    (opts.old ? 'Order #121 · 2 Jan 2026' : 'Thank you for your order · Order #128') +
    '</span>' +
    (opts.status ? '<span class="pill blue" style="align-self:flex-start;margin-top:6px"><span class="dot"></span>On the way</span>' : '') +
    '</div>' +
    (opts.old ? '' : notice('info', 'We’ll send you a WhatsApp message to confirm your order. Tap <b>Confirm</b> and we’ll get it ready.')) +
    (opts.parcel
      ? '<div class="card col" style="gap:10px"><div class="row between"><span class="t-card-title" style="font-weight:900">Your parcel</span>' +
        tagNew('LATER · courier') +
        '</div><span class="t-body">Leopards · <b>LE123456789</b> <span class="link t-small">Copy</span></span><div class="col" style="gap:8px">' +
        [
          ['In transit', '3 Jan, 10:20 AM'],
          ['Picked up', '2 Jan, 6:05 PM'],
          ['Booked', '2 Jan, 2:40 PM'],
        ]
          .map(function (e, i) {
            return (
              '<div class="row" style="gap:10px"><span style="width:10px;height:10px;border-radius:999px;background:' +
              (i === 0 ? 'var(--color-pastel-navy)' : 'var(--color-ink-muted)') +
              '"></span><span class="t-label grow">' +
              e[0] +
              '</span><span class="t-small muted">' +
              e[1] +
              '</span></div>'
            );
          })
          .join('') +
        '</div></div>'
      : '') +
    '<div class="card col" style="gap:10px"><span class="t-card-title" style="font-weight:900">Order items</span>' +
    CART_LINES.map(function (l) {
      return (
        '<div class="row" style="gap:10px">' +
        cover(l.p, 44) +
        '<div class="col grow"><span class="t-small" style="font-weight:800">' +
        l.p.name +
        '</span><span class="t-small muted">× ' +
        l.qty +
        '</span></div><span class="t-label">' +
        l.line +
        '</span></div>'
      );
    }).join('') +
    '</div>' +
    '<div class="card col" style="gap:6px"><span class="t-card-title" style="font-weight:900">Shipping address</span><span class="t-body">' +
    (opts.guest ? 'Sara Ahmed' : 'Ali Raza') +
    ' · 0300 1234567</span><span class="t-body soft">House 12, Street 4, Farid Town, Sahiwal</span><span class="label-sm" style="margin-top:8px">Delivery time slot</span><span class="t-body">Normal delivery (within 7 days)</span><span class="label-sm" style="margin-top:8px">Payment method</span><span class="t-body">Cash on delivery</span></div>' +
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Order summary</span>' +
    bill(
      [
        ['Subtotal', '₨1,110'],
        ['Delivery charges', '₨61.50'],
        ['Rounding adjustment', '−₨0.50'],
      ],
      '₨1,171',
    ) +
    '</div>' +
    (opts.guest
      ? '<div class="card col" style="gap:10px"><p class="t-body soft">Keep this page’s link to check your order later.</p><span class="btn outline lg block">' +
        I('copy', 18) +
        ' Copy link</span><span class="mobile-diff">App only: the phone has no address bar, so Copy link copies the website’s link to this page</span></div>' +
        '<div class="col" style="gap:10px"><span class="btn solid lg block">Continue shopping</span></div>'
      : '<div class="col" style="gap:10px"><span class="btn solid lg block">View my orders</span><span class="btn outline lg block">Continue shopping</span></div>') +
    '<div class="card col" style="gap:10px"><span class="t-card-title" style="font-weight:900">What happens next?</span>' +
    [
      opts.guest ? 'Keep this page’s link: it is how you can see your order again' : 'You will receive a confirmation email shortly',
      'Our team will prepare your order for delivery',
      'You’ll receive delivery updates via SMS or email',
      'Pay via cash on delivery when your order arrives',
    ]
      .map(function (t, i) {
        return (
          '<div class="row" style="gap:10px;align-items:flex-start"><span class="center" style="width:22px;height:22px;border-radius:999px;background:var(--color-pastel-butter);display:flex;font-size:12px;font-weight:900;flex-shrink:0">' +
          (i + 1) +
          '</span><span class="t-body soft">' +
          t +
          '</span></div>'
        );
      })
      .join('') +
    '</div>'
  );
}

def('21-order-confirmation', function () {
  return screen({ header: innerHeader('Order confirmation', { back: false }), body: confirmationBody(), tab: 'cart', cart: 0 });
});

def('21b-order-confirmation-guest', function () {
  return screen({ header: innerHeader('Order confirmation', { back: false }), body: confirmationBody({ guest: true }), tab: 'cart', cart: 0 });
});

def('22-orders', function () {
  const order = function (no, pill, date, items, total, extra) {
    return (
      '<div class="card col" style="gap:8px"><div class="row between"><span class="t-card-title" style="font-weight:900">Order #' +
      no +
      '</span>' +
      pill +
      '</div><span class="t-small muted">' +
      date +
      ' · ' +
      items +
      ' items · COD · 0300 1234567</span>' +
      (extra || '') +
      '<div class="row between"><span class="t-price">' +
      total +
      '</span><span class="btn outline sm">View details</span></div></div>'
    );
  };
  const body =
    order('128', '<span class="pill amber"><span class="dot"></span>Pending</span>', '19 Nov 2026', 3, '₨1,171') +
    order('121', '<span class="pill blue"><span class="dot"></span>On the way</span>', '2 Nov 2026', 2, '₨640') +
    order(
      '117',
      '<span class="pill violet"><span class="dot"></span>Approved</span>',
      '28 Oct 2026',
      1,
      '₨1,110',
      '<span class="t-small soft">+ delivery, to be confirmed by the shop</span>',
    ) +
    order('109', '<span class="pill green"><span class="dot"></span>Delivered</span>', '12 Oct 2026', 5, '₨2,300');
  return screen({ header: innerHeader('My orders'), body: body, tab: 'account' });
});

def('23-order-detail', function () {
  return screen({ header: innerHeader('Order #121'), body: confirmationBody({ old: true, status: true, parcel: true }), tab: 'account' });
});

/* --- Account screens: the website's log in, register, password pages and the header's Account menu */

function authScreen(title, fields, button, links, top) {
  return screen({
    header: innerHeader(title),
    body: '<div class="card col" style="gap:16px">' + (top || '') + fields + '<span class="btn navy lg block">' + button + '</span>' + (links || '') + '</div>',
    tab: 'account',
  });
}

def('24-login', function () {
  return authScreen(
    'Log in to your account',
    '<p class="t-body soft">Sign in to your account to access your cart and orders</p>' +
      field('Email address or phone number', 'ali@example.com') +
      field('Password', '••••••••', { right: I('eye', 20) }),
    'Log in',
    '<span class="link" style="align-self:center">Forgot password?</span><span class="t-body soft" style="text-align:center">Don\'t have an account? <span class="link">Register</span></span>',
  );
});

def('25-register', function () {
  return authScreen(
    'Create your account',
    '<p class="t-body soft">Join us to shop and see your orders</p>' +
      field('Full name', 'Ali Raza') +
      field('Email address', 'ali@example.com') +
      field('Phone number', '0300 1234567') +
      field('Address', 'House 12, Street 4, Farid Town, Sahiwal', { area: true }) +
      field('Password', '••••••••', { right: I('eye', 20), hint: 'At least 8 characters' }) +
      field('Confirm password', '••••••••', { right: I('eye', 20) }),
    'Create account',
    '<span class="t-body soft" style="text-align:center">Already have an account? <span class="link">Log in</span></span>',
  );
});

def('26-forgot-password', function () {
  return authScreen(
    'Forgot password',
    '<p class="t-body soft">Enter the email address of your account, and we\'ll send you a link to reset your password.</p>' +
      field('Email address', 'ali@example.com'),
    'Send reset instructions',
    '<span class="link" style="align-self:center">Back to log in</span>',
    notice('success', 'If an account exists with that email, password reset instructions have been sent.'),
  );
});

def('27-reset-password', function () {
  return authScreen(
    'Reset password',
    field('New password', '••••••••', { right: I('eye', 20), hint: 'At least 8 characters' }) +
      field('Confirm new password', '••••••••', { right: I('eye', 20) }),
    'Reset password',
    '<span class="link" style="align-self:center">Back to log in</span><span class="mobile-diff" style="align-self:center">Design note: opened from the email link (the website’s /reset-password)</span>',
  );
});

function menuRow(icon, label, right) {
  return (
    '<div class="li"><span class="ring">' +
    I(icon, 20) +
    '</span><span>' +
    label +
    '</span><span class="chev">' +
    (right || I('chevronRight', 20)) +
    '</span></div>'
  );
}

def('28-account', function () {
  const body =
    '<div class="card row" style="gap:12px"><span class="logo-tile" style="width:52px;height:52px;border-radius:999px;font-size:20px">A</span><div class="col"><span class="t-card-title" style="font-weight:900">Ali Raza</span><span class="t-small muted">ali@example.com · 0300 1234567</span></div></div>' +
    '<span class="label-sm">Account</span><div class="list">' +
    menuRow('package', 'My orders') +
    menuRow('heart', 'Wishlist', '<span class="badge-count">3</span>') +
    menuRow('lock', 'Change password') +
    menuRow('bell', 'Notifications', tagNew()) +
    menuRow('log-out', 'Log out', ' ') +
    '</div><span class="label-sm">Shop</span><div class="list">' +
    menuRow('store', 'Stores and hours') +
    menuRow('phone', 'Contact us') +
    menuRow('star', 'Rate us on Google', I('external-link', 18)) +
    menuRow('book-open', 'About BDH') +
    '</div><span class="label-sm">Help</span><div class="list">' +
    menuRow('circle-help', 'How to order', I('external-link', 18)) +
    menuRow('info', 'FAQ', I('external-link', 18)) +
    menuRow('rotate-ccw', 'Return policy', I('external-link', 18)) +
    menuRow('shield-check', 'Privacy policy', I('external-link', 18)) +
    '</div><div class="list">' +
    menuRow('user-round-x', 'Delete account', tagNew()) +
    '</div>';
  return screen({ header: innerHeader('Account', { back: false }), body: body, tab: 'account' });
});

def('28b-account-logged-out', function () {
  const body =
    '<div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Log in to see your orders</span><span class="btn navy lg block">Log in</span><span class="btn outline lg block">Create account</span></div>' +
    '<div class="list">' +
    menuRow('heart', 'Wishlist', '<span class="badge-count">3</span>') +
    menuRow('bell', 'Notifications', tagNew()) +
    '</div><span class="label-sm">Shop</span><div class="list">' +
    menuRow('store', 'Stores and hours') +
    menuRow('phone', 'Contact us') +
    menuRow('star', 'Rate us on Google', I('external-link', 18)) +
    menuRow('book-open', 'About BDH') +
    '</div><span class="label-sm">Help</span><div class="list">' +
    menuRow('circle-help', 'How to order', I('external-link', 18)) +
    menuRow('info', 'FAQ', I('external-link', 18)) +
    menuRow('rotate-ccw', 'Return policy', I('external-link', 18)) +
    menuRow('shield-check', 'Privacy policy', I('external-link', 18)) +
    '</div>';
  return screen({ header: innerHeader('Account', { back: false }), body: body, tab: 'account' });
});

def('30-change-password', function () {
  return authScreen(
    'Change password',
    field('Current password', '••••••••', { right: I('eye', 20) }) +
      field('New password', '••••••••', { right: I('eye', 20), hint: 'At least 8 characters' }) +
      field('Confirm new password', '••••••••', { right: I('eye', 20) }),
    'Change password',
    '',
  );
});

def('31-notifications', function () {
  const toggle = function (on) {
    return (
      '<span role="switch" aria-checked="' +
      on +
      '" style="flex-shrink:0;width:52px;height:32px;border-radius:999px;padding:3px;display:flex;justify-content:' +
      (on ? 'flex-end' : 'flex-start') +
      ';background:' +
      (on ? 'var(--color-pastel-navy)' : 'var(--color-ink-muted)') +
      '"><span style="width:26px;height:26px;border-radius:999px;background:var(--color-surface)"></span></span>'
    );
  };
  const body =
    '<div class="row">' +
    tagNew() +
    '</div><div class="card col" style="gap:12px"><div class="row between" style="gap:12px;min-height:48px"><div class="col"><span class="t-label">Order updates</span><span class="t-small muted">Placed, confirmed, shipped (with the tracking number), delivered, and the delivery charge once the shop sets it.</span></div>' +
    toggle(true) +
    '</div></div>' +
    notice('info', 'Only order updates. No offers or marketing.') +
    '<span class="label-sm" style="margin-top:8px">When the phone blocks notifications</span>' +
    notice('warning', 'Notifications are off in your phone’s settings.') +
    '<span class="btn outline lg block">Open settings</span>';
  return screen({ header: innerHeader('Notifications'), body: body, tab: 'account' });
});

def('32-delete-account', function () {
  const body =
    '<div class="row">' +
    tagNew() +
    '</div><div class="card col" style="gap:14px"><span class="t-card-title" style="font-weight:900">Delete your account</span><p class="t-body soft">Your account will be closed: you won’t be able to log in, and notifications will stop. Your email and phone number are removed from it, so you can use them again for a new account. Your orders keep the details you gave with them.</p>' +
    field('Password', '••••••••', { right: I('eye', 20) }) +
    '<span class="btn block lg" style="background:var(--color-sale);color:var(--color-surface)">Delete account</span><span class="btn outline lg block">Keep my account</span></div>';
  return screen({ header: innerHeader('Delete account'), body: body, tab: 'account' });
});

def('33-wishlist', function () {
  const row = function (p, extra) {
    return (
      '<div class="card row" style="gap:12px;padding:12px">' +
      // The live cover; a product no longer sold keeps the picture saved with it, dimmed (the website).
      (p.gone ? '<div style="opacity:0.6;flex-shrink:0">' + cover(p, 72) + '</div>' : cover(p, 72)) +
      '<div class="col grow" style="gap:4px"><span class="t-name">' +
      p.name +
      '</span>' +
      (extra ||
        '<div class="row" style="gap:6px;align-items:baseline"><span class="t-price">₨' +
          p.price +
          '</span>' +
          (p.old ? '<span class="t-small strike">₨' + p.old + '</span>' : '') +
          '</div><span class="btn solid sm" style="align-self:flex-start">' +
          I('cart', 17, 2) +
          'Add to cart</span>') +
      '</div><span class="icon-btn" style="background:transparent" aria-label="Remove ' +
      p.name +
      ' from wishlist">' +
      I('heart', 20, null, 'currentColor') +
      '</span></div>'
    );
  };
  const body =
    '<span class="t-small muted">3 saved products</span>' +
    row(P.geo) +
    row(P.sketch, '<span class="pill rose" style="align-self:flex-start"><span class="dot"></span>Out of stock</span>') +
    row(
      { name: 'Water Colour Box', kind: 'violet', glyph: 'palette', pics: 1, gone: true },
      '<span class="t-small muted">No longer available</span><span class="btn outline sm" style="align-self:flex-start">Remove</span>',
    );
  return screen({ header: innerHeader('Your wishlist'), body: body, tab: 'account' });
});

def('34-contact', function () {
  const faq = function (q) {
    return '<div class="li" style="font-size:15px"><span>' + q + '</span><span class="chev">' + I('chevronDown', 18) + '</span></div>';
  };
  const body =
    '<div class="row" style="gap:10px"><span class="btn outline lg grow">' +
    I('phone', 20) +
    'Call</span><span class="btn solid lg grow">' +
    I('whatsApp', 20) +
    'WhatsApp</span></div>' +
    '<div class="card col" style="gap:14px"><span class="t-card-title" style="font-weight:900">Send us a message</span>' +
    field('Name *', 'Ali Raza') +
    field('Email *', 'ali@example.com') +
    field('Subject *', 'Bulk order for school') +
    field('Message *', 'Do you deliver 50 notebooks to Chak 90?', { area: true }) +
    '<span class="btn navy lg block">Send message</span></div>' +
    secHead('Find us on the map') +
    mapBox(false) +
    outletsCard() +
    secHead('Frequently asked questions') +
    '<div class="list">' +
    faq('Where can I buy stationery online in Sahiwal?') +
    faq('Can I pay cash on delivery?') +
    faq('How fast do you deliver stationery to homes in Sahiwal?') +
    faq('What if a product is out of stock?') +
    '</div>';
  return screen({ header: innerHeader('Contact us'), body: body, tab: 'account' });
});

def('35-stores-hours', function () {
  const body =
    '<p class="t-body soft">Visit or call us. Three outlets in Sahiwal.</p>' +
    outletsCard() +
    hoursCard() +
    callCard() +
    '<span class="mobile-diff">Design note: street addresses and the exact map pins come from the shop (to do)</span>';
  return screen({ header: innerHeader('Stores and hours'), body: body, tab: 'account' });
});

def('36-about', function () {
  const body =
    '<div class="card col" style="gap:10px;align-items:flex-start"><span class="logo-tile" style="height:52px;font-size:20px">BDH</span><span class="t-title">Bharawan Di Hatti</span><span class="tagline" style="font-size:15px">Kids, Toys &amp; Stationery</span><p class="t-body soft">Everything on your school and office list, in one place: pens, paper, files, art supplies and everyday essentials from your neighbourhood store. Get delivered to your door, or send us your list on WhatsApp.</p></div>' +
    trustRow() +
    outletsCard() +
    hoursCard() +
    '<div class="list">' +
    menuRow('circle-help', 'How to order', I('external-link', 18)) +
    menuRow('info', 'FAQ', I('external-link', 18)) +
    menuRow('rotate-ccw', 'Return policy', I('external-link', 18)) +
    menuRow('shield-check', 'Privacy policy', I('external-link', 18)) +
    '</div><span class="mobile-diff">Design note: built only from what the website already says</span>';
  return screen({ header: innerHeader('About BDH'), body: body, tab: 'account' });
});

def('37-help-browser', function () {
  const head =
    '<div style="background:var(--color-surface);border-bottom:1px solid var(--color-line)">' +
    statusBar() +
    '<div class="row" style="gap:10px;padding:4px 12px 10px"><span class="btn text" style="text-decoration:none;font-weight:900">Done</span><div class="col grow" style="align-items:center"><span class="t-small" style="font-weight:800">FAQ</span><span class="t-small muted">' +
    I('lock', 12) +
    ' bdh.example.com</span></div><span class="icon-btn" aria-label="Open in browser">' +
    I('external-link', 18) +
    '</span></div></div>';
  const body =
    '<div class="app-head" style="border-radius:0 0 24px 24px"><div class="row" style="gap:10px;padding:12px 16px"><span class="logo-tile">BDH</span><span class="wordmark">Bharawan Di Hatti</span></div></div>' +
    '<div class="content"><span class="t-title">Frequently asked questions</span>' +
    [
      'Can I pay cash on delivery?',
      'Where can I buy stationery online in Sahiwal?',
      'What are your shop timings? Are you open on Friday?',
      'How much is the delivery charge in Sahiwal?',
      'Is there a minimum order amount?',
      'Can I return or exchange an item?',
    ]
      .map(function (q, i) {
        return (
          '<div class="card col" style="gap:6px;padding:14px"><span class="t-label">' +
          q +
          '</span>' +
          (i === 0 ? '<span class="t-body soft">Yes. Online orders are cash on delivery: you pay when your order arrives.</span>' : '') +
          '</div>'
        );
      })
      .join('') +
    '</div>';
  return '<div class="device">' + head + '<div class="scroll">' + body + '</div><div class="bottom">' + HOME_INDICATOR + '</div></div>';
});

def('14b-checkout-errors', function () {
  const body =
    '<div class="card col" style="gap:14px"><span class="t-card-title" style="font-weight:900">Shipping information</span><span class="t-small soft">No account needed. <span class="link">Have one? Log in</span></span>' +
    field('Full name *', 'S', { error: 'Please enter your full name.' }) +
    field('Email (optional)', 'sara@', { error: 'Please enter a valid email address, or leave it empty.' }) +
    field('Phone number *', '0300 12345', { error: 'Please enter a valid Pakistani mobile number, like 0300 1234567.' }) +
    field('Address *', 'Farid Town', { area: true, error: 'Please enter your full address: house number, street, area and a nearby landmark.' }) +
    '</div><div class="card col" style="gap:12px"><span class="t-card-title" style="font-weight:900">Delivery location</span>' +
    notice('error', 'Please set your delivery location on the map so we can work out the delivery charge.') +
    '</div><div class="card">' +
    field('Order instructions (optional)', 'Please call before coming…', { area: true, error: 'Order instructions can be at most 500 characters.' }) +
    '<span class="t-small err-text" style="display:block;text-align:right;margin-top:6px">512 / 500</span></div>';
  return screen({
    header: innerHeader('Checkout'),
    body: body,
    sticky:
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">₨1,110 + delivery</span></div><span class="btn solid xl block">Place order</span>',
  });
});

def('25b-register-error', function () {
  return authScreen(
    'Create your account',
    field('Full name', 'Ali Raza') +
      field('Email address', 'ali@example.com', { error: 'Email has already been taken' }) +
      field('Phone number', '0300 1234567') +
      field('Password', '•••••', { right: I('eye', 20), error: 'Password is too short (minimum is 8 characters)' }),
    'Create account',
    '<span class="t-body soft" style="text-align:center">Already have an account? <span class="link">Log in</span></span>',
    notice('error', 'Email has already been taken. Password is too short (minimum is 8 characters).'),
  );
});
