/** Runs the real gas/Code.js in memory with fake Apps Script services. */
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import vm from 'node:vm';

const CODE_URL = new URL('../../gas/Code.js', import.meta.url);

class FakeSheet {
  constructor(rows, maxCols = 26, maxRows = 1000) {
    this.rows = rows; this.maxCols = maxCols; this.maxRows = maxRows; this.reads = 0;
  }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
  getMaxRows() { return Math.max(this.maxRows, this.rows.length); }
  appendRow(r) { this.rows.push(r.map(cell)); }
  deleteRow(n) { this.rows.splice(n - 1, 1); }
  getDataRange() { return this.getRange(1, 1, Math.max(this.rows.length, 1), Math.max(this.getLastColumn(), 1)); }
  getRange(row, col, h = 1, w = 1) {
    if (row < 1 || col < 1 || row + h - 1 > this.getMaxRows() || col + w - 1 > this.maxCols) {
      throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
    }
    const sheet = this;
    const get = () => {
      sheet.reads++;
      return Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => (sheet.rows[row - 1 + i] || [])[col - 1 + j] ?? ''));
    };
    const set = (values) => values.forEach((r, i) => r.forEach((v, j) => {
      while (sheet.rows.length < row + i) sheet.rows.push([]);
      sheet.rows[row - 1 + i][col - 1 + j] = cell(v);
    }));
    return {
      getValues: get, getValue: () => get()[0][0], setValues: set, setValue: (v) => set([[v]]),
      createTextFinder: () => ({ matchEntireCell: () => ({ findNext: () => null }) })
    };
  }
}
/** Like Sheets: a leading apostrophe forces text and is not part of the value. */
function cell(v) {
  if (v === undefined || v === null) return '';
  return typeof v === 'string' && v[0] === "'" ? v.slice(1) : v;
}

export function createGas({ vehicles = [], bookings = [], names = [], settings = [], maxCols } = {}) {
  const store = new Map();
  const props = new Map();
  const lineMessages = [];
  const cache = {
    get: (k) => (store.has(k) ? store.get(k) : null),
    getAll: (ks) => Object.fromEntries(ks.filter((k) => store.has(k)).map((k) => [k, store.get(k)])),
    put: (k, v) => { store.set(k, String(v)); },
    putAll: (m) => Object.entries(m).forEach(([k, v]) => store.set(k, v)),
    remove: (k) => { store.delete(k); },
    removeAll: (ks) => ks.forEach((k) => store.delete(k))
  };
  const sheets = {};
  const ss = {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = new FakeSheet([], maxCols))
  };
  const sandbox = {
    console, Date,
    SpreadsheetApp: { openById: () => ss, flush() {} },
    CacheService: { getScriptCache: () => cache },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => props.get(k) ?? null,
      getProperties: () => Object.fromEntries(props),
      setProperty: (k, v) => { props.set(k, v); },
      deleteProperty: (k) => { props.delete(k); }
    }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => '' }) },
    Utilities: {
      getUuid: randomUUID, sleep() {},
      Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (_, t) => [...createHash('sha256').update(t).digest()].map((b) => (b > 127 ? b - 256 : b)),
      newBlob: (d) => ({ getBytes: () => Buffer.from(d), getDataAsString: () => Buffer.from(d).toString('utf8') }),
      gzip: (b) => ({ getBytes: () => gzipSync(b.getBytes()) }),
      ungzip: (b) => ({ getDataAsString: () => gunzipSync(b.getBytes()).toString('utf8') }),
      base64Encode: (b) => Buffer.from(b).toString('base64'),
      base64Decode: (t) => Buffer.from(t, 'base64'),
      formatDate: (d, tz, f) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
        return f.replace('dd', p.day).replace('MM', p.month).replace('yyyy', p.year).replace('HH', p.hour).replace('mm', p.minute);
      }
    },
    UrlFetchApp: { fetch: (_, o) => { lineMessages.push(JSON.parse(o.payload).messages[0].text); return { getResponseCode: () => 200, getContentText: () => '' }; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => t }) }
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(CODE_URL, 'utf8'), sandbox);
  sandbox.setupDatabase();
  vehicles.forEach((r) => sheets.Vehicles.appendRow(r));
  bookings.forEach((r) => sheets.Bookings.appendRow(r));
  names.forEach((r) => sheets.Name.appendRow(r));
  settings.forEach((r) => sheets.Settings.appendRow(r));
  let n = 0;
  const call = (action, args, token) => JSON.parse(sandbox.doPost({
    postData: { contents: JSON.stringify({ action, args, token, requestId: 'test-req-' + (++n) }) }
  }));
  return { call, sheets, store, props, lineMessages, gas: sandbox };
}

/** Vehicle row in sheet column order. */
export function vehicleRow(id, plate, extra = {}) {
  const row = [id, plate, '', 'EV', 'car@x', 'secret', 20000, 1000, 'P1', '2027-01-05', '', 'ACTIVE', '', '', '', '', 10000, '[]', '[]', '', 'EMD', 'ALL', 'NO'];
  Object.entries(extra).forEach(([i, v]) => { row[i] = v; });
  return row;
}
