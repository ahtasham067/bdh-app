// BDH app design kit helpers: icons from the website's set (generated/icons.js), the app-icon mark,
// and the token tables of the design system sheet (generated/tokens.js). Sets window.BDH_READY when done.

function bdhIcon(name, size, strokeWidth, fill) {
  const glyph = window.BDH_ICONS[name];
  if (!glyph) throw new Error('No icon ' + name);
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="' +
    (fill || 'none') +
    '" stroke="currentColor" stroke-width="' +
    (strokeWidth || glyph.sw) +
    '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    glyph.body +
    '</svg>'
  );
}

function bdhMark(size, rounded) {
  const navy = getComputedStyle(document.documentElement).getPropertyValue('--color-pastel-navy').trim();
  const white = getComputedStyle(document.documentElement).getPropertyValue('--color-surface').trim();
  return (
    '<svg width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 64 64"><rect width="64" height="64"' +
    (rounded ? ' rx="14"' : '') +
    ' fill="' +
    navy +
    '"/><path d="' +
    window.BDH_LOGO_STROKES +
    '" fill="none" stroke="' +
    white +
    '" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  );
}

function bdhTokenTables() {
  const tokens = window.BDH_TOKENS;
  document.querySelectorAll('[data-token-table]').forEach(function (table) {
    const group = table.getAttribute('data-token-table');
    table.innerHTML = tokens.colors
      .filter(function (c) {
        return c.group === group;
      })
      .map(function (c) {
        return (
          '<div class="trow"><span class="sw" style="background:' +
          c.value +
          '"></span><span class="tname">' +
          c.name +
          '<br><code>' +
          c.token +
          '</code></span><code class="thex">' +
          c.value +
          '</code><span class="tuse">' +
          c.usage +
          '</span></div>'
        );
      })
      .join('');
  });
  document.querySelectorAll('[data-contrast-table]').forEach(function (table) {
    table.innerHTML = tokens.pairs
      .map(function (p) {
        return (
          '<div class="crow"><span class="cdemo" style="color:' +
          p.fgValue +
          ';background:' +
          p.bgValue +
          '">Aa ₨1,250</span><span class="cuse">' +
          p.use +
          '<br><code>' +
          p.fg.replace('--color-', '') +
          ' on ' +
          p.bg.replace('--color-', '') +
          '</code>' +
          (p.note ? '<br><em>' + p.note + '</em>' : '') +
          '</span><span class="cratio">' +
          p.ratio.toFixed(2) +
          ':1</span><span class="cneed">' +
          (p.kind === 'text' ? 'text ≥ 4.5' : 'UI ≥ 3') +
          '</span><span class="cres ' +
          (p.pass ? 'ok' : 'no') +
          '">' +
          (p.pass ? 'Pass' : 'Below') +
          '</span></div>'
        );
      })
      .join('');
  });
}

document.addEventListener('DOMContentLoaded', function () {
  // A page that builds its content in script (screen.html, contact.html, book.html) does it first.
  if (window.BDH_RENDER) window.BDH_RENDER();
  bdhTokenTables();
  document.querySelectorAll('[data-icon]').forEach(function (el) {
    el.classList.add('ic');
    el.innerHTML = bdhIcon(el.getAttribute('data-icon'), el.getAttribute('data-size') || 20, el.getAttribute('data-sw'), el.getAttribute('data-fill'));
  });
  document.querySelectorAll('[data-mark]').forEach(function (el) {
    el.innerHTML = bdhMark(el.getAttribute('data-mark'), el.hasAttribute('data-rounded'));
  });
  // Ready once the fonts (and the page's own waits, like its images) have loaded.
  Promise.all([document.fonts.ready, window.BDH_WAIT ? window.BDH_WAIT() : null]).then(function () {
    window.BDH_READY = true;
  });
});
