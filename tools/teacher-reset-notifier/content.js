'use strict';
// Only observe the teacher page's existing badge. No network requests or credentials.
(() => {
  if (location.origin !== 'http://localhost:3001' || !/^\/teacher(?:\/|$)/.test(location.pathname)) return;
  const badge = document.getElementById('pwd-reset-badge');
  const button = document.getElementById('btn-pwd-reset-queue');
  if (!badge || !button) return;
  let delay;
  function report() {
    const value = badge.textContent.trim();
    if (!/^\d{1,4}$/.test(value)) return;
    chrome.runtime.sendMessage({type:'reset-count', count:Number(value)}).catch(() => {});
  }
  const observer = new MutationObserver(() => {
    clearTimeout(delay);
    delay = setTimeout(report, 800);
  });
  observer.observe(badge, {childList:true, characterData:true, subtree:true});
  delay = setTimeout(report, 2500);
  // Local extension heartbeat only; no requests to the pet server.
  const heartbeat = setInterval(report, 20000);
  chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message.type !== 'open-reset') return;
    button.click();
    reply({opened:true});
  });
  window.addEventListener('pagehide', e => {
    if (!e.persisted) { observer.disconnect(); clearInterval(heartbeat); clearTimeout(delay); }
  });
})();
