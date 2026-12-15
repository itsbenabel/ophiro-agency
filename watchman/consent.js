/* Watchman analytics and cookie consent.
   Google Analytics 4 loads only after a visitor clicks Accept. Until then no
   Google script loads and no analytics cookies are set. Events fired before a
   choice are held in memory and sent only if the visitor accepts.
   Set GA4_ID to your Measurement ID (G-XXXXXXX) to switch it on. While it is a
   placeholder, nothing loads, no banner shows and the "Cookie settings" links hide. */
(function () {
  var GA4_ID = "{{GA4_MEASUREMENT_ID}}";
  var KEY = "watchman_consent_v1";
  var enabled = /^G-[A-Z0-9]+$/.test(GA4_ID);
  var queue = [], loaded = false;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }

  function choice() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  function load() {
    if (loaded) return; loaded = true;
    gtag("js", new Date());
    gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    /* Send the page without its query string, so purchase references never reach Google. */
    gtag("config", GA4_ID, { page_location: location.origin + location.pathname, page_title: document.title });
    var s = document.createElement("script");
    s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA4_ID);
    document.head.appendChild(s);
    queue.forEach(function (e) { gtag("event", e[0], e[1]); }); queue = [];
  }

  window.watchmanTrack = function (name, props) {
    if (!enabled) return;
    var c = choice();
    if (c === "granted") { load(); gtag("event", name, props || {}); }
    else if (c !== "denied") queue.push([name, props || {}]);
  };

  function banner() {
    if (document.getElementById("wm-consent")) return;
    var b = document.createElement("div");
    b.id = "wm-consent"; b.setAttribute("role", "region"); b.setAttribute("aria-label", "Cookie choice");
    b.innerHTML =
      '<p>Can we use analytics cookies to see how people use these pages? It helps us improve Watchman. No advertising cookies. <a href="/privacy/#cookies">Privacy notice</a></p>' +
      '<div><button type="button" data-c="denied">Reject</button><button type="button" data-c="granted">Accept</button></div>';
    b.addEventListener("click", function (e) {
      var v = e.target.getAttribute && e.target.getAttribute("data-c");
      if (!v) return;
      save(v); b.remove();
      if (v === "granted") load(); else { queue = []; if (loaded) gtag("consent", "update", { analytics_storage: "denied" }); }
    });
    document.body.appendChild(b);
  }

  var css =
    "#wm-consent{position:fixed;left:16px;right:16px;bottom:16px;z-index:1000;max-width:640px;margin:0 auto;display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#fff;color:#0b1d3a;border:1px solid #e2e2dc;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.12);padding:14px 16px;font:15px/1.5 Inter,system-ui,sans-serif}" +
    "#wm-consent p{margin:0;flex:1 1 260px}#wm-consent a{color:#1f6a9e}" +
    "#wm-consent div{display:flex;gap:8px}" +
    "#wm-consent button{font:inherit;font-weight:600;min-height:44px;padding:0 18px;border-radius:10px;cursor:pointer;border:1px solid #1f6a9e}" +
    "#wm-consent [data-c=denied]{background:#fff;color:#1f6a9e}#wm-consent [data-c=granted]{background:#1f6a9e;color:#fff}" +
    "#wm-consent button:focus-visible{outline:3px solid #1f5fbf;outline-offset:2px}";

  document.addEventListener("DOMContentLoaded", function () {
    var links = document.querySelectorAll("[data-cookie-settings]");
    if (!enabled) { links.forEach(function (a) { a.hidden = true; }); return; }
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    links.forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); banner(); }); });
    var c = choice();
    if (c === "granted") load();
    else if (c !== "denied") banner();
  });
})();
