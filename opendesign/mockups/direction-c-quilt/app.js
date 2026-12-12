/* Direction C · Quilt poster — prototype interactions.
   No dependencies, no network. Controls mutate :root[data-*] tokens. */
(function () {
  "use strict";

  var root = document.documentElement;
  var UNIT = 1499;
  var MAX = 6;

  /* ── controls ─────────────────────────────────────────────────────── */
  var DEFAULTS = { accent: "pink", density: "comfortable", radius: "sharp", nav: "rail" };

  function setGroup(key, value) {
    root.setAttribute("data-" + key, value);
    document.querySelectorAll('.seg__btn[data-set="' + key + '"]').forEach(function (btn) {
      btn.setAttribute("aria-pressed", btn.dataset.value === value ? "true" : "false");
    });
  }

  document.querySelectorAll(".seg__btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setGroup(btn.dataset.set, btn.dataset.value);
    });
  });

  var resetBtn = document.querySelector("[data-reset-controls]");
  if (resetBtn) {
    resetBtn.addEventListener("click", function () {
      Object.keys(DEFAULTS).forEach(function (key) { setGroup(key, DEFAULTS[key]); });
      setMotion(true);
    });
  }

  /* ── motion switch ────────────────────────────────────────────────── */
  var motionBtn = document.querySelector("[data-motion-toggle]");
  function setMotion(on) {
    root.setAttribute("data-motion", on ? "on" : "off");
    motionBtn.setAttribute("aria-pressed", on ? "true" : "false");
    motionBtn.querySelector(".switch__text").textContent = on ? "On" : "Off";
  }
  if (motionBtn) {
    motionBtn.addEventListener("click", function () {
      setMotion(motionBtn.getAttribute("aria-pressed") !== "true");
    });
  }

  /* ── booking dialog ───────────────────────────────────────────────── */
  var form = document.getElementById("dlg-form");
  var success = document.getElementById("success");
  var dialog = document.querySelector(".dialog");
  var qtyOut = document.getElementById("qty");
  var qtyA = document.getElementById("qty-a");
  var totalOut = document.getElementById("total");
  var noteOut = document.getElementById("dlg-note");
  var okQty = document.getElementById("ok-qty");
  var okTotal = document.getElementById("ok-total");
  var qty = 2;

  function inr(n) { return "\u20B9" + n.toLocaleString("en-IN"); }

  function renderQty() {
    var total = inr(qty * UNIT);
    qtyOut.textContent = String(qty);
    qtyA.textContent = String(qty);
    totalOut.textContent = total;
    noteOut.textContent = qty + " ticket" + (qty === 1 ? "" : "s") + " \u00B7 " + total;
    okQty.textContent = String(qty);
    okTotal.textContent = total;
    var plus = document.querySelector('[data-step="1"]');
    var minus = document.querySelector('[data-step="-1"]');
    if (plus) { plus.disabled = qty >= MAX; }
    if (minus) { minus.disabled = qty <= 1; }
  }

  document.querySelectorAll("[data-step]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = Math.min(MAX, Math.max(1, qty + Number(btn.dataset.step)));
      if (next === qty) { return; }
      qty = next;
      renderQty();
    });
  });

  function showSuccess(on) {
    form.hidden = on;
    success.hidden = !on;
    if (on) {
      success.removeAttribute("data-live");
      void success.offsetWidth; /* restart the tear on repeat confirm */
      success.setAttribute("data-live", "on");
      dialog.setAttribute("aria-labelledby", "ok-title");
      document.getElementById("ok-title").focus({ preventScroll: true });
    } else {
      success.removeAttribute("data-live");
      dialog.setAttribute("aria-labelledby", "dlg-title");
      qty = 2;
      renderQty();
      document.getElementById("confirm").focus({ preventScroll: true });
    }
  }

  var confirmBtn = document.getElementById("confirm");
  if (confirmBtn) { confirmBtn.addEventListener("click", function () { showSuccess(true); }); }

  ["dlg-cancel", "dlg-close"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.addEventListener("click", function () { showSuccess(false); }); }
  });

  var backBtn = document.querySelector("[data-reset]");
  if (backBtn) { backBtn.addEventListener("click", function () { showSuccess(false); }); }

  renderQty();
})();
