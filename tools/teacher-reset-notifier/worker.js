'use strict';
const BASE = 'http://localhost:3001';
const PAGE = BASE + '/teacher/';
const NOTICE = 'pet-reset-pending';
const TEST = 'pet-reset-test';
const LEASE = 65000;
let queue = Promise.resolve();
function serialized(fn) {
  const next = queue.then(fn);
  queue = next.catch(() => {});
  return next;
}
function isTeacher(url) {
  try { const u = new URL(url); return u.origin === BASE && /^\/teacher(?:\/|$)/.test(u.pathname) && !/\/login(?:\.html)?$/.test(u.pathname); }
  catch (_) { return false; }
}
async function load() { return (await chrome.storage.session.get('state')).state || {count:0,tab:null,at:0}; }
async function save(state) { return chrome.storage.session.set({state}); }
async function notice(id, title, message) {
  if (await chrome.notifications.getPermissionLevel() !== 'granted') return false;
  await chrome.notifications.create(id, {type:'basic',iconUrl:'icon.png',title,message,priority:1});
  return true;
}
async function receive(count, tabId) {
  const state = await load(), now = Date.now();
  // Only one live teacher tab is authoritative; avoids duplicate or stale snapshots.
  if (state.tab !== null && state.tab !== tabId && now - state.at < LEASE) return;
  if (count === 0) await chrome.notifications.clear(NOTICE);
  else if (count > state.count) {
    await notice(NOTICE,'电子宠物 · 密码重置','有 '+count+' 条密码重置申请待审批，点击打开审批。');
  }
  await chrome.action.setBadgeText({text:count ? String(count) : ''});
  await chrome.action.setBadgeBackgroundColor({color:'#196B64'});
  await save({count,tab:tabId,at:now});
}
chrome.runtime.onMessage.addListener((m,s,reply) => {
  if (!m || m.type !== 'reset-count' || s.frameId !== 0 || !isTeacher(s.url) || !Number.isInteger(s.tab?.id) || !Number.isInteger(m.count) || m.count < 0 || m.count > 9999) return false;
  serialized(() => receive(m.count,s.tab.id)).then(() => reply({ok:true}), () => reply({ok:false}));
  return true;
});
chrome.tabs.onRemoved.addListener(id => {
  serialized(async () => { const s = await load(); if (s.tab === id) await save({...s,tab:null,at:0}); }).catch(()=>{});
});
chrome.action.onClicked.addListener(() => {
  serialized(() => notice(TEST,'电子宠物 · 测试提醒','密码重置提醒正常。这是一条测试消息。')).catch(()=>{});
});
chrome.notifications.onClicked.addListener(id => {
  if (id !== NOTICE && id !== TEST) return;
  serialized(async () => {
    await chrome.notifications.clear(id);
    if (id === TEST) return;
    const state = await load();
    if (state.tab !== null) {
      try {
        const tab = await chrome.tabs.get(state.tab);
        await chrome.tabs.update(tab.id,{active:true});
        await chrome.windows.update(tab.windowId,{focused:true});
        const result = await chrome.tabs.sendMessage(tab.id,{type:'open-reset'});
        if (result?.opened) return;
      } catch (_) {}
    }
    await chrome.tabs.create({url:PAGE});
  }).catch(()=>{});
});
