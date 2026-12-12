/* ==========================================================================
   Gatepass · Direction B — prototype behaviour
   Controls, live filtering, the booking dialog, and the frame-03 backdrop.
   No dependencies, no network calls.
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var CAT_LABEL = {
    concert: 'Concert',
    conference: 'Conference',
    sports: 'Sports',
    theatre: 'Theatre',
    other: 'Other'
  };

  function inr(n) {
    return '₹' + Number(n).toLocaleString('en-IN');
  }

  function reduced() {
    return root.getAttribute('data-motion') === 'off' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* 1 · Controls --------------------------------------------------------- */
  var SEGMENTS = ['accent', 'density', 'radius', 'nav'];

  document.querySelectorAll('[data-set]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-set');
      if (SEGMENTS.indexOf(key) === -1) return;
      root.setAttribute('data-' + key, btn.getAttribute('data-value'));
      document.querySelectorAll('[data-set="' + key + '"]').forEach(function (peer) {
        var on = peer === btn;
        peer.classList.toggle('is-on', on);
        peer.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });

  var controls = document.querySelector('.controls');
  var controlsToggle = document.querySelector('[data-controls-toggle]');

  function collapseControls(collapsed) {
    controls.classList.toggle('is-collapsed', collapsed);
    controlsToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  if (controls && controlsToggle) {
    controlsToggle.addEventListener('click', function () {
      collapseControls(!controls.classList.contains('is-collapsed'));
    });
    if (window.innerWidth < 720 || window.innerHeight < 720) collapseControls(true);
  }

  var motionBtn = document.querySelector('[data-motion]');
  if (motionBtn) {
    var motionText = motionBtn.querySelector('.switch-text');
    motionBtn.addEventListener('click', function () {
      var on = motionBtn.getAttribute('aria-checked') !== 'true';
      motionBtn.setAttribute('aria-checked', on ? 'true' : 'false');
      root.setAttribute('data-motion', on ? 'on' : 'off');
      if (motionText) motionText.textContent = on ? 'On' : 'Off';
    });
  }

  /* 2 · Fit the 1280 dashboard into whatever column it lands in ---------- */
  var deskFrame = document.querySelector('[data-desk-frame]');
  var deskCanvas = deskFrame ? deskFrame.querySelector('.canvas--desktop') : null;

  function fitDesktop() {
    if (!deskFrame || !deskCanvas) return;
    var scale = Math.min(1, deskFrame.clientWidth / 1280);
    deskCanvas.style.zoom = scale.toFixed(4);
  }
  fitDesktop();
  window.addEventListener('resize', fitDesktop);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDesktop);

  /* 3 · Frame 03 backdrop: a scaled, inert copy of the real dashboard ---- */
  var desktopShell = document.querySelector('[data-canvas="desktop"] .app-shell');
  var behind = document.querySelector('[data-behind]');

  if (desktopShell && behind) {
    var scaleWrap = document.createElement('div');
    scaleWrap.className = 'behind-scale';
    var clone = desktopShell.cloneNode(true);
    clone.querySelectorAll('[id]').forEach(function (node) { node.removeAttribute('id'); });
    clone.querySelectorAll('[data-screen]').forEach(function (node) { node.removeAttribute('data-screen'); });
    clone.querySelectorAll('[data-search]').forEach(function (node) {
      node.removeAttribute('data-search');
      if ('value' in node) node.value = '';
    });
    clone.setAttribute('inert', '');
    clone.setAttribute('aria-hidden', 'true');
    scaleWrap.appendChild(clone);
    behind.appendChild(scaleWrap);
  }

  /* 4 · Nav active state ------------------------------------------------- */
  document.querySelectorAll('[data-navgroup]').forEach(function (group) {
    var items = Array.prototype.slice.call(group.querySelectorAll('.nav-item, .dnav-item'));
    items.forEach(function (item) {
      item.addEventListener('click', function () {
        items.forEach(function (peer) {
          var on = peer === item;
          peer.classList.toggle('is-active', on);
          if (on) peer.setAttribute('aria-current', 'page');
          else peer.removeAttribute('aria-current');
        });
      });
    });
  });

  /* 5 · Search + category filtering, per screen -------------------------- */
  function initScreen(screen) {
    var input = screen.querySelector('[data-search]');
    var grid = screen.querySelector('[data-grid]');
    if (!input || !grid) return;
    var chips = Array.prototype.slice.call(screen.querySelectorAll('[data-chip]'));
    var cards = Array.prototype.slice.call(grid.querySelectorAll('[data-event]'));
    var counts = Array.prototype.slice.call(screen.querySelectorAll('[data-count]'));
    var empty = screen.querySelector('[data-empty]');
    var clears = Array.prototype.slice.call(screen.querySelectorAll('[data-clear]'));
    var category = 'all';

    function paint() {
      var query = input.value.trim().toLowerCase();
      var shown = 0;

      cards.forEach(function (card) {
        var okCategory = category === 'all' || card.getAttribute('data-cat') === category;
        var okQuery = !query || (card.getAttribute('data-search') || '').indexOf(query) !== -1;
        var show = okCategory && okQuery;
        card.hidden = !show;
        if (show) shown += 1;
      });

      counts.forEach(function (el) {
        el.textContent = 'Showing ' + (shown ? '1–' + shown : '0') + ' of ' + shown + ' events';
      });
      if (empty) empty.hidden = shown !== 0;
    }

    function selectCategory(next) {
      category = next;
      chips.forEach(function (chip) {
        var on = chip.getAttribute('data-chip') === next;
        chip.classList.toggle('is-active', on);
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      paint();
    }

    input.addEventListener('input', paint);
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () { selectCategory(chip.getAttribute('data-chip')); });
    });
    clears.forEach(function (btn) {
      btn.addEventListener('click', function () {
        input.value = '';
        selectCategory('all');
        input.focus();
      });
    });
  }

  document.querySelectorAll('[data-screen]').forEach(initScreen);

  /* 6 · Booking dialog --------------------------------------------------- */
  function createBooking(dialog, options) {
    if (!dialog) return null;
    options = options || {};

    var price = Number(dialog.getAttribute('data-price') || 1499);
    var maxTickets = Number(dialog.getAttribute('data-max') || 8);
    var seats = Number(dialog.getAttribute('data-seats') || 2);
    var context = {
      name: 'Neon Nights: Synthwave Live',
      date: '14 Feb 2027 · 7:00 PM',
      venue: 'Jawahar Kala Kendra, Jaipur',
      category: 'concert',
      left: 240
    };

    var seatOut = dialog.querySelector('[data-seat-count]');
    var lineOut = dialog.querySelector('[data-line]');
    var totalOut = dialog.querySelector('[data-total]');
    var unitOut = dialog.querySelector('[data-unit]');
    var stepDown = dialog.querySelector('[data-step="-1"]');
    var stepUp = dialog.querySelector('[data-step="1"]');
    var confirmBtn = dialog.querySelector('[data-confirm]');
    var resetBtn = dialog.querySelector('[data-reset]');
    var successTitle = dialog.querySelector('[data-success-title]');
    var successMeta = dialog.querySelector('[data-success-meta]');
    var peel = dialog.querySelector('[data-peel]');
    var successRegion = dialog.querySelector('[data-success]');

    function render() {
      seats = Math.max(1, Math.min(maxTickets, seats));
      if (seatOut) seatOut.textContent = String(seats);
      if (lineOut) lineOut.textContent = seats + ' × ' + inr(price);
      if (totalOut) totalOut.textContent = inr(seats * price);
      if (stepDown) stepDown.disabled = seats <= 1;
      if (stepUp) stepUp.disabled = seats >= maxTickets;
      if (unitOut) {
        unitOut.textContent = inr(price) + ' each · ' +
          (context.left > 0 ? context.left + ' seats available' : 'no seats left');
      }
    }

    function reset() {
      seats = 2;
      dialog.classList.remove('is-confirmed');
      if (peel) peel.classList.remove('is-peeling');
      if (successRegion) successRegion.setAttribute('aria-hidden', 'true');
      render();
    }

    function setContext(next) {
      Object.keys(next || {}).forEach(function (key) { context[key] = next[key]; });
      if (next && typeof next.price === 'number') price = next.price;
      if (next && typeof next.left === 'number') {
        context.left = next.left;
        maxTickets = Math.max(1, Math.min(8, next.left || 8));
      }
      if (next && typeof next.max === 'number') maxTickets = Math.max(1, next.max);

      var kicker = dialog.querySelector('[data-overlay-date]');
      var title = dialog.querySelector('[data-overlay-title]');
      var venue = dialog.querySelector('[data-overlay-venue]');
      var chip = dialog.querySelector('[data-overlay-chip]');
      var art = dialog.querySelector('[data-art]');

      if (kicker) kicker.textContent = context.date + ' IST';
      if (title) title.textContent = context.name;
      if (venue) venue.textContent = context.venue;
      if (chip) chip.textContent = (CAT_LABEL[context.category] || 'Event') + ' · Jaipur';
      if (art) art.setAttribute('data-cat', context.category);
      reset();
    }

    if (stepDown) {
      stepDown.addEventListener('click', function () { seats -= 1; render(); });
    }
    if (stepUp) {
      stepUp.addEventListener('click', function () { seats += 1; render(); });
    }

    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        dialog.classList.add('is-confirmed');
        if (successRegion) successRegion.setAttribute('aria-hidden', 'false');
        if (successTitle) successTitle.textContent = context.name;
        if (successMeta) {
          successMeta.textContent = context.date + ' IST · ' + seats +
            (seats === 1 ? ' ticket' : ' tickets') + ' · ' + inr(seats * price);
        }
        if (peel && !reduced()) {
          peel.classList.remove('is-peeling');
          void peel.offsetWidth;
          peel.classList.add('is-peeling');
          window.setTimeout(function () { peel.classList.remove('is-peeling'); }, 1300);
        }
        var done = dialog.querySelector('[data-view-bookings]');
        if (done) done.focus();
      });
    }

    if (resetBtn) resetBtn.addEventListener('click', function () { reset(); if (confirmBtn) confirmBtn.focus(); });

    var viewBookings = dialog.querySelector('[data-view-bookings]');
    if (viewBookings && options.onViewBookings) {
      viewBookings.addEventListener('click', options.onViewBookings);
    }

    render();
    return { setContext: setContext, reset: reset };
  }

  var overlay = document.querySelector('[data-overlay]');
  var overlayDialog = overlay ? overlay.querySelector('[data-booking]') : null;
  var lastFocus = null;
  var closeTimer = null;

  var booking = createBooking(overlayDialog, {
    onViewBookings: function () {
      closeOverlay();
      var target = document.getElementById('frame-4');
      if (target) target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
    }
  });

  function openOverlay(card) {
    if (!overlay || !booking) return;
    lastFocus = document.activeElement;

    var next = {
      name: 'Neon Nights: Synthwave Live',
      date: '14 Feb 2027 · 7:00 PM',
      venue: 'Jawahar Kala Kendra, Jaipur',
      category: 'concert',
      left: 240,
      price: 1499
    };
    if (card) {
      next = {
        name: card.getAttribute('data-name') || next.name,
        date: card.getAttribute('data-date') || next.date,
        venue: card.getAttribute('data-venue') || next.venue,
        category: card.getAttribute('data-cat') || next.category,
        left: Number(card.getAttribute('data-left') || 8),
        price: Number(card.getAttribute('data-price') || 1499)
      };
    }
    booking.setContext(next);

    if (closeTimer) { window.clearTimeout(closeTimer); closeTimer = null; }
    overlay.hidden = false;
    document.body.classList.add('is-locked');
    void overlay.offsetWidth;
    overlay.classList.add('is-open');

    var closeBtn = overlay.querySelector('[data-close]');
    if (closeBtn) closeBtn.focus();
  }

  function closeOverlay() {
    if (!overlay) return;
    overlay.classList.remove('is-open');
    document.body.classList.remove('is-locked');
    if (closeTimer) window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(function () { overlay.hidden = true; }, reduced() ? 0 : 260);
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  document.querySelectorAll('[data-book]').forEach(function (btn) {
    if (btn.closest('[data-behind]')) return;
    btn.addEventListener('click', function () {
      openOverlay(btn.closest('[data-event]'));
    });
  });

  if (overlay) {
    overlay.querySelectorAll('[data-close]').forEach(function (el) {
      el.addEventListener('click', closeOverlay);
    });

    overlay.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeOverlay();
        return;
      }
      if (event.key !== 'Tab' || !overlayDialog) return;
      var focusables = Array.prototype.slice
        .call(overlayDialog.querySelectorAll('button:not([disabled]), a[href], input, select, [tabindex]:not([tabindex="-1"])'))
        .filter(function (el) { return el.getClientRects().length > 0; });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && overlay && !overlay.hidden) closeOverlay();
  });
})();
