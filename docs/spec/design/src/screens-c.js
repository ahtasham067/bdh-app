// Batch C: empty, error, loading and no-results states; offline; day off; limits; session; updates;
// notification permission and the push samples. Wording is the website's (or docs/APP's for NEW items).

function emptyState(icon, title, text, button, extra) {
  return (
    '<div class="card col" style="gap:12px;align-items:center;text-align:center;padding:32px 20px;margin-top:24px"><span class="ring" style="width:72px;height:72px">' +
    I(icon, 34) +
    '</span><span class="t-section">' +
    title +
    '</span>' +
    (text ? '<span class="t-body soft">' + text + '</span>' : '') +
    (button ? '<span class="btn solid lg" style="margin-top:6px">' + button + '</span>' : '') +
    (extra || '') +
    '</div>'
  );
}

def('40-empty-cart', function () {
  return screen({
    header: innerHeader('Your cart', { back: false }),
    body: emptyState('cart', 'Your cart is empty', 'Start shopping to add items to your cart', 'Continue shopping'),
    tab: 'cart',
    cart: 0,
  });
});

def('41-empty-orders', function () {
  return screen({
    header: innerHeader('My orders'),
    body: emptyState('package', 'No orders yet', 'Start shopping to place your first order', 'Start shopping'),
    tab: 'account',
  });
});

def('42-empty-wishlist', function () {
  return screen({
    header: innerHeader('Your wishlist'),
    body: emptyState('heart', 'Your wishlist is empty', 'Tap the heart on any product to save it for later.', 'Back to shopping'),
    tab: 'account',
  });
});

def('43-no-results', function () {
  const body =
    listTools(1, '0 products') +
    activeFilters([['Search', 'zzpen']]) +
    emptyState('search', 'No products found matching your search', null, null, '<span class="btn outline lg">Clear filters</span>');
  return screen({ header: listHeader('Products', null, 'zzpen'), body: body, tab: 'search' });
});

def('43b-no-brand-in-category', function () {
  const body =
    listTools(1, '0 products') +
    activeFilters([
      ['Category', 'Art Supplies'],
      ['Brand', 'Dollar'],
    ]) +
    emptyState('search', 'No Dollar products in Art Supplies', null, null, '<span class="btn outline lg">Clear filters</span>');
  return screen({ header: listHeader('Art Supplies'), body: body, tab: 'categories' });
});

def('43c-no-price-range', function () {
  const body =
    listTools(1, '0 products') +
    activeFilters([['Category', 'Stationery']]) +
    emptyState('tag', 'No products found in this price range', null, null, '<span class="btn outline lg">Clear filters</span>');
  return screen({ header: listHeader('Stationery'), body: body, tab: 'categories' });
});

function skelCard() {
  return '<div class="product" style="background:var(--color-surface)"><div class="well"><div class="art sk" style="border-radius:0"></div></div><div class="body" style="gap:8px"><span class="sk" style="width:60px;height:10px"></span><span class="sk" style="width:120px;height:14px"></span><span class="sk" style="width:70px;height:18px"></span><span class="sk" style="width:100%;height:44px;border-radius:999px"></span></div></div>';
}

def('44-loading', function () {
  const body =
    '<div class="sk" style="height:260px;border-radius:28px"></div><span class="sk" style="width:160px;height:24px"></span><div class="row" style="gap:8px"><span class="sk" style="width:110px;height:44px;border-radius:999px"></span><span class="sk" style="width:90px;height:44px;border-radius:999px"></span><span class="sk" style="width:120px;height:44px;border-radius:999px"></span></div><span class="sk" style="width:180px;height:24px"></span><div class="grid2">' +
    skelCard() +
    skelCard() +
    '</div>';
  return screen({ header: homeHeader({ wish: 3 }), body: body, tab: 'home' });
});

def('45-load-error', function () {
  const body =
    listTools(0, '') +
    notice('error', 'Something went wrong on our end while trying to load the products. Please try again in a moment.') +
    '<span class="btn navy lg block">' +
    I('refresh-cw', 18) +
    'Try again</span>';
  return screen({ header: listHeader('Stationery'), body: body, tab: 'categories' });
});

// The owner's wording (20 Nov 2026) for a product that is gone (deleted, archived, a draft, a wrong
// link); the buttons are the website's 404 page's (app/not-found.tsx).
def('46-product-not-found', function () {
  return screen({
    header: innerHeader(''),
    body: emptyState(
      'package',
      'Product not found',
      'This product is no longer available.',
      'Shop products',
      '<span class="btn outline lg">Go to the home page</span>',
    ),
    tab: 'home',
  });
});

def('47-offline-home', function () {
  const body =
    '<div class="row between"><span class="t-small soft">Showing what you saw last</span>' +
    cached('2 h ago') +
    '</div>' +
    brandStrip() +
    '<div class="col" style="gap:10px">' +
    secHead('Shop by category', 'View all') +
    categoryTiles() +
    '</div><div class="col" style="gap:10px">' +
    secHead('Featured products') +
    rail([P.geo, P.notebook, P.glue]) +
    '</div>';
  return screen({ header: homeHeader({ wish: 3 }), offline: true, body: body, tab: 'home' });
});

def('48-offline-list', function () {
  const body =
    listTools(1, '') +
    activeFilters([['Brand', 'Piano']]) +
    emptyState(
      'cloud-off',
      'This list isn’t saved for offline use.',
      null,
      null,
      '<span class="btn outline lg">Clear filters</span><span class="btn navy lg">' + I('refresh-cw', 18) + 'Try again</span>',
    );
  return screen({ header: listHeader('Stationery'), offline: true, body: body, tab: 'categories' });
});

def('49-offline-cart', function () {
  const body =
    notice('info', 'Prices will be checked when you’re online.') +
    CART_LINES.map(function (l) {
      return cartLine(l);
    }).join('') +
    cartSummary();
  return screen({
    header: innerHeader('Your cart', { back: false }),
    offline: true,
    body: body,
    sticky:
      '<div class="row" style="gap:8px;align-items:flex-start" class="t-small">' +
      I('wifi-off', 18) +
      '<span class="t-small" style="font-weight:700">You’re offline. Connect to the internet to check prices and place your order.</span></div><span class="btn solid lg block disabled">Proceed to checkout</span>',
    tab: 'cart',
  });
});

def('50-offline-checkout', function () {
  return checkoutScreen({
    offline: true,
    focus: paymentCard(false) + instructionsField() + checkoutSummary(),
    sticky:
      '<div class="row" style="gap:8px;align-items:flex-start">' +
      I('wifi-off', 18) +
      '<span class="t-small" style="font-weight:700">You’re offline. Connect to the internet to check prices and place your order.</span></div><div class="row" style="gap:10px"><span class="btn navy lg">' +
      I('refresh-cw', 18) +
      'Try again</span><span class="btn solid lg grow disabled">Place order</span></div>',
  });
});

def('50b-checkout-error', function () {
  return checkoutScreen({
    urgent: true,
    focus: notice('error', 'That delivery time is no longer available. Please choose another one.') + deliveryCard({ urgent: true }) + paymentCard(false),
    sticky:
      '<div class="row between"><span class="t-small soft">Total</span><span class="t-total">₨1,410</span></div><span class="btn solid xl block">Place order</span>',
  });
});

def('50c-unconfirmed-order', function () {
  return checkoutScreen({
    focus: paymentCard(false) + instructionsField() + checkoutSummary(),
    sticky:
      notice('warning', 'We couldn’t confirm your order. Check My orders before trying again.') +
      '<div class="row" style="gap:10px"><span class="btn outline lg grow">My orders</span><span class="btn solid lg grow">Try again</span></div>',
  });
});

def('51-day-off', function () {
  const dialog =
    '<div class="overlay middle"><div class="dialog"><span class="ring" style="width:56px;height:56px;background:var(--color-tint-amber);color:var(--color-tint-amber-ink)">' +
    I('clock', 28) +
    '</span><span class="t-section">The shop is closed today.</span><span class="t-body soft">We are not accepting orders today because the store is closed. Please visit us on our next available business day.</span><span class="btn solid lg block">OK</span></div></div>';
  const base = screen({
    header: innerHeader('Your cart', { back: false }),
    body:
      notice(
        'warning',
        'We are not accepting orders today because the store is closed. Please visit us on our next available business day.',
        'The shop is closed today',
      ) +
      cartLine(CART_LINES[0]) +
      cartSummary(),
    sticky: '<span class="btn solid lg block disabled">Proceed to checkout</span>',
    tab: 'cart',
  });
  return base.replace(/<\/div>$/, dialog + '</div>');
});

def('52-rate-limited', function () {
  return authScreen(
    'Log in to your account',
    field('Email address or phone number', 'ali@example.com') + field('Password', '••••••••', { right: I('eye', 20) }),
    'Log in',
    '<span class="link" style="align-self:center">Forgot password?</span>',
    notice('error', 'Too many attempts. Please wait a few minutes and try again.'),
  );
});

def('53-session-expired', function () {
  return checkoutScreen({
    focus: paymentCard(false) + instructionsField() + checkoutSummary(),
    sticky: notice('error', 'Please log in to place your order.') + '<span class="btn navy lg block">Log in</span>',
  });
});

def('54-update-available', function () {
  const dialog =
    '<div class="overlay middle"><div class="dialog"><span data-mark="56" data-rounded></span><span class="t-section">Update available</span><span class="t-body soft">A newer version of BDH is in the store.</span><span class="btn solid lg block">Update</span><span class="btn outline lg block">Not now</span>' +
    tagNew() +
    '</div></div>';
  return window.BDH_SCREENS['02-home']().replace(/<\/div>$/, dialog + '</div>');
});

def('55-please-update', function () {
  return checkoutScreen({
    focus: notice('warning', 'Please update the app to place an order.') + '<div class="row">' + tagNew() + '</div>' + checkoutSummary(),
    sticky:
      '<span class="btn solid xl block">Update the app</span><span class="t-small muted" style="text-align:center">You can still browse and see your orders.</span>',
  });
});

def('56-notification-explainer', function () {
  const sheetBody =
    '<span class="ring" style="width:56px;height:56px">' +
    I('bell', 28) +
    '</span><span class="t-section">Get updates when your order is confirmed, shipped and delivered</span><span class="btn solid lg block">Turn on</span><span class="btn outline lg block">Not now</span>' +
    tagNew();
  return window.BDH_SCREENS['21-order-confirmation']().replace(/<\/div>$/, sheet('Order updates', sheetBody) + '</div>');
});

function systemDialog(inner) {
  return '<div class="overlay middle">' + inner + '</div>';
}

def('57-notification-ios', function () {
  const alert =
    '<div class="col" style="width:270px;border-radius:14px;background:var(--color-surface);border:1.5px dashed var(--color-line-strong);padding:18px 16px 0;gap:6px;align-items:center;text-align:center"><span class="t-label">“BDH” Would Like to Send You Notifications</span><span class="t-small">Notifications may include alerts, sounds and icon badges.</span><div class="row" style="width:100%;margin-top:12px;border-top:1.5px dashed var(--color-line-strong)"><span class="t-label grow" style="text-align:center;padding:12px 0">Don’t Allow</span><span class="t-label grow" style="text-align:center;padding:12px 0;border-left:1.5px dashed var(--color-line-strong)">Allow</span></div></div>';
  return window.BDH_SCREENS['21-order-confirmation']().replace(
    /<\/div>$/,
    systemDialog(
      alert + '<span class="t-small" style="color:var(--color-surface);margin-top:12px">System prompt (wireframe): shown only after “Turn on”</span>',
    ) + '</div>',
  );
});

def('58-notification-android', function () {
  const dialog =
    '<div class="col" style="width:300px;border-radius:28px;background:var(--color-surface);border:1.5px dashed var(--color-line-strong);padding:22px;gap:14px;align-items:center;text-align:center">' +
    I('bell', 24) +
    '<span class="t-label">Allow BDH to send you notifications?</span><span class="t-label" style="width:100%;padding:10px;border-radius:999px;border:1.5px dashed var(--color-line-strong)">Allow</span><span class="t-label" style="width:100%;padding:10px;border-radius:999px;border:1.5px dashed var(--color-line-strong)">Don’t allow</span></div>';
  return window.BDH_SCREENS['21-order-confirmation']().replace(
    /<\/div>$/,
    systemDialog(
      dialog +
        '<span class="t-small" style="color:var(--color-surface);margin-top:12px">Android 13+ system prompt (wireframe). Android 7–12: no prompt.</span>',
    ) + '</div>',
  );
});

def('59-push-samples', function () {
  const pushes = [
    ['now', 'Order #128 placed. Total ₨1,171 (cash on delivery).'],
    ['10 min ago', 'Order #128 is confirmed.'],
    ['1 h ago', 'Delivery for order #117 is ₨150. Total ₨1,260.'],
    ['Yesterday', 'Order #121 is on the way. Tracking number LE123456789.'],
    ['Mon', 'Order #109 was delivered. Thank you!'],
  ];
  return (
    '<div class="device lock">' +
    statusBar(true) +
    '<div class="col" style="align-items:center;margin:24px 0 28px"><span style="font-size:18px;font-weight:700;color:var(--color-on-deep)">Wednesday 19 November</span><span style="font-size:84px;line-height:92px;font-weight:800;color:var(--color-surface)">9:41</span></div><div class="col" style="gap:10px">' +
    pushes
      .map(function (p) {
        return (
          '<div class="push"><span data-mark="38" data-rounded></span><div class="col grow" style="gap:2px"><div class="row between"><span class="t-label">BDH</span><span class="t-small muted">' +
          p[0] +
          '</span></div><span class="t-small" style="font-weight:700">' +
          p[1] +
          '</span></div></div>'
        );
      })
      .join('') +
    '</div><p class="t-small" style="color:var(--color-on-deep-muted);text-align:center;margin-top:18px">Push samples: placed, confirmed, delivery charge set, shipped, delivered. Order updates only.</p></div>'
  );
});
