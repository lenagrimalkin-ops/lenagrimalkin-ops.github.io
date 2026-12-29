/**
 * Telegram-бот: присланный email записывается в Google-таблицу, лист «Задача 2».
 * Работает на Google Apps Script, отдельный сервер не нужен.
 * Токен бота лежит только в свойствах скрипта (BOT_TOKEN), в коде его нет.
 * Порядок запуска: setup, публикация веб-приложения, адрес в WEBAPP_URL, connect.
 */
const SHEET_ID = '117TuoFHco7jZnibznO1NyflWgEcq7qgQaRT3B4OIMTM';
const WEBAPP_URL = ''; // адрес веб-приложения, заканчивается на /exec
const SHEET = 'Задача 2';
const EMAIL = /[a-z0-9](?:[a-z0-9._%+\-]{0,62}[a-z0-9_])?@(?:[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}/gi;
const MAX_PER_MESSAGE = 20;

function prop_(name) { return PropertiesService.getScriptProperties().getProperty(name); }

function doPost(e) {
  // HtmlService отвечает кодом 200. ContentService дал бы редирект, и Telegram слал бы сообщение повторно.
  const done = HtmlService.createHtmlOutput('ok');
  if (!e || !e.parameter || e.parameter.key !== prop_('HOOK_KEY')) return done;
  const update = JSON.parse(e.postData.contents);
  const msg = update.message;
  if (!msg || !msg.chat) return done;

  const cache = CacheService.getScriptCache();
  const id = 'u' + update.update_id;
  if (cache.get(id)) return done;

  try {
    const answer = reply_(msg.text || msg.caption || '');
    cache.put(id, '1', 21600);
    send_(msg.chat.id, answer);
  } catch (err) {
    console.error(err);
    send_(msg.chat.id, 'Не получилось записать адрес. Отправьте его ещё раз через минуту.');
  }
  return done;
}

function doGet() { return HtmlService.createHtmlOutput('Бот работает'); }

function reply_(text) {
  if (/^\/(start|help)/.test(text)) return 'Пришлите email, и я запишу его в таблицу.';
  const found = parse_(text);
  if (!found.length) return 'Не вижу здесь адреса. Пришлите email целиком, например name@example.com.';
  const res = save_(found);
  const lines = [];
  if (res.added.length) lines.push('Записал в таблицу: ' + res.added.join(', '));
  if (res.known.length) lines.push('Уже есть в таблице: ' + res.known.join(', '));
  return lines.join('\n');
}

function parse_(text) {
  const all = (text.match(EMAIL) || []).map(s => s.toLowerCase());
  return all.filter((s, i) => all.indexOf(s) === i && !/\.\./.test(s)).slice(0, MAX_PER_MESSAGE);
}

function save_(emails) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000); // два сообщения подряд не должны попасть в одну строку
  try {
    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET);
    const last = sheet.getLastRow();
    const have = last > 1 ? sheet.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0]).toLowerCase()) : [];
    const added = emails.filter(x => have.indexOf(x) < 0);
    if (added.length) {
      const now = Utilities.formatDate(new Date(), 'Europe/Moscow', 'dd.MM.yyyy HH:mm:ss');
      const range = sheet.getRange(last + 1, 1, added.length, 2);
      range.setNumberFormat('@'); // текст, чтобы адрес не превратился в формулу
      range.setValues(added.map(x => [x, now]));
      SpreadsheetApp.flush();
    }
    return { added: added, known: emails.filter(x => added.indexOf(x) < 0) };
  } finally { lock.releaseLock(); }
}

function send_(chat, text) { api_('sendMessage', { chat_id: chat, text: text, link_preview_options: { is_disabled: true } }); }

function api_(method, body) {
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + prop_('BOT_TOKEN') + '/' + method,
    { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
  return JSON.parse(r.getContentText());
}

/** Шаг 1: выдать разрешения и проверить токен и таблицу. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!prop_('HOOK_KEY')) props.setProperty('HOOK_KEY', Utilities.getUuid());
  const sheet = SpreadsheetApp.openById(SHEET_ID).getSheetByName(SHEET);
  const me = api_('getMe', {});
  console.log('Лист: ' + (sheet ? 'есть' : 'нет') + ', бот: ' + (me.ok ? '@' + me.result.username : 'токен не подошёл'));
}

/** Шаг 2: после публикации веб-приложения подключить к нему бота. */
function connect() {
  const url = WEBAPP_URL + '?key=' + encodeURIComponent(prop_('HOOK_KEY'));
  const r = api_('setWebhook', { url: url, allowed_updates: ['message'], max_connections: 5, drop_pending_updates: true });
  console.log(r.ok ? 'Бот подключён' : r.description);
}

function status() {
  const i = api_('getWebhookInfo', {}).result;
  console.log(JSON.stringify({ pending: i.pending_update_count, error: i.last_error_message || null }));
}
