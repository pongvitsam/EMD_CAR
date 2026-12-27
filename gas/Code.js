const SHEET_ID = '1W5XJ6_JIFr4UHSLWsjb_YfpbF6He7Crz7Vrcdbbqaw8';
const DRIVE_FOLDER_ID = '1R7JySsplPoCZI_Kjq51GAukOKUAzJhKz'; 
const ADMIN_EMAIL = 'admin@yourdomain.com';
const APP_DATA_CACHE_KEY = 'APP_DATA_V5';
const APP_DATA_CORE_CACHE_KEY = 'APP_DATA_CORE_V5';
const APP_LOGS_CACHE_KEY = 'APP_LOGS_V1';
const LEGACY_APP_DATA_CACHE_KEY = 'APP_DATA_V1';
const SCHEMA_READY_CACHE_KEY = 'SCHEMA_READY_V5';
const DEMO_CAR_BOOKER_NAME = 'พนักงานการไฟฟ้า';
const DEMO_CAR_CALENDAR_COLOR = '#9ca3af';
const COMPANY_CALENDAR_ONLY_DEST = 'งาน กปภ.';
// ต้องนานกว่ารอบ trigger 15 นาที (deliveryReminderCheck) ที่คอยอุ่นแคช เพื่อไม่ให้ผู้ใช้เจอแคชเย็น
const CACHE_TTL_SEC = 1500;
const APP_DATA_VERSION_KEY = 'APP_DATA_VERSION';
const SESSION_PRUNE_LOGIN_MAX = 3;
const VEHICLE_REMARKS_MAX_LEN = 500;
const LOGS_CACHE_TTL_SEC = 180;
const CACHE_ITEM_MAX = 90000;
const ADMIN_SESSION_CACHE_PREFIX = 'ADMIN_SESSION_';
const EMD_SESSION_CACHE_PREFIX = 'EMD_SESSION_';
const COMPANY_SESSION_CACHE_PREFIX = 'COMPANY_SESSION_';
const LINE_REMINDER_CACHE_PREFIX = 'LINE_REMINDER_';
const LINE_MESSAGE_FOOTER = '\n\nสามารถดูตารางการใช้รถทั้งหมดได้ ที่ https://pongvitsam.github.io/EMD_CAR/\nlog in ด้วยรหัส TC และกรุณานำรถมาส่งก่อนถึงเวลาอย่างน้อย 3 ชั่วโมง';
const EMD_ACCESS_CODE = 'emd2';
const COMPANY_USERNAME = 'tc';
const COMPANY_BOOKING_VISIBLE_FROM = '2026-07-29';
const COMPANY_VISIBLE_VEHICLE_GROUP = 'pwa';
const SESSION_TTL_SEC = 21600;
const SESSION_PROP_PREFIX = 'SESS_';
const VEHICLE_HEADERS = ['Vehicle_ID', 'ทะเบียน', 'รูปรถ(URL)', 'ประเภท', 'Email', 'Password', 'ระยะ Service (km)', 'ไมล์ล่าสุด (km)', 'จุดจอดล่าสุด', 'พรบ.หมดอายุ', 'หมายเหตุ', 'สถานะ', 'วันคืนรถ/หมดสัญญา', 'วันที่เช็คระยะล่าสุด', 'กม.เช็คระยะล่าสุด', 'ผู้นำเข้าเช็คระยะ', 'ระยะกม.ต่อรอบ', 'ประวัติเช็คระยะ(JSON)', 'แผนรอบถัดไป(JSON)', 'หมายเหตุบำรุงรักษา', 'ManagedBy', 'VehicleGroup', 'TcLineNotify'];
const DEFAULT_VEHICLE_GROUP_ALL = 'ALL';
const VEHICLE_GROUP_HEADERS = ['Group_ID', 'ชื่อกลุ่ม', 'คำค้นงาน(JSON)', 'ลำดับ', 'ระบบ'];
const DEFAULT_SERVICE_INTERVAL_KM = 10000;

function getSpreadsheet_() {
  return SpreadsheetApp.openById(SHEET_ID);
}

function getSheetOrThrow_(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('ไม่พบชีต: ' + sheetName);
  return sheet;
}

function parseLocalDateTimeSafe_(val) {
  const clean = String(val || '').trim().replace('T', ' ').replace(/-/g, '/');
  const match = clean.match(/^(\d{1,4})\/(\d{1,2})\/(\d{1,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return 0;

  const first = match[1];
  let year;
  let month;
  let day;
  if (first.length === 4) {
    year = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    day = parseInt(match[3], 10);
  } else {
    day = parseInt(match[1], 10);
    month = parseInt(match[2], 10);
    year = parseInt(match[3], 10);
  }
  if (year >= 2400) year -= 543;

  const hour = parseInt(match[4] || '0', 10);
  const minute = parseInt(match[5] || '0', 10);
  const second = parseInt(match[6] || '0', 10);
  const d = new Date(year, month - 1, day, hour, minute, second);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return 0;
  return d.getTime();
}

function parseTimeSafe_(val) {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  const s = String(val).trim();
  if (!s) return 0;
  if (s.endsWith('Z') || /([+-]\d{2}:\d{2})$/.test(s)) {
    const dIso = new Date(s);
    if (!isNaN(dIso.getTime())) return dIso.getTime();
  }
  const localTime = parseLocalDateTimeSafe_(s);
  if (localTime) return localTime;
  let clean = s.replace('T', ' ').replace(/-/g, '/');
  if (clean.length === 16) clean += ':00';
  const d = new Date(clean);
  if (!isNaN(d.getTime())) return d.getTime();
  const fallback = new Date(s);
  return isNaN(fallback.getTime()) ? 0 : fallback.getTime();
}

function hasInputValue_(value) {
  return value !== undefined && value !== null && String(value).trim() !== '';
}

function parseMileageNumberStrict_(value) {
  if (!hasInputValue_(value)) return null;
  const raw = String(value).trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) return null;
  const text = raw.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  return isFinite(n) ? n : null;
}

function normalizePlateKey_(value) {
  return String(value || '').trim().toUpperCase().replace(/[^0-9A-Z\u0E00-\u0E7F]/g, '');
}

function validateBookingMileage_(form, bData, newStart, newEnd) {
  const hasStart = hasInputValue_(form.startMile);
  const hasEnd = hasInputValue_(form.endMile);
  const startMile = parseMileageNumberStrict_(form.startMile);
  const endMile = parseMileageNumberStrict_(form.endMile);

  if (hasStart && (startMile === null || startMile <= 0)) {
    return { success: false, msg: 'ไมล์ก่อนใช้ต้องเป็นตัวเลขมากกว่า 0' };
  }
  if (hasEnd && (endMile === null || endMile <= 0)) {
    return { success: false, msg: 'ไมล์หลังใช้ต้องเป็นตัวเลขมากกว่า 0' };
  }
  if (startMile !== null && endMile !== null && startMile > endMile) {
    return { success: false, msg: 'ไมล์ก่อนใช้ต้องไม่มากกว่าไมล์หลังใช้' };
  }

  const plateKey = normalizePlateKey_(form.plate);
  const formId = String(form.id || '').trim();
  const candidates = [];
  if (startMile !== null) candidates.push({ label: 'ไมล์ก่อนใช้', value: startMile });
  if (endMile !== null) candidates.push({ label: 'ไมล์หลังใช้', value: endMile });

  if (plateKey && candidates.length) {
    for (let i = 1; i < bData.length; i++) {
      if (String(bData[i][0]).trim() === formId) continue;
      if (normalizePlateKey_(bData[i][1]) !== plateKey) continue;

      const exStart = parseTimeSafe_(bData[i][5]);
      const exEnd = parseTimeSafe_(bData[i][6]);
      if (!exStart || !exEnd || !(newStart < exEnd && newEnd > exStart)) continue;

      const existing = [
        { label: 'ไมล์ก่อนใช้', value: parseMileageNumberStrict_(bData[i][10]) },
        { label: 'ไมล์หลังใช้', value: parseMileageNumberStrict_(bData[i][11]) }
      ].filter(row => row.value !== null);

      for (const candidate of candidates) {
        const matched = existing.find(row => row.value === candidate.value);
        if (matched) {
          const userName = String((bData[i][2] || '') + ' ' + (bData[i][3] || '')).trim() || 'ผู้ใช้งานก่อนหน้า';
          return {
            success: false,
            msg: `${candidate.label} ${candidate.value.toLocaleString('th-TH')} ซ้ำกับ${matched.label}ของ ${userName} ในช่วงเวลาใช้งานเดียวกัน`
          };
        }
      }
    }
  }

  return {
    success: true,
    startMile: startMile === null ? '' : startMile,
    endMile: endMile === null ? '' : endMile
  };
}

function cacheChunkKeys_(key, n) {
  const keys = [key];
  const count = n || 20;
  for (let i = 0; i < count; i++) keys.push(key + '_' + i);
  return keys;
}

function removeCachedText_(cache, key) {
  try {
    const meta = cache.get(key);
    let n = 20;
    if (meta && meta.indexOf('C:') === 0) n = parseInt(meta.substring(2), 10) || 20;
    cache.removeAll(cacheChunkKeys_(key, n));
  } catch (err) {
    try { cache.remove(key); } catch (e2) {}
  }
}

function readAppDataVersion_(cache) {
  try { return cache.get(APP_DATA_VERSION_KEY) || ''; } catch (err) { return ''; }
}

function clearAppCache_() {
  // ให้ค่าที่เพิ่งแก้ลงชีตจริงก่อนล้างแคช มิฉะนั้นคำขออื่นอาจอ่านค่าเก่ากลับมาเก็บ
  try { SpreadsheetApp.flush(); } catch (err) {}
  const cache = CacheService.getScriptCache();
  // เปลี่ยนเวอร์ชันก่อน เพื่อให้การอ่านชีตที่เริ่มไปแล้วไม่เขียนข้อมูลเก่าทับแคช
  try { cache.put(APP_DATA_VERSION_KEY, Utilities.getUuid(), 21600); } catch (err) {}
  removeCachedText_(cache, APP_DATA_CACHE_KEY);
  removeCachedText_(cache, APP_DATA_CORE_CACHE_KEY);
  cache.remove(APP_LOGS_CACHE_KEY);
  cache.remove(LEGACY_APP_DATA_CACHE_KEY);
}

function readTable_(sheet, width) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 1) return [];
  const cols = width || Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, lastRow, cols).getValues();
}

function mutateAppDataCache_(mutator) {
  const cache = CacheService.getScriptCache();
  const keys = [APP_DATA_CACHE_KEY, APP_DATA_CORE_CACHE_KEY];
  let failed = false;
  let updated = 0;
  try { cache.put(APP_DATA_VERSION_KEY, Utilities.getUuid(), 21600); } catch (err) {}
  for (let k = 0; k < keys.length; k++) {
    const key = keys[k];
    const payload = readAppDataCache_(cache, key);
    if (!payload) continue;
    try {
      mutator(payload);
      if (key === APP_DATA_CORE_CACHE_KEY) payload.logs = [];
      if (!writeAppDataCache_(cache, key, JSON.stringify(payload), CACHE_TTL_SEC)) failed = true;
      else updated++;
    } catch (err) {
      failed = true;
    }
  }
  try { cache.remove(APP_LOGS_CACHE_KEY); } catch (err) {}
  if (failed) clearAppCache_();
  return updated;
}

function upsertBookingCache_(booking, vehiclePatch) {
  return mutateAppDataCache_(function (payload) {
    const list = payload.bookings || [];
    const id = String(booking && booking.id || '');
    let found = false;
    for (let i = 0; i < list.length; i++) {
      if (String(list[i].id) === id) {
        list[i] = Object.assign({}, list[i], booking);
        found = true;
        break;
      }
    }
    if (!found) list.push(booking);
    payload.bookings = list;
    if (!vehiclePatch || !vehiclePatch.plate) return;
    const vehicles = payload.vehicles || [];
    for (let i = 0; i < vehicles.length; i++) {
      if (String(vehicles[i].plate).trim() !== String(vehiclePatch.plate).trim()) continue;
      if (vehiclePatch.currentMile != null && vehiclePatch.currentMile !== '') {
        vehicles[i].currentMile = vehiclePatch.currentMile;
      }
      if (vehiclePatch.parkingSpot) vehicles[i].parkingSpot = vehiclePatch.parkingSpot;
      break;
    }
  });
}

function withDataLock_(fn) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(12000);
  } catch (err) {
    throw new Error('ระบบกำลังบันทึกรายการอื่นอยู่ กรุณาลองใหม่อีกครั้ง');
  }
  try {
    const result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
}

function removeBookingCache_(id) {
  return mutateAppDataCache_(function (payload) {
    payload.bookings = (payload.bookings || []).filter(function (b) {
      return String(b.id) !== String(id);
    });
  });
}

function putCacheSafe_(cache, key, value, ttlSec) {
  try {
    const text = String(value || '');
    if (text.length > CACHE_ITEM_MAX) return false;
    cache.put(key, text, ttlSec);
    return true;
  } catch (err) {
    return false;
  }
}

function putCachedText_(cache, key, text, ttlSec) {
  const value = String(text || '');
  if (value.length <= CACHE_ITEM_MAX) return putCacheSafe_(cache, key, value, ttlSec);
  const n = Math.ceil(value.length / CACHE_ITEM_MAX);
  const map = {};
  map[key] = 'C:' + n;
  for (let i = 0; i < n; i++) {
    map[key + '_' + i] = value.substring(i * CACHE_ITEM_MAX, (i + 1) * CACHE_ITEM_MAX);
  }
  try {
    cache.putAll(map, ttlSec);
    return true;
  } catch (err) {
    return false;
  }
}

function getCachedText_(cache, key) {
  try {
    const meta = cache.get(key);
    if (meta == null) return null;
    if (meta.indexOf('C:') !== 0) return meta;
    const n = parseInt(meta.substring(2), 10);
    if (!n || n < 2) return null;
    const keys = [];
    for (let i = 0; i < n; i++) keys.push(key + '_' + i);
    const parts = cache.getAll(keys);
    let out = '';
    for (let i = 0; i < n; i++) {
      if (parts[keys[i]] == null) return null;
      out += parts[keys[i]];
    }
    return out;
  } catch (err) {
    return null;
  }
}

function compressJsonForCache_(jsonText) {
  try {
    const gzB64 = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(jsonText, 'application/json')).getBytes());
    if (gzB64 && gzB64.length < jsonText.length) return 'Z:' + gzB64;
  } catch (err) {}
  return 'J:' + jsonText;
}

function parseCachedJson_(raw) {
  if (!raw) return null;
  try {
    if (raw.indexOf('Z:') === 0) {
      const bytes = Utilities.base64Decode(raw.substring(2));
      const jsonText = Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip')).getDataAsString();
      return JSON.parse(jsonText);
    }
    if (raw.indexOf('J:') === 0) return JSON.parse(raw.substring(2));
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function writeAppDataCache_(cache, key, jsonText, ttlSec) {
  return putCachedText_(cache, key, compressJsonForCache_(jsonText), ttlSec);
}

function readAppDataCache_(cache, key) {
  return parseCachedJson_(getCachedText_(cache, key));
}

function isSchemaReady_() {
  try {
    return CacheService.getScriptCache().get(SCHEMA_READY_CACHE_KEY) === '1';
  } catch (err) {
    return false;
  }
}

function markSchemaReady_() {
  try {
    CacheService.getScriptCache().put(SCHEMA_READY_CACHE_KEY, '1', 21600);
  } catch (err) {}
}

function sessionCachePrefix_(role) {
  if (role === 'ADMIN') return ADMIN_SESSION_CACHE_PREFIX;
  if (role === 'EMD') return EMD_SESSION_CACHE_PREFIX;
  return COMPANY_SESSION_CACHE_PREFIX;
}

function pruneExpiredProperties_(maxDeletes) {
  try {
    const props = PropertiesService.getScriptProperties();
    const all = props.getProperties();
    const now = Date.now();
    let deleted = 0;
    const keys = Object.keys(all);
    for (let i = 0; i < keys.length && deleted < maxDeletes; i++) {
      const key = keys[i];
      let expired = false;
      if (key.indexOf(SESSION_PROP_PREFIX) === 0) {
        try {
          const data = JSON.parse(all[key]);
          expired = !data || !data.exp || now > Number(data.exp);
        } catch (err) {
          expired = true;
        }
      } else if (key.indexOf(LINE_REMINDER_CACHE_PREFIX) === 0) {
        // ค่าที่เก็บคือเวลาเริ่มจอง — ผ่านไปแล้ว 1 วันไม่ต้องใช้กันส่งซ้ำอีก
        const startMs = Number(all[key]);
        expired = startMs > 0 && now > startMs + 86400000;
      }
      if (!expired) continue;
      props.deleteProperty(key);
      deleted++;
    }
    return deleted;
  } catch (err) {
    return 0;
  }
}

function writeSession_(token, role) {
  if (!token || !role) return;
  const expiresAt = Date.now() + (SESSION_TTL_SEC * 1000);
  try {
    CacheService.getScriptCache().put(sessionCachePrefix_(role) + token, '1', SESSION_TTL_SEC);
  } catch (err) {}
  try {
    PropertiesService.getScriptProperties().setProperty(
      SESSION_PROP_PREFIX + token,
      JSON.stringify({ role: role, exp: expiresAt })
    );
  } catch (err) {}
}

function createSessionToken_(role) {
  // การลบทีละ key ช้า จึงลบเพียงเล็กน้อยตอนล็อกอิน ที่เหลือให้ trigger จัดการ
  pruneExpiredProperties_(SESSION_PRUNE_LOGIN_MAX);
  const token = Utilities.getUuid();
  writeSession_(token, role);
  return token;
}

function createAdminSession_() {
  return createSessionToken_('ADMIN');
}

function createEmdSession_() {
  return createSessionToken_('EMD');
}

function createCompanySession_() {
  return createSessionToken_('COMPANY');
}

function readSessionFromProperties_(token) {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(SESSION_PROP_PREFIX + token);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || !data.role) return null;
    if (Number(data.exp) && Date.now() > Number(data.exp)) {
      try { PropertiesService.getScriptProperties().deleteProperty(SESSION_PROP_PREFIX + token); } catch (err) {}
      return null;
    }
    return data.role;
  } catch (err) {
    return null;
  }
}

function resolveSessionRole_(token) {
  if (!token) return null;
  try {
    const cache = CacheService.getScriptCache();
    const adminKey = ADMIN_SESSION_CACHE_PREFIX + token;
    const emdKey = EMD_SESSION_CACHE_PREFIX + token;
    const companyKey = COMPANY_SESSION_CACHE_PREFIX + token;
    const hits = cache.getAll([adminKey, emdKey, companyKey]);
    if (hits[adminKey] === '1') return 'ADMIN';
    if (hits[emdKey] === '1') return 'EMD';
    if (hits[companyKey] === '1') return 'COMPANY';
  } catch (err) {}
  const role = readSessionFromProperties_(token);
  if (role) {
    try {
      CacheService.getScriptCache().put(sessionCachePrefix_(role) + token, '1', SESSION_TTL_SEC);
    } catch (err) {}
  }
  return role;
}

function refreshSession_(token, role) {
  if (!token || !role) return;
  const cache = CacheService.getScriptCache();
  try {
    cache.put(sessionCachePrefix_(role) + token, '1', SESSION_TTL_SEC);
  } catch (err) {}
  const stampKey = 'SESS_TOUCH_' + token;
  try {
    if (cache.get(stampKey)) return;
  } catch (err) {}
  try { cache.put(stampKey, '1', 1800); } catch (err) {}
  try {
    PropertiesService.getScriptProperties().setProperty(
      SESSION_PROP_PREFIX + token,
      JSON.stringify({ role: role, exp: Date.now() + (SESSION_TTL_SEC * 1000) })
    );
  } catch (err) {}
}

function pickRequestToken_(source) {
  if (!source) return '';
  return String(source.emdToken || source.token || '').trim();
}

function requireAdminSession_(token) {
  if (resolveSessionRole_(token) !== 'ADMIN') {
    throw new Error('กรุณาเข้าสู่ระบบ Admin อีกครั้ง');
  }
  refreshSession_(token, 'ADMIN');
}

function requireMutationAccess_(token) {
  const role = resolveSessionRole_(token);
  if (role === 'EMD' || role === 'ADMIN') {
    refreshSession_(token, role);
    return role;
  }
  if (role === 'COMPANY') throw new Error('บริษัทมีสิทธิ์ดูข้อมูลอย่างเดียว');
  throw new Error('กรุณาเข้าสู่ระบบก่อนดำเนินการ');
}

function requireCompanyHandoverAccess_(token) {
  const role = resolveSessionRole_(token);
  if (role !== 'COMPANY') throw new Error('เฉพาะบริษัท (TC) เท่านั้นที่ส่งมอบกุญแจได้');
  refreshSession_(token, 'COMPANY');
}

function requireAppSession_(token) {
  const role = resolveSessionRole_(token);
  if (!role) throw new Error('กรุณาเข้าสู่ระบบ');
  refreshSession_(token, role);
  return role;
}

function filterHiddenVehiclesFromPayload_(payload) {
  const vehicles = (payload.vehicles || []).filter(function (v) {
    return String(v.status || '') !== 'HIDDEN';
  });
  const visiblePlates = {};
  vehicles.forEach(function (v) {
    visiblePlates[normalizePlateKey_(v.plate)] = true;
  });
  const bookings = (payload.bookings || []).filter(function (b) {
    return visiblePlates[normalizePlateKey_(b.plate)];
  });
  return Object.assign({}, payload, { vehicles: vehicles, bookings: bookings });
}

function filterPayloadForCompany_(payload) {
  const companyVisibleFromMs = parseTimeSafe_(COMPANY_BOOKING_VISIBLE_FROM + ' 00:00:00');
  const vehicles = (payload.vehicles || []).filter(function (v) {
    if (String(v.status || '') === 'HIDDEN') return false;
    if (String(v.managedBy || '').toUpperCase() !== 'COMPANY') return false;
    return normalizeVehicleGroupId_(v.vehicleGroup) === COMPANY_VISIBLE_VEHICLE_GROUP;
  }).map(function (v) {
    return {
      id: v.id,
      plate: v.plate,
      img: v.img,
      type: v.type,
      parkingSpot: v.parkingSpot,
      remarks: v.remarks,
      status: v.status,
      managedBy: v.managedBy,
      vehicleGroup: v.vehicleGroup,
      tcLineNotify: !!v.tcLineNotify,
      currentMile: parseFloat(v.currentMile) || 0,
      serviceMile: parseFloat(v.serviceMile) || 0,
      actExpiry: v.actExpiry,
      serviceIntervalKm: parseFloat(v.serviceIntervalKm) || 0,
      serviceLastKm: parseFloat(v.serviceLastKm) || 0
    };
  });
  const companyPlates = {};
  const lineNotifyPlates = {};
  vehicles.forEach(function (v) {
    const key = normalizePlateKey_(v.plate);
    companyPlates[key] = true;
    if (v.tcLineNotify) lineNotifyPlates[key] = true;
  });
  const bookings = (payload.bookings || []).filter(function (b) {
    if (!companyPlates[normalizePlateKey_(b.plate)]) return false;
    const startMs = parseTimeSafe_(b.start);
    return startMs && startMs >= companyVisibleFromMs;
  }).map(function (b) {
    if (isDemoCarBooking_(b)) {
      return {
        id: b.id,
        plate: b.plate,
        name: DEMO_CAR_BOOKER_NAME,
        surname: '',
        dept: '',
        start: b.start,
        end: b.end,
        dest: '',
        driver: DEMO_CAR_BOOKER_NAME,
        userEmail: '',
        startMile: '',
        endMile: '',
        parkingSpot: '',
        contactPhone: '',
        handoverParking: '',
        handoverBattery: '',
        handoverRecipient: '',
        handoverAt: ''
      };
    }
    if (!lineNotifyPlates[normalizePlateKey_(b.plate)]) {
      return Object.assign({}, b, {
        surname: '',
        dest: COMPANY_CALENDAR_ONLY_DEST,
        contactPhone: '',
        userEmail: '',
        startMile: '',
        endMile: '',
        parkingSpot: '',
        handoverParking: '',
        handoverBattery: '',
        handoverRecipient: '',
        handoverAt: ''
      });
    }
    return b;
  });
  const companyGroupIds = {};
  vehicles.forEach(function (v) {
    const groupId = normalizeVehicleGroupId_(v.vehicleGroup);
    if (groupId && groupId !== DEFAULT_VEHICLE_GROUP_ALL) companyGroupIds[groupId] = true;
  });
  const vehicleGroups = (payload.vehicleGroups || []).filter(function (g) {
    return g.id !== DEFAULT_VEHICLE_GROUP_ALL && companyGroupIds[g.id];
  });
  return {
    vehicles: vehicles,
    bookings: bookings,
    names: [],
    logs: [],
    settings: {
      bannerStatus: payload.settings && payload.settings.bannerStatus,
      bannerText: payload.settings && payload.settings.bannerText,
      mileageReminderExempt: [],
      companyHandoverEnabled: isCompanyHandoverFeatureEnabled_(payload.settings)
    },
    vehicleGroups: vehicleGroups
  };
}

function filterFakeBookingsFromEmd_(payload) {
  const bookings = (payload.bookings || []).filter(function (b) {
    return !isDemoCarBooking_(b);
  });
  return Object.assign({}, payload, { bookings: bookings });
}

function getNameRows_() {
  const ss = setupDatabase();
  const sheet = getSheetOrThrow_(ss, 'Name');
  const data = sheet.getDataRange().getValues();
  return data.slice(1).map((r, idx) => ({
    row: idx + 2,
    fname: r[0] || '',
    lname: r[1] || '',
    fullName: String((r[0] || '') + ' ' + (r[1] || '')).trim().replace(/\s+/g, ' '),
    dept: r[2] || ''
  })).filter(r => r.fullName || r.dept);
}

function getCurrentUserEmail_() {
  try {
    const cache = CacheService.getScriptCache();
    const cached = cache.get('OWNER_EMAIL_V1');
    if (cached != null) return cached === '-' ? '' : cached;
    const email = Session.getActiveUser().getEmail() || '';
    try { cache.put('OWNER_EMAIL_V1', email || '-', 21600); } catch (err) {}
    return email;
  } catch (err) {
    return '';
  }
}

function getActionEmail_(role) {
  const email = getCurrentUserEmail_();
  if (email) return email;
  if (role === 'ADMIN') return 'Admin';
  if (role === 'COMPANY') return 'TC Company';
  if (role === 'EMD') return 'EMD';
  return 'Unknown User';
}

function attachCurrentUser_(payload) {
  const data = Object.assign({}, payload || {});
  data.currentUserEmail = getCurrentUserEmail_();
  return data;
}

function ensureHeaderRow_(sheet, expectedHeaders, forceIndexes) {
  const force = forceIndexes || {};
  const current = sheet.getRange(1, 1, 1, expectedHeaders.length).getValues()[0];
  let changed = false;
  const next = expectedHeaders.map(function (h, idx) {
    const cur = String(current[idx] || '').trim();
    if (!cur || force[idx] && cur !== h) {
      changed = true;
      return h;
    }
    return current[idx];
  });
  if (changed) sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([next]);
}

function parseYesNoFlag_(value, defaultYes) {
  const raw = String(value == null ? '' : value).trim().toUpperCase();
  if (!raw) return defaultYes !== false;
  return raw === 'YES' || raw === 'Y' || raw === 'TRUE' || raw === '1' || raw === 'ON';
}

function toYesNo_(enabled) {
  return enabled ? 'YES' : 'NO';
}

function isDemoCarBooking_(bookingOrRow) {
  if (!bookingOrRow) return false;
  if (Object.prototype.hasOwnProperty.call(bookingOrRow, 'demoCar')) {
    return bookingOrRow.demoCar === true || parseYesNoFlag_(bookingOrRow.demoCar, false);
  }
  if (Object.prototype.hasOwnProperty.call(bookingOrRow, 'fakeTc')) {
    return bookingOrRow.fakeTc === true || parseYesNoFlag_(bookingOrRow.fakeTc, false);
  }
  if (Array.isArray(bookingOrRow)) return parseYesNoFlag_(bookingOrRow[18], false);
  return parseYesNoFlag_(bookingOrRow.demoCar || bookingOrRow.fakeTc, false);
}

function isFakeTcBooking_(bookingOrRow) {
  return isDemoCarBooking_(bookingOrRow);
}

function ensureVehiclesSheet_(ss) {
  let sheet = ss.getSheetByName('Vehicles');
  if (!sheet) {
    sheet = ss.insertSheet('Vehicles');
    sheet.appendRow(VEHICLE_HEADERS);
    return sheet;
  }
  ensureHeaderRow_(sheet, VEHICLE_HEADERS, { 20: true, 21: true, 22: true });
  migrateVehicleTcLineNotifyDefaults_(sheet);
  return sheet;
}

function migrateVehicleTcLineNotifyDefaults_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const width = Math.max(sheet.getLastColumn(), VEHICLE_HEADERS.length);
  if (width < 23) sheet.getRange(1, 23).setValue('TcLineNotify');
  const rows = sheet.getRange(2, 21, lastRow - 1, 3).getValues();
  let changed = false;
  for (let i = 0; i < rows.length; i++) {
    const managedBy = String(rows[i][0] || '').trim().toUpperCase();
    const lineRaw = String(rows[i][2] || '').trim();
    if (managedBy === 'COMPANY' && !lineRaw) {
      rows[i][2] = 'YES';
      changed = true;
    }
  }
  if (changed) sheet.getRange(2, 21, lastRow - 1, 3).setValues(rows);
}

function ensureDefaultVehicleGroups_(sheet) {
  const data = sheet.getDataRange().getValues();
  const existingIds = {};
  for (let i = 1; i < data.length; i++) {
    existingIds[normalizeVehicleGroupId_(data[i][0]).toLowerCase()] = true;
  }
  const defaults = [
    [DEFAULT_VEHICLE_GROUP_ALL, 'รถที่จองใช้ได้ทุกงาน', '[]', 1, 'YES'],
    ['pwa', 'รถเฉพาะงานการประปา', '["การประปา","ประปา","กปน","กปน."]', 2, ''],
    ['other', 'อื่นๆ', '["อื่นๆ","อื่น","other"]', 99, '']
  ];
  let added = false;
  defaults.forEach(function (row) {
    if (!existingIds[String(row[0]).toLowerCase()]) {
      sheet.appendRow(row);
      added = true;
    }
  });
  if (added) clearAppCache_();
}

function ensureVehicleGroupsSheet_(ss) {
  let sheet = ss.getSheetByName('VehicleGroups');
  if (!sheet) {
    sheet = ss.insertSheet('VehicleGroups');
    sheet.appendRow(VEHICLE_GROUP_HEADERS);
    ensureDefaultVehicleGroups_(sheet);
    return sheet;
  }
  ensureHeaderRow_(sheet, VEHICLE_GROUP_HEADERS);
  ensureDefaultVehicleGroups_(sheet);
  return sheet;
}

function parseGroupKeywords_(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map(function (k) { return String(k || '').trim(); }).filter(Boolean);
  }
  try {
    const parsed = JSON.parse(String(value));
    if (!Array.isArray(parsed)) return [];
    return parsed.map(function (k) { return String(k || '').trim(); }).filter(Boolean);
  } catch (err) {
    return String(value).split(',').map(function (k) { return k.trim(); }).filter(Boolean);
  }
}

function normalizeVehicleGroupId_(value) {
  const id = String(value || DEFAULT_VEHICLE_GROUP_ALL).trim();
  return id || DEFAULT_VEHICLE_GROUP_ALL;
}

function getVehicleGroups_(ss) {
  ss = ss || getSpreadsheet_();
  let sheet = ss.getSheetByName('VehicleGroups');
  if (!sheet) {
    sheet = ensureVehicleGroupsSheet_(ss);
  }
  const data = sheet.getDataRange().getValues();
  return data.slice(1).map(function (r, idx) {
    return {
      row: idx + 2,
      id: normalizeVehicleGroupId_(r[0]),
      name: String(r[1] || '').trim() || normalizeVehicleGroupId_(r[0]),
      keywords: parseGroupKeywords_(r[2]),
      sortOrder: parseInt(r[3], 10) || 999,
      isSystem: String(r[4] || '').trim().toUpperCase() === 'YES'
    };
  }).filter(function (g) { return g.id; }).sort(function (a, b) {
    return a.sortOrder - b.sortOrder || String(a.name).localeCompare(String(b.name), 'th');
  });
}

function getVehicleGroupById_(groupId) {
  const id = normalizeVehicleGroupId_(groupId);
  const groups = getVehicleGroups_();
  return groups.find(function (g) { return g.id === id; }) || null;
}

function matchesGroupKeywords_(dept, dest, keywords) {
  const keys = (keywords || []).map(function (k) { return String(k || '').trim().toLowerCase(); }).filter(Boolean);
  if (!keys.length) return false;
  const haystack = (String(dept || '') + ' ' + String(dest || '')).toLowerCase();
  return keys.some(function (k) { return haystack.indexOf(k) >= 0; });
}

function isVehicleBookableForContext_(vehicleGroupId, dept, dest) {
  const groupId = normalizeVehicleGroupId_(vehicleGroupId);
  if (groupId === DEFAULT_VEHICLE_GROUP_ALL) return true;
  const group = getVehicleGroupById_(groupId);
  if (!group) return false;
  return matchesGroupKeywords_(dept, dest, group.keywords);
}

function ensureBookingsPhoneColumn_(ss) {
  ensureBookingsExtraColumns_(ss);
}

function ensureBookingsHandoverColumns_(ss) {
  ensureBookingsExtraColumns_(ss);
}

function ensureBookingsExtraColumns_(ss) {
  const sheet = ss.getSheetByName('Bookings');
  if (!sheet) return;
  const extra = ['เบอร์ติดต่อ', 'จุดจอดส่งมอบ', 'แบตส่งมอบ', 'ผู้รับกุญแจ', 'เวลาส่งมอบ', 'DemoCar'];
  const current = sheet.getRange(1, 14, 1, extra.length).getValues()[0];
  let changed = false;
  const next = extra.map(function (h, i) {
    if (String(current[i] || '').trim() !== h) {
      changed = true;
      return h;
    }
    return current[i];
  });
  if (changed) sheet.getRange(1, 14, 1, extra.length).setValues([next]);
}

function normalizeContactPhone_(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) return '';
  return digits;
}

function getVehicleGroupIdFromRows_(vData, plate) {
  const want = normalizePlateKey_(plate);
  for (let i = 1; i < vData.length; i++) {
    if (normalizePlateKey_(vData[i][1]) === want) {
      return normalizeVehicleGroupId_(vData[i][21]);
    }
  }
  return DEFAULT_VEHICLE_GROUP_ALL;
}

function getVehicleGroupIdByPlate_(plate, vData) {
  if (vData) return getVehicleGroupIdFromRows_(vData, plate);
  const ss = getSpreadsheet_();
  return getVehicleGroupIdFromRows_(getSheetOrThrow_(ss, 'Vehicles').getDataRange().getValues(), plate);
}

function requiresBookingPhone_(plate, vData) {
  return getVehicleGroupIdByPlate_(plate, vData) !== DEFAULT_VEHICLE_GROUP_ALL;
}

function validateBookingPhone_(plate, phone, vData) {
  if (!requiresBookingPhone_(plate, vData)) {
    return { success: true, phone: normalizeContactPhone_(phone) };
  }
  const normalized = normalizeContactPhone_(phone);
  if (!normalized) {
    return { success: false, msg: 'กรุณาระบุเบอร์โทรติดต่อสำหรับรถงานเฉพาะ (บริษัทใช้ติดต่อตอนส่งรถ)' };
  }
  return { success: true, phone: normalized };
}

function validateVehicleGroupBooking_(plate, dept, dest) {
  return { success: true };
}

function vehicleFormField_(form, key, row, colIndex, fallback) {
  if (form && Object.prototype.hasOwnProperty.call(form, key) && form[key] !== undefined && form[key] !== null) {
    const raw = String(form[key]).trim();
    if (raw !== '') return form[key];
    // Allow explicit 0 for numeric mileage fields on create/update
    if ((key === 'currentMile' || key === 'serviceMile') && (form[key] === 0 || form[key] === '0')) {
      return 0;
    }
  }
  if (row && row[colIndex] !== undefined && row[colIndex] !== null && String(row[colIndex]).trim() !== '') {
    return row[colIndex];
  }
  return fallback;
}

function vehicleMaintenanceRemarksField_(form, row) {
  if (form && Object.prototype.hasOwnProperty.call(form, 'maintenanceRemarks')) {
    return String(form.maintenanceRemarks || '');
  }
  if (row && row[19] !== undefined && row[19] !== null) return String(row[19]);
  return '';
}

function parseVehicleServiceHistory_(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(item => item && typeof item === 'object');
  } catch (err) {
    return [];
  }
}

function parseVehicleServiceRoundPlan_(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map(function (n) { return Math.round(parseFloat(n) || 0); }).filter(function (n) { return n > 0; });
  }
  try {
    const parsed = JSON.parse(String(value));
    if (!Array.isArray(parsed)) return [];
    return parsed.map(function (n) { return Math.round(parseFloat(n) || 0); }).filter(function (n) { return n > 0; });
  } catch (err) {
    return [];
  }
}

function normalizeServiceHistoryItem_(item, fallbackIntervalKm) {
  const safeInterval = parseFloat(fallbackIntervalKm) || DEFAULT_SERVICE_INTERVAL_KM;
  return {
    serviceDate: String(item && item.serviceDate ? item.serviceDate : ''),
    serviceKm: parseFloat(item && item.serviceKm) || 0,
    nextDueKm: parseFloat(item && item.nextDueKm) || 0,
    serviceBy: String(item && item.serviceBy ? item.serviceBy : ''),
    intervalKm: parseFloat(item && item.intervalKm) || safeInterval,
    roundNumber: parseInt(item && item.roundNumber, 10) || 0,
    roundDueKm: parseFloat(item && item.roundDueKm) || 0,
    recordedAt: String(item && item.recordedAt ? item.recordedAt : '')
  };
}

function resolveManagedByForVehicle_(managedByInput, vehicleGroupId) {
  const groupId = normalizeVehicleGroupId_(vehicleGroupId);
  if (groupId === DEFAULT_VEHICLE_GROUP_ALL) return 'EMD';
  if (groupId !== COMPANY_VISIBLE_VEHICLE_GROUP) return 'EMD';
  return String(managedByInput || '').trim().toUpperCase() === 'COMPANY' ? 'COMPANY' : 'EMD';
}

function isTcVisibleVehicleRow_(row) {
  if (!row) return false;
  if (String(row[20] || '').toUpperCase() !== 'COMPANY') return false;
  return normalizeVehicleGroupId_(row[21]) === COMPANY_VISIBLE_VEHICLE_GROUP;
}

function isTcLineNotifyVehicleRow_(row) {
  if (!isTcVisibleVehicleRow_(row)) return false;
  return parseYesNoFlag_(row[22], true);
}

function isTcLineVisibleVehicleRow_(row) {
  return isTcLineNotifyVehicleRow_(row);
}

function vehicleTcLineNotifyField_(form, row) {
  if (form && Object.prototype.hasOwnProperty.call(form, 'tcLineNotify')) {
    return toYesNo_(form.tcLineNotify === true || form.tcLineNotify === 'YES' || form.tcLineNotify === 'true' || form.tcLineNotify === 1 || form.tcLineNotify === '1');
  }
  if (row && row[22] !== undefined && row[22] !== null && String(row[22]).trim() !== '') {
    return toYesNo_(parseYesNoFlag_(row[22], true));
  }
  const managedBy = resolveManagedByForVehicle_(vehicleFormField_(form, 'managedBy', row, 20, 'EMD'), vehicleFormField_(form, 'vehicleGroup', row, 21, DEFAULT_VEHICLE_GROUP_ALL));
  return managedBy === 'COMPANY' ? 'YES' : 'NO';
}

function buildVehicleRowValues_(form, row, imgUrl, activeStatus) {
  const safeEmail = vehicleFormField_(form, 'email', row, 4, '');
  const safePass = vehicleFormField_(form, 'pass', row, 5, '');
  const intervalKm = parseFloat(vehicleFormField_(form, 'serviceIntervalKm', row, 16, DEFAULT_SERVICE_INTERVAL_KM)) || DEFAULT_SERVICE_INTERVAL_KM;
  const historyJson = vehicleFormField_(form, 'serviceHistoryJson', row, 17, '[]');
  const roundPlanJson = vehicleFormField_(form, 'serviceRoundPlanJson', row, 18, '[]');
  const vehicleGroup = normalizeVehicleGroupId_(vehicleFormField_(form, 'vehicleGroup', row, 21, DEFAULT_VEHICLE_GROUP_ALL));
  const managedBy = resolveManagedByForVehicle_(vehicleFormField_(form, 'managedBy', row, 20, 'EMD'), vehicleGroup);
  return [
    vehicleFormField_(form, 'plate', row, 1, ''),
    imgUrl,
    vehicleFormField_(form, 'type', row, 3, ''),
    safeEmail,
    safePass,
    vehicleFormField_(form, 'serviceMile', row, 6, 0),
    vehicleFormField_(form, 'currentMile', row, 7, 0),
    vehicleFormField_(form, 'parkingSpot', row, 8, ''),
    vehicleFormField_(form, 'actExpiry', row, 9, ''),
    (form && Object.prototype.hasOwnProperty.call(form, 'remarks') && form.remarks !== undefined && form.remarks !== null)
      ? String(form.remarks)
      : (row && row[10] !== undefined && row[10] !== null ? String(row[10]) : ''),
    activeStatus,
    vehicleFormField_(form, 'leaseExpiry', row, 12, ''),
    vehicleFormField_(form, 'serviceLastDate', row, 13, ''),
    vehicleFormField_(form, 'serviceLastKm', row, 14, ''),
    vehicleFormField_(form, 'serviceLastBy', row, 15, ''),
    intervalKm,
    historyJson,
    roundPlanJson,
    vehicleMaintenanceRemarksField_(form, row),
    managedBy,
    vehicleGroup,
    managedBy === 'COMPANY' ? vehicleTcLineNotifyField_(form, row) : 'NO'
  ];
}

function include_(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  if (params.action) {
    try {
      let args = [];
      if (params.args) {
        try {
          args = JSON.parse(params.args);
        } catch (parseErr) {
          return jsonOutput_({ success: false, msg: 'รูปแบบ args ไม่ถูกต้อง' });
        }
      }
      if (!Array.isArray(args)) args = [];
      return jsonOutput_(dispatchApiOnce_(params.action, args, pickRequestToken_(params), params.clientIp || '', params.requestId));
    } catch (err) {
      return jsonOutput_({ success: false, msg: String(err.message || err) });
    }
  }
  return HtmlService.createTemplateFromFile('Index')
      .evaluate()
      .setTitle('🚗 EMD CAR 🚗')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action;
    if (!action) return jsonOutput_({ success: false, msg: 'ไม่ระบุ action' });
    const args = Array.isArray(body.args) ? body.args : [];
    const result = dispatchApiOnce_(action, args, pickRequestToken_(body), body.clientIp || '', body.requestId);
    return jsonOutput_(result);
  } catch (err) {
    return jsonOutput_({ success: false, msg: String(err.message || err) });
  }
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
      .setMimeType(ContentService.MimeType.JSON);
}

function sanitizeClientIp_(ip) {
  let s = String(ip || '').trim();
  const ipv4Port = s.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4Port) s = ipv4Port[1];
  const ipv6Bracket = s.match(/^\[([\da-fA-F:.]+)\](?::\d+)?$/);
  if (ipv6Bracket) s = ipv6Bracket[1];
  if (!s || s.length > 45) return '-';
  if (!/^[\d.a-fA-F:]+$/.test(s)) return '-';
  if (/^[\d.]+$/.test(s)) {
    const octets = s.split('.');
    if (octets.length !== 4) return '-';
    for (let i = 0; i < 4; i++) {
      if (octets[i] === '' || Number(octets[i]) > 255) return '-';
    }
  } else if (s.indexOf(':') === -1) {
    return '-';
  }
  return s;
}

function resolveClientIp_(clientIp, payload) {
  const fromPayload = payload && payload.clientIp ? String(payload.clientIp).trim() : '';
  const ip = fromPayload || String(clientIp || '').trim();
  return sanitizeClientIp_(ip);
}

function ensureLogsIpColumn_(ss) {
  const sheet = ss.getSheetByName('Logs');
  if (!sheet) return;
  const header = String(sheet.getRange(1, 7).getValue() || '').trim();
  if (header !== 'IP') sheet.getRange(1, 7).setValue('IP');
}

function appendLogRow_(logSheet, email, action, target, detail, reason, clientIp) {
  logSheet.appendRow([
    new Date(),
    email,
    action,
    target,
    detail,
    reason || '-',
    clientIp || '-'
  ]);
}

const REQUEST_ID_PATTERN_ = /^[A-Za-z0-9_-]{8,64}$/;
const REQUEST_PENDING_MARK_ = '__PENDING__';
const REQUEST_PENDING_TTL_SEC_ = 120;
const REQUEST_RESULT_TTL_SEC_ = 900;
const REQUEST_WAIT_MS_ = 25000;

/**
 * Runs dispatchApi_ at most once per client requestId so that client retries
 * after a dropped connection (server already executed) do not repeat writes.
 */
function dispatchApiOnce_(action, args, token, clientIp, requestId) {
  const rid = String(requestId || '').trim();
  if (!rid || !REQUEST_ID_PATTERN_.test(rid)) return dispatchApi_(action, args, token, clientIp);

  const cache = CacheService.getScriptCache();
  const key = 'emdreq:' + action + ':' + rid;
  let seen = cache.get(key);
  if (seen === REQUEST_PENDING_MARK_) {
    const deadline = Date.now() + REQUEST_WAIT_MS_;
    while (seen === REQUEST_PENDING_MARK_ && Date.now() < deadline) {
      Utilities.sleep(500);
      seen = cache.get(key);
    }
    if (seen === REQUEST_PENDING_MARK_) {
      return { success: false, msg: 'คำขอเดิมยังดำเนินการอยู่ กรุณารีเฟรชหน้าเว็บเพื่อตรวจสอบผล' };
    }
  }
  if (seen) {
    try {
      const prior = JSON.parse(seen);
      if (prior && typeof prior === 'object') return prior;
    } catch (err) {}
  }

  cache.put(key, REQUEST_PENDING_MARK_, REQUEST_PENDING_TTL_SEC_);
  let result;
  try {
    result = dispatchApi_(action, args, token, clientIp);
  } catch (err) {
    try { cache.remove(key); } catch (e) {}
    throw err;
  }
  const text = JSON.stringify(result === undefined ? null : result);
  if (!putCacheSafe_(cache, key, text, REQUEST_RESULT_TTL_SEC_)) {
    const compact = { success: !!(result && result.success), msg: result && result.msg ? String(result.msg) : '', duplicate: true };
    putCacheSafe_(cache, key, JSON.stringify(compact), REQUEST_RESULT_TTL_SEC_);
  }
  return result;
}

function dispatchApi_(action, args, token, clientIp) {
  args = Array.isArray(args) ? args : [];
  switch (action) {
    case 'getAppData': return getAppData(!(args.length > 0 && args[0] === false), token || String(args[1] || ''));
    case 'getAppLogs': return getAppLogs_(token);
    case 'verifyAdminLogin': return verifyAdminLogin(args[0], args[1], args[2]);
    case 'verifyEmdLogin': return verifyEmdLogin(args[0], args[1]);
    case 'verifyCompanyLogin': return verifyCompanyLogin(args[0], args[1], args[2]);
    case 'checkAdminSession': return checkAdminSession(args[0] || token);
    case 'checkEmdSession': return checkEmdSession(args[0] || token);
    case 'checkCompanySession': return checkCompanySession(args[0] || token);
    case 'saveAdminSettings': return saveAdminSettings(args[0], token);
    case 'getNameManagementData': return getNameManagementData(token);
    case 'saveManagedName': return saveManagedName(token, args[0]);
    case 'deleteManagedName': return deleteManagedName(token, args[0]);
    case 'saveNameOption': return saveNameOption(args[0], token);
    case 'saveVehicle': return saveVehicle(args[0], clientIp, token);
    case 'saveVehicleManagement': return saveVehicleManagement(token, args[0], clientIp);
    case 'updateVehicleInfo': return updateVehicleInfo(args[0], clientIp, token);
    case 'deleteVehicle': return deleteVehicle(args[0], args[1], clientIp, token);
    case 'saveBooking': return saveBooking(args[0], clientIp, token);
    case 'deleteBooking': return deleteBooking(args[0], args[1], clientIp, token);
    case 'quickUpdateMileage': return quickUpdateMileage(args[0], args[1], args[2], clientIp, token);
    case 'getVehicleGroupManagementData': return getVehicleGroupManagementData(token);
    case 'saveVehicleGroup': return saveVehicleGroup(token, args[0]);
    case 'deleteVehicleGroup': return deleteVehicleGroup(token, args[0], args[1]);
    case 'moveVehiclesBetweenGroups': return moveVehiclesBetweenGroups(token, args[0], args[1]);
    case 'moveVehiclesToGroup': return moveVehiclesToGroup(token, args[0], args[1]);
    case 'testLineUpcomingSummary': return testLineUpcomingSummary(token, args[0]);
    case 'recordVehicleHandover': return recordVehicleHandover(args[0], clientIp, token);
    case 'setVehicleTcLineNotify': return setVehicleTcOptions_(token, args[0], args[1], args[2]);
    case 'setVehicleTcOptions': return setVehicleTcOptions_(token, args[0], args[1], args[2]);
    default: throw new Error('Unknown action: ' + action);
  }
}

function setupDatabase(ss, force) {
  if (!force && isSchemaReady_()) return ss || getSpreadsheet_();
  ss = ss || SpreadsheetApp.openById(SHEET_ID);
  if (!ss.getSheetByName('Name')) ss.insertSheet('Name').appendRow(['ชื่อ', 'นามสกุล', 'แผนก']);
  ensureVehiclesSheet_(ss);
  ensureVehicleGroupsSheet_(ss);
  if (!ss.getSheetByName('Bookings')) ss.insertSheet('Bookings').appendRow(['Booking_ID', 'ทะเบียนรถ', 'ชื่อ', 'นามสกุล', 'แผนก', 'เริ่ม', 'สิ้นสุด', 'จุดหมาย', 'ผู้ขับขี่', 'อีเมลผู้บันทึก', 'ไมล์ก่อนใช้', 'ไมล์หลังใช้', 'จุดจอดหลังใช้งาน', 'เบอร์ติดต่อ']);
  ensureBookingsExtraColumns_(ss);
  if (!ss.getSheetByName('Logs')) ss.insertSheet('Logs').appendRow(['Timestamp', 'อีเมลผู้ทำรายการ', 'Action', 'Target', 'รายละเอียด', 'เหตุผลการแก้ไข', 'IP']);
  ensureLogsIpColumn_(ss);
  
  if (!ss.getSheetByName('Settings')) {
    const sSheet = ss.insertSheet('Settings');
    sSheet.appendRow(['Key', 'Value', 'Description']);
    sSheet.appendRow(['AdminUser', 'admin', 'ชื่อผู้ใช้สำหรับ Admin']);
    sSheet.appendRow(['AdminPass', '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', 'รหัสผ่าน Admin (Hash SHA-256)']);
    sSheet.appendRow(['BannerStatus', 'ON', 'สถานะ Banner (ON/OFF)']);
    sSheet.appendRow(['BannerText', 'ยินดีต้อนรับสู่ระบบจองรถ EMD CAR!', 'ข้อความแจ้งเตือนที่แสดงวิ่งด้านบน']);
    sSheet.appendRow(['MileageReminderExempt', '[]', 'รายชื่อยกเว้นแจ้งเตือนไมล์ (JSON array)']);
    sSheet.appendRow(['LineChannelAccessToken', '', 'LINE Messaging API Channel Access Token']);
    sSheet.appendRow(['LineGroupId', '', 'LINE Group ID สำหรับแจ้งเตือน']);
    sSheet.appendRow(['LineReminderMinutes', '180', 'เตือนก่อนเวลาส่งรถ (นาที)']);
    sSheet.appendRow(['CompanyHandoverEnabled', 'ON', 'เปิด/ปิดฟังก์ชันส่งมอบกุญแจของบริษัท (TC)']);
  }
  markSchemaReady_();
  return ss;
}

function buildAppPayload_(ss, includeLogs) {
  const vData = readTable_(getSheetOrThrow_(ss, 'Vehicles'), VEHICLE_HEADERS.length);
  const vehicles = vData.slice(1).map(r => ({
    id: r[0], plate: r[1], img: r[2], type: r[3], email: r[4], pass: r[5],
    serviceMile: parseFloat(r[6]) || 0, currentMile: parseFloat(r[7]) || 0,
    parkingSpot: r[8] || '', actExpiry: r[9], remarks: r[10] || '',
    status: r[11] || 'ACTIVE',
    leaseExpiry: r[12] || '',
    serviceLastDate: r[13] || '',
    serviceLastKm: parseFloat(r[14]) || 0,
    serviceLastBy: r[15] || '',
    serviceIntervalKm: parseFloat(r[16]) || DEFAULT_SERVICE_INTERVAL_KM,
    serviceHistory: parseVehicleServiceHistory_(r[17]),
    serviceRoundPlan: parseVehicleServiceRoundPlan_(r[18]),
    maintenanceRemarks: r[19] || '',
    managedBy: String(r[20] || 'EMD').trim().toUpperCase() === 'COMPANY' ? 'COMPANY' : 'EMD',
    vehicleGroup: normalizeVehicleGroupId_(r[21]),
    tcLineNotify: String(r[20] || '').trim().toUpperCase() === 'COMPANY' ? parseYesNoFlag_(r[22], true) : false
  }));

  const vehicleGroups = getVehicleGroups_(ss);

  const bDataVal = readTable_(getSheetOrThrow_(ss, 'Bookings'), 19);
  const bookings = bDataVal.slice(1).map(r => ({
    id: r[0], plate: r[1], name: r[2], surname: r[3],
    dept: r[4], start: r[5], end: r[6], dest: r[7], driver: r[8],
    userEmail: r[9], startMile: r[10], endMile: r[11], parkingSpot: r[12] || '',
    contactPhone: r[13] || '',
    handoverParking: r[14] || '',
    handoverBattery: r[15] || '',
    handoverRecipient: r[16] || '',
    handoverAt: r[17] || '',
    fakeTc: parseYesNoFlag_(r[18], false),
    demoCar: parseYesNoFlag_(r[18], false)
  }));

  const nData = readTable_(getSheetOrThrow_(ss, 'Name'), 3);
  const names = nData.slice(1).map(r => ({ fullName: (r[0] || '') + ' ' + (r[1] || ''), dept: r[2] || '' }));

  let logs = [];
  if (includeLogs) logs = readLogsFromSheet_(ss);

  const sData = readTable_(getSheetOrThrow_(ss, 'Settings'), 3);
  let settings = { bannerStatus: 'OFF', bannerText: '', mileageReminderExempt: [], lineChannelAccessToken: '', lineGroupId: '', lineReminderMinutes: 180, companyHandoverEnabled: true };
  for (let i = 1; i < sData.length; i++) {
    if (sData[i][0] === 'BannerStatus') settings.bannerStatus = sData[i][1];
    if (sData[i][0] === 'BannerText') settings.bannerText = sData[i][1];
    if (sData[i][0] === 'MileageReminderExempt') settings.mileageReminderExempt = parseMileageReminderExempt_(sData[i][1]);
    if (sData[i][0] === 'LineChannelAccessToken') settings.lineChannelAccessToken = String(sData[i][1] || '');
    if (sData[i][0] === 'LineGroupId') settings.lineGroupId = String(sData[i][1] || '');
    if (sData[i][0] === 'LineReminderMinutes') settings.lineReminderMinutes = parseInt(sData[i][1], 10) || 180;
    if (sData[i][0] === 'CompanyHandoverEnabled') settings.companyHandoverEnabled = isSettingEnabledFlag_(sData[i][1], true);
  }

  return { vehicles, bookings, names, logs, settings, vehicleGroups };
}

function parseMileageReminderExempt_(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    if (!Array.isArray(parsed)) return [];
    return parsed.map(function (n) {
      return String(n || '').trim().replace(/\s+/g, ' ');
    }).filter(function (n) { return n.length > 0; });
  } catch (err) {
    return [];
  }
}

function isSettingEnabledFlag_(value, defaultEnabled) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultEnabled !== false;
  }
  const raw = String(value).trim().toUpperCase();
  if (raw === 'OFF' || raw === 'NO' || raw === 'FALSE' || raw === '0') return false;
  if (raw === 'ON' || raw === 'YES' || raw === 'TRUE' || raw === '1') return true;
  return parseYesNoFlag_(value, defaultEnabled !== false);
}

function isCompanyHandoverFeatureEnabled_(settingsOrSs) {
  let settings = settingsOrSs;
  if (settingsOrSs && typeof settingsOrSs.getSheetByName === 'function') {
    const sData = readTable_(getSheetOrThrow_(settingsOrSs, 'Settings'), 3);
    settings = {};
    for (let i = 1; i < sData.length; i++) {
      if (sData[i][0] === 'CompanyHandoverEnabled') {
        return isSettingEnabledFlag_(sData[i][1], true);
      }
    }
    return true;
  }
  return isSettingEnabledFlag_(settings && settings.companyHandoverEnabled, true);
}

function readLogsFromSheet_(ss) {
  const rawLogs = readTable_(getSheetOrThrow_(ss, 'Logs'), 7);
  return rawLogs.slice(1).slice(-100).map(r => ({
    timestamp: r[0], email: r[1], action: r[2], target: r[3], detail: r[4], reason: r[5] || '-', ip: r[6] || '-'
  })).reverse();
}

function stripSensitiveFields_(payload, role) {
  if (role === 'ADMIN') return payload;
  const settings = Object.assign({}, payload.settings || {});
  settings.lineChannelAccessToken = '';
  settings.lineGroupId = '';
  const vehicles = (payload.vehicles || []).map(function (v) {
    const copy = Object.assign({}, v);
    copy.email = '';
    copy.pass = '';
    return copy;
  });
  return Object.assign({}, payload, { settings: settings, vehicles: vehicles, logs: [] });
}

function buildAndCachePayload_(cache, wantLogs) {
  const version = readAppDataVersion_(cache);
  const ss = setupDatabase();
  let payload;
  try {
    payload = buildAppPayload_(ss, wantLogs);
  } catch (err) {
    payload = buildAppPayload_(setupDatabase(ss, true), wantLogs);
  }
  const normalized = JSON.parse(JSON.stringify(payload));
  // มีการแก้ข้อมูลระหว่างอ่านชีต: ส่งผลลัพธ์นี้ได้ แต่ห้ามเก็บลงแคช
  if (readAppDataVersion_(cache) !== version) return normalized;
  if (wantLogs) writeAppDataCache_(cache, APP_DATA_CACHE_KEY, JSON.stringify(normalized), CACHE_TTL_SEC);
  const coreObj = wantLogs ? Object.assign({}, normalized, { logs: [] }) : normalized;
  writeAppDataCache_(cache, APP_DATA_CORE_CACHE_KEY, JSON.stringify(coreObj), CACHE_TTL_SEC);
  return normalized;
}

function loadAppPayload_(wantLogs) {
  const cache = CacheService.getScriptCache();
  const cacheKey = wantLogs ? APP_DATA_CACHE_KEY : APP_DATA_CORE_CACHE_KEY;
  let normalized = readAppDataCache_(cache, cacheKey);
  if (normalized) return normalized;

  const lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) {}
  try {
    normalized = readAppDataCache_(cache, cacheKey);
    if (normalized) return normalized;
    return buildAndCachePayload_(cache, wantLogs);
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
}

/** เรียกจาก trigger ทุก 15 นาที: อ่านชีตใหม่ใส่แคชไว้ก่อน ผู้ใช้จึงไม่ต้องรออ่านชีตเอง */
function warmAppCache_() {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(5000);
    if (!locked) return;
    buildAndCachePayload_(CacheService.getScriptCache(), false);
  } catch (err) {
    console.error('warmAppCache_', err);
  } finally {
    if (locked) { try { lock.releaseLock(); } catch (err) {} }
  }
}

function getAppData(includeLogs, token) {
  const role = resolveSessionRole_(token);
  if (!role) {
    return { success: false, requiresAuth: true, msg: 'กรุณาเข้าสู่ระบบ' };
  }
  refreshSession_(token, role);

  return buildRolePayload_(role, includeLogs !== false);
}

function buildRolePayload_(role, includeLogs) {
  let payload = Object.assign({}, loadAppPayload_(includeLogs && role === 'ADMIN'));
  if (role === 'COMPANY') {
    payload = filterPayloadForCompany_(payload);
  } else if (role === 'EMD') {
    payload = stripSensitiveFields_(filterFakeBookingsFromEmd_(filterHiddenVehiclesFromPayload_(payload)), role);
  } else if (role !== 'ADMIN') {
    payload = stripSensitiveFields_(payload, role);
  }
  payload = attachCurrentUser_(payload);
  if (role !== 'ADMIN') payload.logs = [];
  payload.role = role;
  payload.readOnly = role === 'COMPANY';
  payload.success = true;
  return payload;
}

/** ล็อกอินพร้อมข้อมูลเริ่มต้นในคำขอเดียว — ลดการวิ่งไปกลับ Apps Script หนึ่งรอบ */
function loginResult_(role, token, withData) {
  const result = { success: true, token: token, role: role };
  if (withData === true) {
    try {
      result.data = buildRolePayload_(role, false);
    } catch (err) {
      console.error('loginResult_', err); // หน้าเว็บจะเรียก getAppData เองเมื่อไม่มี data
    }
  }
  return result;
}

function getAppLogs_(token) {
  try {
    requireAdminSession_(token);
  } catch (error) {
    return { success: false, msg: error.message };
  }
  const cache = CacheService.getScriptCache();
  const cached = cache.get(APP_LOGS_CACHE_KEY);
  if (cached) return { success: true, logs: JSON.parse(cached) };

  const ss = getSpreadsheet_();
  const logs = readLogsFromSheet_(ss);
  putCacheSafe_(cache, APP_LOGS_CACHE_KEY, JSON.stringify(logs), LOGS_CACHE_TTL_SEC);
  return { success: true, logs: logs };
}

function sha256Hex_(text, charset) {
  const rawHash = charset
    ? Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text == null ? '' : text), charset)
    : Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text == null ? '' : text));
  return rawHash.map(function (b) {
    return (b < 0 ? b + 256 : b).toString(16).padStart(2, '0');
  }).join('');
}

function verifyAdminLogin(user, passText, withData) {
  const ss = getSpreadsheet_();
  const sData = getSheetOrThrow_(ss, 'Settings').getDataRange().getValues();
  let savedUser = '', savedPass = '';

  for (let i = 1; i < sData.length; i++) {
    if (String(sData[i][0] || '').trim() === 'AdminUser') savedUser = sData[i][1];
    if (String(sData[i][0] || '').trim() === 'AdminPass') savedPass = sData[i][1];
  }

  const enteredUser = String(user || '').trim();
  const storedUser = String(savedUser || '').trim();
  const storedPass = String(savedPass || '').trim();
  const enteredPass = String(passText == null ? '' : passText);
  if (!enteredUser || enteredPass === '' || enteredUser.toLowerCase() !== storedUser.toLowerCase()) {
    return { success: false, msg: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
  }

  const utf8Hash = sha256Hex_(enteredPass, Utilities.Charset.UTF_8);
  const defaultHash = sha256Hex_(enteredPass);
  const storedLower = storedPass.toLowerCase();
  const hashMatch = utf8Hash.toLowerCase() === storedLower || defaultHash.toLowerCase() === storedLower;
  if (hashMatch || enteredPass === storedPass) {
    return loginResult_('ADMIN', createAdminSession_(), withData);
  }
  return { success: false, msg: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
}

function verifyEmdLogin(accessCode, withData) {
  if (String(accessCode || '').trim().toLowerCase() === EMD_ACCESS_CODE) {
    return loginResult_('EMD', createEmdSession_(), withData);
  }
  return { success: false, msg: 'รหัสเข้าใช้งานไม่ถูกต้อง' };
}

function verifyCompanyLogin(user, passText, withData) {
  if (String(user || '').trim().toLowerCase() === COMPANY_USERNAME) {
    return loginResult_('COMPANY', createCompanySession_(), withData);
  }
  return { success: false, msg: 'ชื่อผู้ใช้ไม่ถูกต้อง' };
}

function checkAdminSession(token) {
  try {
    requireAdminSession_(token);
    return { success: true, token: token, role: 'ADMIN' };
  } catch (error) {
    return { success: false, msg: error.message };
  }
}

function checkEmdSession(token) {
  if (resolveSessionRole_(token) === 'EMD') {
    refreshSession_(token, 'EMD');
    return { success: true, token: token, role: 'EMD' };
  }
  return { success: false, msg: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };
}

function checkCompanySession(token) {
  if (resolveSessionRole_(token) === 'COMPANY') {
    refreshSession_(token, 'COMPANY');
    return { success: true, token: token, role: 'COMPANY' };
  }
  return { success: false, msg: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' };
}

function getNameManagementData(token) {
  try {
    requireAdminSession_(token);
    return { success: true, rows: getNameRows_() };
  } catch (error) { return { success: false, msg: error.message }; }
}

function saveManagedName(token, form) {
  try {
    requireAdminSession_(token);
    const fullName = String(form.fullName || '').trim().replace(/\s+/g, ' ');
    const dept = String(form.dept || '').trim();
    const row = Number(form.row) || 0;
    if (!fullName) return { success: false, msg: 'กรุณาระบุชื่อ-นามสกุล' };
    if (!dept) return { success: false, msg: 'กรุณาระบุแผนก' };

    const ss = setupDatabase();
    const sheet = getSheetOrThrow_(ss, 'Name');
    const rows = getNameRows_();
    const isDuplicate = rows.some(r => Number(r.row) !== Number(row) && r.fullName === fullName && String(r.dept).trim() === dept);
    if (isDuplicate) return { success: false, msg: 'มีรายชื่อและแผนกนี้อยู่แล้ว' };

    const nameParts = fullName.split(' ');
    const fname = nameParts[0] || '';
    const lname = nameParts.slice(1).join(' ') || '';
    if (row >= 2 && row <= sheet.getLastRow()) {
      sheet.getRange(row, 1, 1, 3).setValues([[fname, lname, dept]]);
    } else {
      sheet.appendRow([fname, lname, dept]);
    }

    clearAppCache_();
    return { success: true, msg: 'บันทึกรายชื่อ/แผนกเรียบร้อยครับ', rows: getNameRows_() };
  } catch (error) { return { success: false, msg: error.message }; }
}

function deleteManagedName(token, row) {
  try {
    requireAdminSession_(token);
    const ss = setupDatabase();
    const sheet = getSheetOrThrow_(ss, 'Name');
    const rowNumber = Number(row) || 0;
    if (rowNumber < 2 || rowNumber > sheet.getLastRow()) return { success: false, msg: 'ไม่พบรายชื่อที่ต้องการลบ' };
    sheet.deleteRow(rowNumber);
    clearAppCache_();
    return { success: true, msg: 'ลบรายชื่อเรียบร้อยครับ', rows: getNameRows_() };
  } catch (error) { return { success: false, msg: error.message }; }
}

function countVehiclesByGroup_() {
  const ss = getSpreadsheet_();
  const vData = getSheetOrThrow_(ss, 'Vehicles').getDataRange().getValues();
  const counts = {};
  for (let i = 1; i < vData.length; i++) {
    const id = normalizeVehicleGroupId_(vData[i][21]);
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

function attachVehicleCounts_(groups) {
  const counts = countVehiclesByGroup_();
  return groups.map(function (g) {
    return Object.assign({}, g, { vehicleCount: counts[g.id] || 0 });
  });
}

function countVehiclesInGroup_(groupId) {
  return countVehiclesByGroup_()[normalizeVehicleGroupId_(groupId)] || 0;
}

function reassignVehiclesGroup_(fromGroupId, toGroupId) {
  const fromId = normalizeVehicleGroupId_(fromGroupId);
  const toId = normalizeVehicleGroupId_(toGroupId);
  if (fromId === toId) return 0;
  const ss = getSpreadsheet_();
  const vSheet = getSheetOrThrow_(ss, 'Vehicles');
  const vData = vSheet.getDataRange().getValues();
  let moved = 0;
  for (let i = 1; i < vData.length; i++) {
    if (normalizeVehicleGroupId_(vData[i][21]) !== fromId) continue;
    vData[i][21] = toId;
    if (toId !== COMPANY_VISIBLE_VEHICLE_GROUP) vData[i][20] = 'EMD';
    moved++;
  }
  if (moved) {
    const rows = vData.slice(1).map(function (r) { return [r[20], r[21]]; });
    vSheet.getRange(2, 21, rows.length, 2).setValues(rows);
  }
  return moved;
}

function getVehicleGroupManagementData(token) {
  try {
    requireAdminSession_(token);
    const groups = attachVehicleCounts_(getVehicleGroups_());
    return { success: true, groups: groups };
  } catch (error) { return { success: false, msg: error.message }; }
}

function saveVehicleGroup(token, form) {
  try {
    requireAdminSession_(token);
    const ss = setupDatabase();
    const sheet = getSheetOrThrow_(ss, 'VehicleGroups');
    const name = String(form.name || '').trim();
    let id = String(form.id || '').trim();
    const row = Number(form.row) || 0;
    const keywords = parseGroupKeywords_(form.keywords);
    const sortOrder = parseInt(form.sortOrder, 10) || 999;
    if (!name) return { success: false, msg: 'กรุณาระบุชื่อกลุ่ม' };

    const groups = getVehicleGroups_();
    const existing = row >= 2 ? groups.find(function (g) { return Number(g.row) === row; }) : null;

    if (existing && existing.id === DEFAULT_VEHICLE_GROUP_ALL) {
      // Allow renaming ALL display name / sort / keywords only — keep id
      sheet.getRange(row, 2, 1, 3).setValues([[name, JSON.stringify(keywords), sortOrder]]);
      clearAppCache_();
      return {
        success: true,
        msg: 'อัปเดตชื่อกลุ่ม "ทุกงาน" แล้ว',
        groups: attachVehicleCounts_(getVehicleGroups_())
      };
    }

    if (!id) {
      const slug = name.toLowerCase()
        .replace(/\s+/g, '_')
        .replace(/[^\u0E00-\u0E7Fa-z0-9_]/g, '')
        .slice(0, 40);
      id = slug || ('grp_' + new Date().getTime());
    }
    if (id === DEFAULT_VEHICLE_GROUP_ALL && !existing) {
      return { success: false, msg: 'ไม่สามารถสร้างกลุ่มรหัส ALL ซ้ำได้' };
    }

    // Keep stable id on rename (especially pwa / other)
    if (existing) id = existing.id;

    const duplicateId = groups.some(function (g) {
      return Number(g.row) !== row && g.id === id;
    });
    if (duplicateId && !row) {
      id = id + '_' + new Date().getTime();
    } else if (duplicateId) {
      return { success: false, msg: 'รหัสกลุ่มซ้ำ' };
    }
    const duplicateName = groups.some(function (g) {
      return Number(g.row) !== row && String(g.name || '').trim() === name;
    });
    if (duplicateName) return { success: false, msg: 'มีชื่อกลุ่มนี้อยู่แล้ว' };

    const values = [id, name, JSON.stringify(keywords), sortOrder, existing && existing.isSystem ? 'YES' : ''];
    if (row >= 2 && row <= sheet.getLastRow()) {
      sheet.getRange(row, 1, 1, values.length).setValues([values]);
    } else {
      sheet.appendRow(values);
    }
    clearAppCache_();
    return {
      success: true,
      msg: existing ? 'แก้ไขชื่อกลุ่มเรียบร้อยครับ' : 'สร้างกลุ่มใหม่เรียบร้อยครับ',
      groups: attachVehicleCounts_(getVehicleGroups_())
    };
  } catch (error) { return { success: false, msg: error.message }; }
}

function moveVehiclesBetweenGroups(token, fromGroupId, toGroupId) {
  try {
    requireAdminSession_(token);
    const fromId = normalizeVehicleGroupId_(fromGroupId);
    const toId = normalizeVehicleGroupId_(toGroupId);
    if (!fromId || !toId) return { success: false, msg: 'กรุณาเลือกกลุ่มต้นทางและปลายทาง' };
    if (fromId === toId) return { success: false, msg: 'กลุ่มต้นทางและปลายทางซ้ำกัน' };
    const groups = getVehicleGroups_();
    const fromOk = groups.some(function (g) { return g.id === fromId; });
    const toOk = groups.some(function (g) { return g.id === toId; });
    if (!fromOk) return { success: false, msg: 'ไม่พบกลุ่มต้นทาง' };
    if (!toOk) return { success: false, msg: 'ไม่พบกลุ่มปลายทาง' };
    const moved = reassignVehiclesGroup_(fromId, toId);
    clearAppCache_();
    return {
      success: true,
      msg: 'ย้ายรถ ' + moved + ' คันเรียบร้อยครับ',
      moved: moved,
      groups: attachVehicleCounts_(getVehicleGroups_())
    };
  } catch (error) { return { success: false, msg: error.message }; }
}

function moveVehiclesToGroup(token, vehicleIds, toGroupId) {
  try {
    requireAdminSession_(token);
    const toId = normalizeVehicleGroupId_(toGroupId);
    if (!toId) return { success: false, msg: 'กรุณาเลือกกลุ่มปลายทาง' };
    const groups = getVehicleGroups_();
    if (!groups.some(function (g) { return g.id === toId; })) {
      return { success: false, msg: 'ไม่พบกลุ่มปลายทาง' };
    }
    const ids = (Array.isArray(vehicleIds) ? vehicleIds : [vehicleIds])
      .map(function (id) { return String(id || '').trim(); })
      .filter(Boolean);
    if (!ids.length) return { success: false, msg: 'กรุณาเลือกรถที่จะย้าย' };
    const idSet = {};
    ids.forEach(function (id) { idSet[id] = true; });

    const ss = getSpreadsheet_();
    const vSheet = getSheetOrThrow_(ss, 'Vehicles');
    const vData = vSheet.getDataRange().getValues();
    let moved = 0;
    for (let i = 1; i < vData.length; i++) {
      const vid = String(vData[i][0] || '').trim();
      if (!idSet[vid]) continue;
      if (normalizeVehicleGroupId_(vData[i][21]) === toId) continue;
      vSheet.getRange(i + 1, 22).setValue(toId);
      if (toId !== COMPANY_VISIBLE_VEHICLE_GROUP) {
        vSheet.getRange(i + 1, 21).setValue('EMD');
      }
      moved++;
    }
    if (!moved) return { success: false, msg: 'ไม่พบรถที่เลือก หรือรถอยู่ในกลุ่มปลายทางแล้ว' };
    clearAppCache_();
    return {
      success: true,
      msg: 'ย้ายรถ ' + moved + ' คันเรียบร้อยครับ',
      moved: moved,
      groups: attachVehicleCounts_(getVehicleGroups_())
    };
  } catch (error) { return { success: false, msg: error.message }; }
}

function deleteVehicleGroup(token, rowOrId, moveToGroupId) {
  try {
    requireAdminSession_(token);
    const ss = setupDatabase();
    const sheet = getSheetOrThrow_(ss, 'VehicleGroups');
    let targetRow = Number(rowOrId) || 0;
    let groupId = '';
    const groups = getVehicleGroups_();
    if (!targetRow) {
      const found = groups.find(function (g) { return g.id === String(rowOrId || '').trim(); });
      if (found) {
        targetRow = found.row;
        groupId = found.id;
      }
    } else {
      const foundByRow = groups.find(function (g) { return Number(g.row) === targetRow; });
      groupId = foundByRow ? foundByRow.id : String(sheet.getRange(targetRow, 1).getValue() || '').trim();
    }
    if (targetRow < 2 || targetRow > sheet.getLastRow()) {
      return { success: false, msg: 'ไม่พบกลุ่มที่ต้องการลบ' };
    }
    const destId = normalizeVehicleGroupId_(moveToGroupId || DEFAULT_VEHICLE_GROUP_ALL);
    if (destId === groupId) {
      return { success: false, msg: 'กลุ่มปลายทางต้องไม่ใช่กลุ่มที่กำลังลบ' };
    }
    const destOk = groups.some(function (g) { return g.id === destId; });
    if (!destOk) return { success: false, msg: 'ไม่พบกลุ่มปลายทางสำหรับย้ายรถ' };

    const moved = reassignVehiclesGroup_(groupId, destId);
    sheet.deleteRow(targetRow);
    clearAppCache_();
    const destName = (groups.find(function (g) { return g.id === destId; }) || {}).name || destId;
    return {
      success: true,
      msg: 'ลบกลุ่มแล้ว และย้ายรถ ' + moved + ' คันไป "' + destName + '"',
      moved: moved,
      groups: attachVehicleCounts_(getVehicleGroups_())
    };
  } catch (error) { return { success: false, msg: error.message }; }
}

function saveAdminSettings(form, token) {
  try {
    requireAdminSession_(token);
    const ss = getSpreadsheet_();
    const sheet = getSheetOrThrow_(ss, 'Settings');
    const data = sheet.getDataRange().getValues();
    
    let updatedStatus = false, updatedText = false, updatedExempt = false;
    let updatedLineToken = false, updatedLineGroup = false, updatedLineReminder = false;
    let updatedCompanyHandover = false;
    const exemptJson = form.mileageReminderExempt !== undefined
      ? JSON.stringify(parseMileageReminderExempt_(form.mileageReminderExempt))
      : null;
    const companyHandoverValue = form.companyHandoverEnabled !== undefined
      ? (isSettingEnabledFlag_(form.companyHandoverEnabled, true) ? 'ON' : 'OFF')
      : null;
    for(let i=1; i<data.length; i++) {
      if(data[i][0] === 'BannerStatus') { sheet.getRange(i+1, 2).setValue(form.status); updatedStatus = true; }
      if(data[i][0] === 'BannerText') { sheet.getRange(i+1, 2).setValue(form.text); updatedText = true; }
      if (exemptJson !== null && data[i][0] === 'MileageReminderExempt') {
        sheet.getRange(i + 1, 2).setValue(exemptJson);
        updatedExempt = true;
      }
      if (form.lineChannelAccessToken !== undefined && data[i][0] === 'LineChannelAccessToken') {
        sheet.getRange(i + 1, 2).setValue(String(form.lineChannelAccessToken || ''));
        updatedLineToken = true;
      }
      if (form.lineGroupId !== undefined && data[i][0] === 'LineGroupId') {
        sheet.getRange(i + 1, 2).setValue(String(form.lineGroupId || ''));
        updatedLineGroup = true;
      }
      if (form.lineReminderMinutes !== undefined && data[i][0] === 'LineReminderMinutes') {
        sheet.getRange(i + 1, 2).setValue(String(form.lineReminderMinutes || '180'));
        updatedLineReminder = true;
      }
      if (companyHandoverValue !== null && data[i][0] === 'CompanyHandoverEnabled') {
        sheet.getRange(i + 1, 2).setValue(companyHandoverValue);
        updatedCompanyHandover = true;
      }
    }
    
    if(!updatedStatus) sheet.appendRow(['BannerStatus', form.status]);
    if(!updatedText) sheet.appendRow(['BannerText', form.text]);
    if (exemptJson !== null && !updatedExempt) sheet.appendRow(['MileageReminderExempt', exemptJson]);
    if (form.lineChannelAccessToken !== undefined && !updatedLineToken) {
      sheet.appendRow(['LineChannelAccessToken', String(form.lineChannelAccessToken || '')]);
    }
    if (form.lineGroupId !== undefined && !updatedLineGroup) {
      sheet.appendRow(['LineGroupId', String(form.lineGroupId || '')]);
    }
    if (form.lineReminderMinutes !== undefined && !updatedLineReminder) {
      sheet.appendRow(['LineReminderMinutes', String(form.lineReminderMinutes || '180')]);
    }
    if (companyHandoverValue !== null && !updatedCompanyHandover) {
      sheet.appendRow(['CompanyHandoverEnabled', companyHandoverValue, 'เปิด/ปิดฟังก์ชันส่งมอบกุญแจของบริษัท (TC)']);
    }
    clearAppCache_();
    
    return { success: true, msg: 'บันทึกการตั้งค่าระบบเรียบร้อยครับ' };
  } catch (error) { return { success: false, msg: error.message }; }
}

function saveNameOption(form, token) {
  try {
    requireMutationAccess_(token);
    const fullName = String(form.fullName || '').trim().replace(/\s+/g, ' ');
    const dept = String(form.dept || '').trim();
    if (!fullName) return { success: false, msg: 'กรุณาระบุชื่อ-นามสกุล' };
    if (!dept) return { success: false, msg: 'กรุณาระบุแผนก' };

    const ss = getSpreadsheet_();
    const sheet = getSheetOrThrow_(ss, 'Name');
    const data = sheet.getDataRange().getValues();
    const nameParts = fullName.split(' ');
    const fname = nameParts[0] || '';
    const lname = nameParts.slice(1).join(' ') || '';

    for (let i = 1; i < data.length; i++) {
      const existingFullName = String((data[i][0] || '') + ' ' + (data[i][1] || '')).trim().replace(/\s+/g, ' ');
      const existingDept = String(data[i][2] || '').trim();
      if (existingFullName === fullName && existingDept === dept) {
        return { success: true, msg: 'มีรายชื่อนี้ใน dropdown อยู่แล้วครับ', fullName, dept };
      }
    }

    sheet.appendRow([fname, lname, dept]);
    clearAppCache_();
    return { success: true, msg: 'เพิ่มรายชื่อใน dropdown เรียบร้อยครับ', fullName, dept };
  } catch (error) { return { success: false, msg: error.message }; }
}

function uploadImageToDrive(base64Data, filename) {
  if (!base64Data) return "";
  if (base64Data.startsWith("http")) return base64Data; 
  try {
    const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
    const blob = Utilities.newBlob(Utilities.base64Decode(base64Data.split(',')[1]), 'image/jpeg', filename + ".jpg");
    const file = folder.createFile(blob);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch(e) {}
    return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w800";
  } catch(e) { throw new Error("Drive Error: " + e.message); }
}

function saveVehicleManagement(token, form, clientIp) {
  requireAdminSession_(token);
  return saveVehicle(form, clientIp, token);
}

function saveVehicle(form, clientIp, token) {
  try {
    requireAdminSession_(token);
    const ss = setupDatabase();
    const sheet = getSheetOrThrow_(ss, 'Vehicles');
    const logSheet = getSheetOrThrow_(ss, 'Logs');
    const actionEmail = getActionEmail_('ADMIN');
    const ip = resolveClientIp_(clientIp, form);
    
    let imgUrl = form.existingImg;
    if (form.imageBase64 && form.imageBase64.trim() !== '') {
      imgUrl = uploadImageToDrive(form.imageBase64, (form.plate || 'vehicle') + "_image_" + new Date().getTime());
    }

    if (form.id) {
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] == form.id) {
          const row = data[i];
          const activeStatus = vehicleFormField_(form, 'status', row, 11, 'ACTIVE');
          const isHistoryNextDueUpdate = String(form.managementAction || '') === 'แก้ไขรอบถัดไปประวัติ'
            && form.serviceHistoryEditIndex !== undefined
            && form.serviceHistoryEditIndex !== ''
            && form.serviceMile !== undefined;
          if (isHistoryNextDueUpdate) {
            const history = parseVehicleServiceHistory_(row[17]).map(function (item) {
              return normalizeServiceHistoryItem_(item, form.serviceIntervalKm || row[16]);
            });
            const editIndexRaw = Number(form.serviceHistoryEditIndex);
            if (!isNaN(editIndexRaw) && editIndexRaw >= 0 && editIndexRaw < history.length) {
              history[editIndexRaw].nextDueKm = parseFloat(form.serviceMile) || 0;
              form.serviceHistoryJson = JSON.stringify(history.slice(0, 30));
              if (editIndexRaw === 0) {
                form.serviceMile = history[0].nextDueKm;
                if (form.serviceRoundPlan && Array.isArray(form.serviceRoundPlan) && form.serviceRoundPlan.length) {
                  form.serviceRoundPlan[0] = history[0].nextDueKm;
                  form.serviceRoundPlanJson = JSON.stringify(form.serviceRoundPlan);
                }
              }
            }
          }
          const isPlanUpdate = String(form.managementAction || '') === 'ตั้งแผนเช็คระยะ';
          if (isPlanUpdate && form.serviceRoundPlan && Array.isArray(form.serviceRoundPlan)) {
            const cleaned = form.serviceRoundPlan.map(function (n) { return Math.round(parseFloat(n) || 0); }).filter(function (n) { return n > 0; });
            form.serviceRoundPlanJson = JSON.stringify(cleaned.slice(0, 10));
            if (cleaned.length > 0) form.serviceMile = cleaned[0];
          }
          const isServiceRecordUpdate = String(form.managementAction || '') === 'บันทึกเข้าศูนย์เช็คระยะ'
            && form.serviceLastDate
            && form.serviceLastKm !== undefined
            && form.serviceMile !== undefined;
          if (isServiceRecordUpdate) {
            const history = parseVehicleServiceHistory_(row[17]).map(function (item) {
              return normalizeServiceHistoryItem_(item, form.serviceIntervalKm);
            });
            const editIndexRaw = Number(form.serviceHistoryEditIndex);
            const hasEditIndex = !isNaN(editIndexRaw) && editIndexRaw >= 0 && editIndexRaw < history.length;
            const editedItem = {
              serviceDate: String(form.serviceLastDate || ''),
              serviceKm: parseFloat(form.serviceLastKm) || 0,
              nextDueKm: parseFloat(form.serviceMile) || 0,
              serviceBy: String(form.serviceLastBy || ''),
              intervalKm: parseFloat(form.serviceIntervalKm) || DEFAULT_SERVICE_INTERVAL_KM,
              roundNumber: parseInt(form.serviceRoundNumber, 10) || 0,
              roundDueKm: parseFloat(form.serviceRoundDueKm) || 0,
              recordedAt: new Date().toISOString()
            };
            if (hasEditIndex) {
              history[editIndexRaw] = editedItem;
            } else {
              history.unshift(editedItem);
            }
            if (history.length > 0) {
              const latest = normalizeServiceHistoryItem_(history[0], form.serviceIntervalKm);
              form.serviceLastDate = latest.serviceDate;
              form.serviceLastKm = latest.serviceKm;
              form.serviceLastBy = latest.serviceBy;
              form.serviceMile = latest.nextDueKm;
              form.serviceIntervalKm = latest.intervalKm;
            }
            form.serviceHistoryJson = JSON.stringify(history.slice(0, 30));
            const planFromRecord = [parseFloat(form.serviceMile) || 0];
            const intervalForPlan = parseFloat(form.serviceIntervalKm) || DEFAULT_SERVICE_INTERVAL_KM;
            for (let p = 1; p < 5; p++) planFromRecord.push(Math.round(planFromRecord[0] + p * intervalForPlan));
            form.serviceRoundPlanJson = JSON.stringify(planFromRecord.filter(function (n) { return n > 0; }));
          }
          if (!imgUrl) imgUrl = row[2] || '';
          const values = buildVehicleRowValues_(form, row, imgUrl, activeStatus);
          sheet.getRange(i + 1, 2, 1, values.length).setValues([values]);
          clearAppCache_();
          const plate = values[0] || row[1];
          const detail = form.managementAction ? String(form.managementAction) : `อัปเดตข้อมูลรถ/สถานะ (${activeStatus})`;
          appendLogRow_(logSheet, actionEmail, 'UPDATE_VEHICLE', plate, detail, form.editReason || '-', ip);
          return {success: true, msg: 'อัปเดตข้อมูลรถเรียบร้อยครับ'};
        }
      }
    } else {
      const newId = 'V_' + new Date().getTime();
      const currentMileNum = parseFloat(form.currentMile);
      if (!isFinite(currentMileNum) || currentMileNum < 0) {
        return { success: false, msg: 'กรุณาระบุไมล์ล่าสุดของรถใหม่' };
      }
      form.currentMile = currentMileNum;
      const activeStatus = vehicleFormField_(form, 'status', null, 0, 'ACTIVE');
      const values = buildVehicleRowValues_(form, [], imgUrl || '', activeStatus);
      sheet.appendRow([newId].concat(values));
      clearAppCache_();
      appendLogRow_(logSheet, actionEmail, 'ADD_VEHICLE', values[0], 'เพิ่มรถใหม่เข้าระบบ (ไมล์ ' + currentMileNum + ')', '-', ip);
      return {success: true, msg: 'เพิ่มรถเข้าระบบเรียบร้อยครับ'};
    }
  } catch (error) { return {success: false, msg: error.message}; }
}

/** ป้องกันข้อความจากผู้ใช้ถูกชีตตีความเป็นสูตร */
function sheetSafeText_(value) {
  const text = String(value == null ? '' : value);
  return /^[=+\-@']/.test(text) ? "'" + text : text;
}

/** รับเฉพาะ YYYY-MM-DD ที่เป็นวันที่จริง */
function parseDateOnlyStrict_(value) {
  const m = String(value == null ? '' : value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
  return d;
}

/**
 * ผู้ใช้ทุกบทบาทที่เข้าสู่ระบบแก้ได้เฉพาะ "หมายเหตุ" และ "วัน พ.ร.บ. หมด"
 * แก้เฉพาะช่องที่ส่งมา ช่องอื่นของรถไม่ถูกแตะ — บริษัท (TC) แก้ได้เฉพาะรถที่ตัวเองเห็น
 */
function updateVehicleInfo(form, clientIp, token) {
  try {
    const role = requireAppSession_(token);
    form = form || {};
    const id = String(form.id || '').trim();
    const hasRemarks = form.remarks !== undefined && form.remarks !== null;
    const hasActExpiry = form.actExpiry !== undefined && form.actExpiry !== null;
    if (!id) return { success: false, msg: 'ไม่พบรหัสรถ' };
    if (!hasRemarks && !hasActExpiry) return { success: false, msg: 'ไม่มีข้อมูลที่ต้องแก้ไข' };

    const remarks = hasRemarks ? String(form.remarks).trim() : '';
    if (remarks.length > VEHICLE_REMARKS_MAX_LEN) {
      return { success: false, msg: 'หมายเหตุยาวเกิน ' + VEHICLE_REMARKS_MAX_LEN + ' ตัวอักษร' };
    }
    const actExpiry = hasActExpiry ? parseDateOnlyStrict_(form.actExpiry) : null;
    if (hasActExpiry && !actExpiry) return { success: false, msg: 'วัน พ.ร.บ. หมด ไม่ถูกต้อง' };

    const ss = getSpreadsheet_();
    const sheet = getSheetOrThrow_(ss, 'Vehicles');
    let plate = '';
    const changes = [];
    withDataLock_(function () {
      const data = readTable_(sheet, VEHICLE_HEADERS.length);
      let index = -1;
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]).trim() === id) { index = i; break; }
      }
      const row = index > 0 ? data[index] : null;
      const hidden = row && String(row[11] || '') === 'HIDDEN';
      if (!row || (role !== 'ADMIN' && hidden) || (role === 'COMPANY' && !isTcVisibleVehicleRow_(row))) {
        throw new Error('ไม่พบรถในระบบ');
      }
      plate = row[1];
      if (hasActExpiry) {
        const oldMs = parseTimeSafe_(row[9]);
        const oldText = oldMs ? Utilities.formatDate(new Date(oldMs), 'Asia/Bangkok', 'dd/MM/yyyy') : '-';
        sheet.getRange(index + 1, 10).setValue(actExpiry);
        changes.push('พ.ร.บ. หมด: ' + oldText + ' -> ' + Utilities.formatDate(actExpiry, 'Asia/Bangkok', 'dd/MM/yyyy'));
      }
      if (hasRemarks) {
        sheet.getRange(index + 1, 11).setValue(sheetSafeText_(remarks));
        changes.push('หมายเหตุ: ' + (String(row[10] || '') || '-') + ' -> ' + (remarks || '-'));
      }
      mutateAppDataCache_(function (payload) {
        const car = (payload.vehicles || []).find(function (v) { return String(v.id).trim() === id; });
        if (!car) return;
        if (hasActExpiry) car.actExpiry = actExpiry.toISOString();
        if (hasRemarks) car.remarks = remarks;
      });
    });
    appendLogRow_(getSheetOrThrow_(ss, 'Logs'), getActionEmail_(role), 'UPDATE_VEHICLE_INFO', plate, changes.join(', '), '-', resolveClientIp_(clientIp, form));
    return { success: true, msg: 'บันทึกข้อมูลรถเรียบร้อยครับ' };
  } catch (error) { return { success: false, msg: error.message }; }
}

function setVehicleTcOptions_(token, vehicleId, companyVisibleOrEnabled, lineNotifyMaybe) {
  try {
    requireAdminSession_(token);
    const ss = setupDatabase();
    ensureVehiclesSheet_(ss);
    const sheet = getSheetOrThrow_(ss, 'Vehicles');
    const data = readTable_(sheet, VEHICLE_HEADERS.length);
    const logSheet = getSheetOrThrow_(ss, 'Logs');
    const actionEmail = getActionEmail_('ADMIN');
    let companyVisible;
    let lineNotify;
    if (typeof companyVisibleOrEnabled === 'object' && companyVisibleOrEnabled) {
      companyVisible = !!companyVisibleOrEnabled.companyVisible;
      lineNotify = !!companyVisibleOrEnabled.lineNotify;
    } else if (arguments.length >= 4 || lineNotifyMaybe !== undefined) {
      companyVisible = companyVisibleOrEnabled === true || String(companyVisibleOrEnabled).toLowerCase() === 'true' || companyVisibleOrEnabled === 1 || companyVisibleOrEnabled === '1';
      lineNotify = lineNotifyMaybe === true || String(lineNotifyMaybe).toLowerCase() === 'true' || lineNotifyMaybe === 1 || lineNotifyMaybe === '1';
    } else {
      // legacy single toggle: on = TC visible + LINE, off = neither
      const on = companyVisibleOrEnabled === true || String(companyVisibleOrEnabled).toLowerCase() === 'true' || companyVisibleOrEnabled === 1 || companyVisibleOrEnabled === '1';
      companyVisible = on;
      lineNotify = on;
    }
    if (!companyVisible) lineNotify = false;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0] || '').trim() !== String(vehicleId || '').trim()) continue;
      const groupId = normalizeVehicleGroupId_(data[i][21]);
      if (groupId === DEFAULT_VEHICLE_GROUP_ALL) {
        return { success: false, msg: 'รถทุกงาน (ALL) ไม่สามารถเปิดให้ TC เห็นได้' };
      }
      if (groupId !== COMPANY_VISIBLE_VEHICLE_GROUP) {
        return { success: false, msg: 'เฉพาะรถงานการประปาเท่านั้นที่ตั้งค่า TC / LINE ได้' };
      }
      const managedBy = companyVisible ? 'COMPANY' : 'EMD';
      sheet.getRange(i + 1, 21, 1, 3).setValues([[managedBy, groupId, companyVisible ? toYesNo_(lineNotify) : 'NO']]);
      clearAppCache_();
      let detail = 'ซ่อนจาก TC / ปิด LINE';
      if (companyVisible && lineNotify) detail = 'TC เห็น + แจ้ง LINE';
      else if (companyVisible) detail = 'TC เห็นในปฏิทินอย่างเดียว (ไม่แจ้ง LINE)';
      appendLogRow_(logSheet, actionEmail, 'UPDATE_VEHICLE', data[i][1], detail, '-', '-');
      return {
        success: true,
        msg: companyVisible
          ? (lineNotify ? 'เปิดให้ TC เห็นและแจ้ง LINE แล้ว' : 'เปิดให้ TC เห็นในปฏิทินอย่างเดียว (ไม่แจ้ง LINE)')
          : 'ซ่อนรถคันนี้จาก TC และปิด LINE แล้ว',
        companyVisible: companyVisible,
        lineNotify: lineNotify
      };
    }
    return { success: false, msg: 'ไม่พบรถ' };
  } catch (error) {
    return { success: false, msg: error.message };
  }
}

function setVehicleTcLineNotify(token, vehicleId, enabled) {
  return setVehicleTcOptions_(token, vehicleId, enabled);
}

function deleteVehicle(id, mode, clientIp, token) {
  try {
    requireAdminSession_(token);
    const ss = getSpreadsheet_();
    const vSheet = getSheetOrThrow_(ss, 'Vehicles');
    const vData = vSheet.getDataRange().getValues();
    const actionEmail = getActionEmail_('ADMIN');
    const ip = sanitizeClientIp_(clientIp);
    
    for (let i = 1; i < vData.length; i++) {
      if (vData[i][0] == id) {
        const plate = vData[i][1];
        
        if (mode === 'HARD') {
          vSheet.deleteRow(i + 1);
          const bSheet = getSheetOrThrow_(ss, 'Bookings');
          const bData = bSheet.getDataRange().getValues();
          let deletedCount = 0;
          for (let j = bData.length - 1; j >= 1; j--) { 
            if (bData[j][1] == plate) {
              bSheet.deleteRow(j + 1);
              deletedCount++;
            }
          }
          clearAppCache_();
          appendLogRow_(getSheetOrThrow_(ss, 'Logs'), actionEmail, 'HARD_DELETE', plate, `ลบรถ+ประวัติการจองถาวร (${deletedCount} รายการ)`, 'Admin ลบรถถาวร', ip);
          return {success: true, msg: 'ลบรถและประวัติการจองทั้งหมดแบบถาวรแล้วครับ'};
          
        } else {
          vSheet.getRange(i + 1, 12).setValue('HIDDEN');
          clearAppCache_();
          appendLogRow_(getSheetOrThrow_(ss, 'Logs'), actionEmail, 'SOFT_DELETE', plate, `ซ่อนรถออกจากระบบ`, 'Admin กดซ่อนรถ', ip);
          return {success: true, msg: 'ซ่อนรถคันนี้ออกจากหน้าเว็บเรียบร้อยแล้วครับ'};
        }
      }
    }
    return {success: false, msg: 'ไม่พบรหัสรถคันนี้ในระบบ'};
  } catch(e) { return {success: false, msg: e.message}; }
}

function bookingRecordFromForm_(form, fname, lname, bookingId, contactPhone, startMileValue, endMileValue, bookingParking, userEmail, existingRow) {
  const demoCar = !!(form && (
    form.demoCar === true || form.demoCar === 'YES' || form.demoCar === 'true' || form.demoCar === 1 || form.demoCar === '1' ||
    form.fakeTc === true || form.fakeTc === 'YES' || form.fakeTc === 'true' || form.fakeTc === 1 || form.fakeTc === '1'
  ));
  return {
    id: bookingId,
    plate: form.plate,
    name: fname,
    surname: lname,
    dept: form.dept || '',
    start: form.start,
    end: form.end,
    dest: form.dest || '',
    driver: form.driver || '',
    userEmail: userEmail || '',
    startMile: startMileValue,
    endMile: endMileValue,
    parkingSpot: bookingParking || '',
    contactPhone: contactPhone || '',
    handoverParking: existingRow ? (existingRow[14] || existingRow.handoverParking || '') : '',
    handoverBattery: existingRow ? (existingRow[15] || existingRow.handoverBattery || '') : '',
    handoverRecipient: existingRow ? (existingRow[16] || existingRow.handoverRecipient || '') : '',
    handoverAt: existingRow ? (existingRow[17] || existingRow.handoverAt || '') : '',
    demoCar: demoCar,
    fakeTc: demoCar
  };
}

function loadCachedTables_() {
  const cache = CacheService.getScriptCache();
  return readAppDataCache_(cache, APP_DATA_CORE_CACHE_KEY) || readAppDataCache_(cache, APP_DATA_CACHE_KEY);
}

function bookingToRow_(b) {
  b = b || {};
  return [
    b.id, b.plate, b.name, b.surname, b.dept, b.start, b.end, b.dest, b.driver,
    b.userEmail, b.startMile, b.endMile, b.parkingSpot, b.contactPhone,
    b.handoverParking, b.handoverBattery, b.handoverRecipient, b.handoverAt,
    isDemoCarBooking_(b) ? 'YES' : 'NO'
  ];
}

function vehicleToRow_(v) {
  v = v || {};
  const row = [];
  row[0] = v.id;
  row[1] = v.plate;
  row[20] = v.managedBy;
  row[21] = v.vehicleGroup;
  row[22] = v.tcLineNotify === true || v.tcLineNotify === 'YES' ? 'YES' : (v.managedBy === 'COMPANY' && v.tcLineNotify !== false && v.tcLineNotify !== 'NO' ? 'YES' : 'NO');
  return row;
}

function rowsFromPayload_(payload) {
  return {
    bData: [[]].concat((payload.bookings || []).map(bookingToRow_)),
    vData: [[]].concat((payload.vehicles || []).map(vehicleToRow_))
  };
}

function findSheetRowById_(sheet, id, col, hintRows) {
  const want = String(id || '').trim();
  if (!want || !sheet) return 0;
  const maxRows = Math.max(sheet.getMaxRows(), 1);
  const height = Math.min(Math.max(Number(hintRows) || 0, 2) + 20, maxRows);
  const values = sheet.getRange(1, col, height, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][0]).trim() === want) return i + 1;
  }
  if (height >= maxRows) return 0;
  const cell = sheet.getRange(1, col, maxRows, 1).createTextFinder(want).matchEntireCell(true).findNext();
  return cell ? cell.getRow() : 0;
}

function findSheetRowByPlate_(sheet, plate, hintRows) {
  const want = normalizePlateKey_(plate);
  if (!want || !sheet) return 0;
  const maxRows = Math.max(sheet.getMaxRows(), 1);
  const height = Math.min(Math.max(Number(hintRows) || 0, 2) + 10, maxRows);
  const values = sheet.getRange(1, 2, height, 1).getValues();
  for (let i = 0; i < values.length; i++) {
    if (normalizePlateKey_(values[i][0]) === want) return i + 1;
  }
  return 0;
}

function hasBookingConflict_(bData, form, newStart, newEnd, isDemo) {
  // DEMO CAR ไม่บล็อกการจองจริง และจองจริงไม่บล็อก DEMO CAR
  if (isDemo) return false;
  for (let i = 1; i < bData.length; i++) {
    if (String(bData[i][1]).trim() !== String(form.plate).trim()) continue;
    if (String(bData[i][0]).trim() === String(form.id || '').trim()) continue;
    if (isDemoCarBooking_(bData[i])) continue;
    const exEndMile = parseMileageNumberStrict_(bData[i][11]);
    if (exEndMile !== null && exEndMile > 0) continue;
    if (newStart < parseTimeSafe_(bData[i][6]) && newEnd > parseTimeSafe_(bData[i][5])) return true;
  }
  return false;
}

function saveBooking(form, clientIp, token) {
  try {
    const role = requireMutationAccess_(token);
    const newStart = parseTimeSafe_(form.start);
    const newEnd = parseTimeSafe_(form.end);
    if (!newStart || !newEnd || newStart >= newEnd) {
      return {success: false, msg: 'ช่วงเวลาเริ่ม/สิ้นสุดไม่ถูกต้อง'};
    }

    const ip = resolveClientIp_(clientIp, form);
    const payload = loadCachedTables_();
    let ss = null;
    function spreadsheet_() {
      if (!ss) ss = getSpreadsheet_();
      return ss;
    }

    let bData;
    let vData;
    if (payload && Array.isArray(payload.bookings) && Array.isArray(payload.vehicles)) {
      const rows = rowsFromPayload_(payload);
      bData = rows.bData;
      vData = rows.vData;
    } else {
      ss = getSpreadsheet_();
      bData = readTable_(getSheetOrThrow_(ss, 'Bookings'), 19);
      vData = readTable_(getSheetOrThrow_(ss, 'Vehicles'), VEHICLE_HEADERS.length);
    }

    if (form.id && form.demoCar === undefined && form.fakeTc === undefined) {
      // เช่น หน้าอัปเดตไมล์ที่ไม่ได้ส่งสถานะ DEMO CAR มา — ใช้ค่าเดิมของการจอง
      const current = bData.find(function (b) { return String(b[0]).trim() === String(form.id).trim(); });
      form.demoCar = !!current && isDemoCarBooking_(current);
    }
    const wantDemoCar = !!(form && (
      form.demoCar === true || form.demoCar === 'YES' || form.demoCar === 'true' || form.demoCar === 1 || form.demoCar === '1' ||
      form.fakeTc === true || form.fakeTc === 'YES' || form.fakeTc === 'true' || form.fakeTc === 1 || form.fakeTc === '1'
    ));
    if (wantDemoCar && role !== 'ADMIN') {
      return { success: false, msg: 'เฉพาะ Admin เท่านั้นที่จองแบบ DEMO CAR ได้' };
    }
    const plateIsCompanyVisible = (function () {
      for (let i = 1; i < vData.length; i++) {
        if (normalizePlateKey_(vData[i][1]) === normalizePlateKey_(form.plate)) {
          return isTcVisibleVehicleRow_(vData[i]);
        }
      }
      return false;
    })();
    if (wantDemoCar && !plateIsCompanyVisible) {
      return { success: false, msg: 'DEMO CAR ใช้ได้เฉพาะรถที่เปิดให้บริษัท (TC) เห็นในปฏิทิน' };
    }

    const groupValidation = validateVehicleGroupBooking_(form.plate, form.dept, form.dest);
    if (!groupValidation.success) return groupValidation;

    let contactPhone = '';
    if (!wantDemoCar) {
      const phoneValidation = validateBookingPhone_(form.plate, form.contactPhone, vData);
      if (!phoneValidation.success) return phoneValidation;
      contactPhone = phoneValidation.phone || '';
    }

    const conflictMsg = 'มีการจองซ้ำซ้อน รถคันนี้ถูกจองในช่วงเวลานี้แล้วครับ';
    if (hasBookingConflict_(bData, form, newStart, newEnd, wantDemoCar)) {
      return {success: false, msg: conflictMsg};
    }
    // ตรวจซ้ำภายใต้ lock ด้วยข้อมูลล่าสุด กันสองคนกดจองรถคันเดียวกันพร้อมกัน
    function assertNoConflictLocked_(bSheet) {
      if (hasBookingConflict_(readTable_(bSheet, 19), form, newStart, newEnd, wantDemoCar)) throw new Error(conflictMsg);
    }

    const actionEmail = getActionEmail_(role);
    const nameParts = String(form.user || '').trim().split(' ');
    const fname = nameParts[0] || '';
    const lname = nameParts.slice(1).join(' ') || '';

    let addedDept = false;
    const dept = String(form.dept || '').trim();
    if (dept) {
      const known = payload && (payload.names || []).some(function (n) {
        return String(n.dept || '').trim() === dept;
      });
      if (!known) {
        const nSheet = getSheetOrThrow_(spreadsheet_(), 'Name');
        const lastNameRow = Math.max(nSheet.getLastRow(), 1);
        const nData = nSheet.getRange(1, 3, lastNameRow, 1).getValues().map(function (r) { return r[0]; });
        if (nData.indexOf(dept) === -1) {
          nSheet.appendRow(['', '', dept]);
          addedDept = true;
        }
      }
    }

    const mileageValidation = validateBookingMileage_(form, bData, newStart, newEnd);
    if (!mileageValidation.success) return mileageValidation;

    const startMileValue = mileageValidation.startMile;
    const endMileValue = mileageValidation.endMile;
    const hasPostTripMile = endMileValue !== '' && endMileValue > 0;
    const bookingParking = hasPostTripMile ? (form.parkingSpot || '').trim() : '';
    const vehiclePatch = hasPostTripMile
      ? { plate: form.plate, currentMile: endMileValue, parkingSpot: bookingParking }
      : null;
    const bookingHint = (payload && payload.bookings ? payload.bookings.length : bData.length);
    const vehicleHint = (payload && payload.vehicles ? payload.vehicles.length : vData.length);

    if (form.id) {
      let existingRow = null;
      for (let i = 1; i < bData.length; i++) {
        if (String(bData[i][0]).trim() === String(form.id).trim()) {
          existingRow = bData[i];
          break;
        }
      }
      if (!existingRow) return { success: false, msg: 'ไม่พบรหัสการจองนี้ในระบบ' };
      if (role !== 'ADMIN') {
        form.demoCar = isDemoCarBooking_(existingRow);
        form.fakeTc = form.demoCar;
      } else if (!Object.prototype.hasOwnProperty.call(form, 'demoCar') && !Object.prototype.hasOwnProperty.call(form, 'fakeTc')) {
        form.demoCar = isDemoCarBooking_(existingRow);
        form.fakeTc = form.demoCar;
      } else {
        form.demoCar = !!(form.demoCar || form.fakeTc);
        form.fakeTc = form.demoCar;
      }
      const saved = bookingRecordFromForm_(form, fname, lname, form.id, contactPhone, startMileValue, endMileValue, bookingParking, form.originalEmail || existingRow[9], existingRow);
      ensureBookingsExtraColumns_(spreadsheet_());
      const bSheet = getSheetOrThrow_(spreadsheet_(), 'Bookings');
      const vSheet = getSheetOrThrow_(spreadsheet_(), 'Vehicles');
      withDataLock_(function () {
        const sheetRow = findSheetRowById_(bSheet, form.id, 1, bookingHint);
        if (!sheetRow) throw new Error('ไม่พบรหัสการจองนี้ในระบบ');
        assertNoConflictLocked_(bSheet);
        if (hasPostTripMile) {
          const vRow = findSheetRowByPlate_(vSheet, form.plate, vehicleHint);
          if (vRow) {
            vSheet.getRange(vRow, 8).setValue(endMileValue);
            if (bookingParking) vSheet.getRange(vRow, 9).setValue(bookingParking);
          }
        }
        bSheet.getRange(sheetRow, 2, 1, 13).setValues([[form.plate, fname, lname, form.dept, "'" + form.start, "'" + form.end, form.dest, form.driver, saved.userEmail, startMileValue, endMileValue, bookingParking, contactPhone]]);
        bSheet.getRange(sheetRow, 19).setValue(saved.demoCar ? 'YES' : 'NO');
        if (addedDept) clearAppCache_();
        else upsertBookingCache_(saved, vehiclePatch);
      });
      appendLogRow_(getSheetOrThrow_(spreadsheet_(), 'Logs'), actionEmail, 'UPDATE_BOOKING', form.plate, (saved.demoCar ? 'DEMO CAR · ' : '') + 'แก้ไข/คืนรถ (จุดจอด: ' + (bookingParking || '-') + ', ไมล์: ' + (startMileValue || '-') + ' -> ' + (endMileValue || '-') + ', โทร: ' + (contactPhone || '-') + ')', form.editReason || '-', ip);
      const lineNotify = notifyCompanyBookingLine_(spreadsheet_(), 'UPDATE', Object.assign(buildBookingNotifyObject_(form, fname, lname, form.id, contactPhone), { demoCar: saved.demoCar, fakeTc: saved.demoCar }), { skip: form.skipLineNotify || saved.demoCar, vData: vData });
      return { success: true, msg: 'อัปเดตการจองและจุดจอดเรียบร้อยครับ', booking: saved, lineNotify: lineNotify };
    }

    const newBookingId = 'B_' + new Date().getTime() + '_' + Math.floor(Math.random() * 1000);
    form.demoCar = wantDemoCar;
    form.fakeTc = wantDemoCar;
    const saved = bookingRecordFromForm_(form, fname, lname, newBookingId, contactPhone, startMileValue, endMileValue, bookingParking, actionEmail, null);
    ensureBookingsExtraColumns_(spreadsheet_());
    const bSheet = getSheetOrThrow_(spreadsheet_(), 'Bookings');
    const vSheet = getSheetOrThrow_(spreadsheet_(), 'Vehicles');
    withDataLock_(function () {
      assertNoConflictLocked_(bSheet);
      if (hasPostTripMile) {
        const vRow = findSheetRowByPlate_(vSheet, form.plate, vehicleHint);
        if (vRow) {
          vSheet.getRange(vRow, 8).setValue(endMileValue);
          if (bookingParking) vSheet.getRange(vRow, 9).setValue(bookingParking);
        }
      }
      bSheet.appendRow([newBookingId, form.plate, fname, lname, form.dept, "'" + form.start, "'" + form.end, form.dest, form.driver, actionEmail, startMileValue, endMileValue, bookingParking, contactPhone, '', '', '', '', saved.demoCar ? 'YES' : 'NO']);
      if (addedDept) clearAppCache_();
      else upsertBookingCache_(saved, vehiclePatch);
    });
    appendLogRow_(getSheetOrThrow_(spreadsheet_(), 'Logs'), actionEmail, 'CREATE_BOOKING', form.plate, (saved.demoCar ? 'DEMO CAR · ' : '') + 'จองไป ' + form.dest + ' (โทร: ' + (contactPhone || '-') + ')', '-', ip);
    const lineNotify = notifyCompanyBookingLine_(spreadsheet_(), 'NEW', Object.assign(buildBookingNotifyObject_(form, fname, lname, newBookingId, contactPhone), { demoCar: saved.demoCar, fakeTc: saved.demoCar }), { skip: saved.demoCar, vData: vData });
    return { success: true, msg: saved.demoCar ? 'บันทึก DEMO CAR สำเร็จครับ' : 'บันทึกการจองสำเร็จครับ', booking: saved, lineNotify: lineNotify };
  } catch (error) { return {success: false, msg: error.message}; }
}

function recordVehicleHandover(form, clientIp, token) {
  try {
    requireCompanyHandoverAccess_(token);
    const ss = setupDatabase();
    if (!isCompanyHandoverFeatureEnabled_(ss)) {
      return { success: false, msg: 'Admin ปิดฟังก์ชันส่งมอบกุญแจชั่วคราว' };
    }
    const bookingId = String((form && form.bookingId) || '').trim();
    const parking = String((form && form.handoverParking) || '').trim();
    const battery = String((form && form.handoverBattery) || '').trim();
    const recipient = String((form && form.handoverRecipient) || '').trim();
    const isEdit = !!(form && form.edit);
    if (!bookingId) return { success: false, msg: 'ไม่พบรหัสการจอง' };
    if (!parking) return { success: false, msg: 'กรุณาระบุจุดจอดรถ' };
    if (!battery) return { success: false, msg: 'กรุณาระบุแบตเตอรี่คงเหลือ' };
    if (!recipient) return { success: false, msg: 'กรุณาระบุผู้ใช้รถที่รับกุญแจ' };

    ensureBookingsHandoverColumns_(ss);
    const bSheet = getSheetOrThrow_(ss, 'Bookings');
    const bData = bSheet.getDataRange().getValues();
    let rowIndex = -1;
    let row = null;
    for (let i = 1; i < bData.length; i++) {
      if (String(bData[i][0] || '').trim() === bookingId) {
        rowIndex = i + 1;
        row = bData[i];
        break;
      }
    }
    if (!row) return { success: false, msg: 'ไม่พบการจอง' };
    const plate = String(row[1] || '').trim();
    if (!isCompanyLineNotifyPlate_(ss, plate)) {
      return { success: false, msg: 'รถคันนี้ตั้งเป็นเห็นในปฏิทินอย่างเดียว — ไม่ต้องส่งมอบกุญแจ / แจ้ง LINE' };
    }
    const hasExisting = String(row[17] || '').trim() || String(row[16] || '').trim();
    if (isEdit) {
      if (!hasExisting) return { success: false, msg: 'ยังไม่มีข้อมูลส่งมอบให้แก้ไข' };
    } else if (hasExisting) {
      return { success: false, msg: 'ส่งมอบกุญแจรถครั้งนี้แล้ว — ใช้แก้ไขข้อมูลแทน' };
    }
    const startMs = parseTimeSafe_(row[5]);
    const endMs = parseTimeSafe_(row[6]);
    if (!startMs || !endMs) return { success: false, msg: 'ข้อมูลเวลาการจองไม่ถูกต้อง' };
    if (Date.now() > endMs) return { success: false, msg: 'การจองนี้สิ้นสุดแล้ว' };
    const visibleFromMs = parseTimeSafe_(COMPANY_BOOKING_VISIBLE_FROM + ' 00:00:00');
    if (startMs < visibleFromMs) return { success: false, msg: 'ไม่สามารถส่งมอบการจองนี้ได้' };

    const handoverAt = isEdit ? (row[17] || new Date()) : new Date();
    bSheet.getRange(rowIndex, 15, 1, 4).setValues([[parking, battery, recipient, handoverAt]]);

    const vSheet = getSheetOrThrow_(ss, 'Vehicles');
    const vData = vSheet.getDataRange().getValues();
    for (let i = 1; i < vData.length; i++) {
      if (normalizePlateKey_(vData[i][1]) === normalizePlateKey_(plate)) {
        vSheet.getRange(i + 1, 9).setValue(parking);
        break;
      }
    }

    mutateAppDataCache_(function (payload) {
      const list = payload.bookings || [];
      for (let i = 0; i < list.length; i++) {
        if (String(list[i].id) !== bookingId) continue;
        list[i].handoverParking = parking;
        list[i].handoverBattery = battery;
        list[i].handoverRecipient = recipient;
        list[i].handoverAt = handoverAt;
        break;
      }
      const vehicles = payload.vehicles || [];
      for (let i = 0; i < vehicles.length; i++) {
        if (normalizePlateKey_(vehicles[i].plate) !== normalizePlateKey_(plate)) continue;
        vehicles[i].parkingSpot = parking;
        break;
      }
    });
    const ip = resolveClientIp_(clientIp, form);
    const logSheet = getSheetOrThrow_(ss, 'Logs');
    appendLogRow_(logSheet, 'TC Company', isEdit ? 'HANDOVER_EDIT' : 'HANDOVER', plate,
      (isEdit ? 'แก้ไขส่งมอบ' : 'ส่งมอบกุญแจ') + ' จุดจอด: ' + parking + ', แบต: ' + battery + ', ผู้รับ: ' + recipient, '-', ip);

    const notifyBooking = {
      id: bookingId,
      plate: plate,
      name: row[2] || '',
      surname: row[3] || '',
      dept: row[4] || '',
      start: row[5],
      end: row[6],
      dest: row[7] || '',
      driver: row[8] || '',
      contactPhone: row[13] || '',
      handoverParking: parking,
      handoverBattery: battery,
      handoverRecipient: recipient,
      handoverAt: handoverAt
    };
    const lineNotify = notifyCompanyHandoverLine_(ss, notifyBooking, isEdit);
    return {
      success: true,
      msg: isEdit
        ? (lineNotify.status === 'sent' ? 'แก้ไขข้อมูลส่งมอบและแจ้ง LINE แล้ว' : 'แก้ไขข้อมูลส่งมอบแล้ว')
        : (lineNotify.status === 'sent' ? 'บันทึกส่งมอบกุญแจและแจ้ง LINE แล้ว' : 'บันทึกส่งมอบกุญแจแล้ว'),
      lineNotify: lineNotify
    };
  } catch (error) {
    return { success: false, msg: error.message };
  }
}

function deleteBooking(id, reason, clientIp, token) {
  if (id && typeof id === 'object') {
    const p = id;
    clientIp = p.clientIp || clientIp || '';
    reason = p.reason != null ? p.reason : reason;
    token = p.token || token || '';
    id = p.id;
  }
  try {
    const role = requireMutationAccess_(token);
    const actionEmail = getActionEmail_(role);
    const ip = sanitizeClientIp_(clientIp);
    const payload = loadCachedTables_();
    let row = null;
    if (payload && Array.isArray(payload.bookings)) {
      const found = payload.bookings.find(function (b) { return String(b.id) === String(id); });
      if (found) row = bookingToRow_(found);
    }
    const ss = getSpreadsheet_();
    const bSheet = getSheetOrThrow_(ss, 'Bookings');
    if (!row) {
      const data = readTable_(bSheet, 18);
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(id)) {
          row = data[i];
          break;
        }
      }
    }
    if (!row) return {success: false, msg: 'ไม่พบรหัสการจองนี้ในระบบ'};

    const plate = row[1];
    const dest = row[7];
    const startMs = parseTimeSafe_(row[5]);
    const isPast = startMs && startMs < Date.now();
    const reasonText = String(reason || '').trim();
    if (isPast && !reasonText) {
      return { success: false, msg: 'การจองนี้ผ่านวันเวลาแล้ว กรุณาระบุเหตุผลในการลบ' };
    }
    const bookingNotify = {
      id: row[0],
      plate: row[1],
      name: row[2],
      surname: row[3],
      dept: row[4],
      start: row[5],
      end: row[6],
      dest: row[7],
      driver: row[8],
      contactPhone: row[13] || ''
    };
    const hint = payload && payload.bookings ? payload.bookings.length : 0;
    withDataLock_(function () {
      const sheetRow = findSheetRowById_(bSheet, id, 1, hint || bSheet.getLastRow());
      if (!sheetRow) throw new Error('ไม่พบรหัสการจองนี้ในระบบ');
      bSheet.deleteRow(sheetRow);
      removeBookingCache_(row[0]);
    });
    appendLogRow_(getSheetOrThrow_(ss, 'Logs'), actionEmail, 'DELETE_BOOKING', plate, 'ลบการจองไป ' + dest, reasonText || 'ผู้ใช้กดยกเลิก/ลบการจอง', ip);
    notifyCompanyBookingLine_(ss, 'DELETE', bookingNotify, payload ? { vData: rowsFromPayload_(payload).vData } : undefined);
    return {success: true, msg: 'ลบข้อมูลการจองเรียบร้อยแล้วครับ'};
  } catch(e) { return {success: false, msg: e.message}; }
}

function setupDailyTrigger() {
  ScriptApp.newTrigger('dailyExpiryCheck').timeBased().atHour(8).everyDays(1).create();
}

function setupNotificationTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    const fn = trigger.getHandlerFunction();
    if (fn === 'deliveryReminderCheck' || fn === 'dailyDeliverySummary') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('deliveryReminderCheck').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('dailyDeliverySummary').timeBased().atHour(8).everyDays(1).create();
}

function getLineConfig_() {
  const props = PropertiesService.getScriptProperties();
  let token = String(props.getProperty('LineChannelAccessToken') || '').trim();
  let groupId = String(props.getProperty('LineGroupId') || '').trim();
  let reminderMin = parseInt(props.getProperty('LineReminderMinutes') || '180', 10) || 180;
  if (!token || !groupId) {
    const ss = setupDatabase();
    const sData = getSheetOrThrow_(ss, 'Settings').getDataRange().getValues();
    for (let i = 1; i < sData.length; i++) {
      if (sData[i][0] === 'LineChannelAccessToken' && !token) token = String(sData[i][1] || '').trim();
      if (sData[i][0] === 'LineGroupId' && !groupId) groupId = String(sData[i][1] || '').trim();
      if (sData[i][0] === 'LineReminderMinutes') reminderMin = parseInt(sData[i][1], 10) || reminderMin;
    }
  }
  return { token: token, groupId: groupId, reminderMin: reminderMin };
}

function appendLineMessageFooter_(text) {
  const body = String(text || '').trim();
  if (!body) return body;
  if (body.indexOf('pongvitsam.github.io/EMD_CAR') >= 0) return body;
  return body + LINE_MESSAGE_FOOTER;
}

function sendLineMessage_(text, cfgOverride) {
  const sent = sendLineMessageDetailed_(text, cfgOverride);
  return sent.success;
}

function sendLineMessageDetailed_(text, cfgOverride) {
  const cfg = Object.assign({}, getLineConfig_(), cfgOverride || {});
  if (!cfg.token) return { success: false, msg: 'ยังไม่ได้ตั้ง Channel Access Token' };
  if (!cfg.groupId) return { success: false, msg: 'ยังไม่ได้ตั้ง Group ID' };
  if (!text) return { success: false, msg: 'ไม่มีข้อความที่จะส่ง' };
  try {
    const res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + cfg.token },
      payload: JSON.stringify({
        to: cfg.groupId,
        messages: [{ type: 'text', text: String(appendLineMessageFooter_(text)).slice(0, 5000) }]
      }),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    if (code >= 200 && code < 300) return { success: true, msg: 'ส่งข้อความ LINE สำเร็จ' };
    return { success: false, msg: 'LINE API ตอบกลับ ' + code + ': ' + String(res.getContentText() || '').slice(0, 300) };
  } catch (err) {
    return { success: false, msg: String(err.message || err) };
  }
}

function formatLineDateTime_(value) {
  const ms = parseTimeSafe_(value);
  if (!ms) return String(value || '-');
  const d = new Date(ms);
  return Utilities.formatDate(d, 'Asia/Bangkok', 'dd/MM/yyyy HH:mm');
}

function buildBookingNotifyObject_(form, fname, lname, bookingId, contactPhone) {
  return {
    id: bookingId || form.id || '',
    plate: form.plate,
    name: fname,
    surname: lname,
    dept: form.dept,
    start: form.start,
    end: form.end,
    dest: form.dest,
    driver: form.driver,
    contactPhone: contactPhone || form.contactPhone || ''
  };
}

function isCompanyVisiblePlate_(ss, plate, vData) {
  const rows = vData || getSheetOrThrow_(ss, 'Vehicles').getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (normalizePlateKey_(rows[i][1]) === normalizePlateKey_(plate)) {
      return isTcVisibleVehicleRow_(rows[i]);
    }
  }
  return false;
}

function isCompanyLineNotifyPlate_(ss, plate, vData) {
  const rows = vData || getSheetOrThrow_(ss, 'Vehicles').getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (normalizePlateKey_(rows[i][1]) === normalizePlateKey_(plate)) {
      return isTcLineNotifyVehicleRow_(rows[i]);
    }
  }
  return false;
}

function isCompanyManagedPlate_(ss, plate, vData) {
  return isCompanyVisiblePlate_(ss, plate, vData);
}

function formatHandoverLineMessage_(booking, isEdit) {
  const userName = String((booking.name || '') + ' ' + (booking.surname || '')).trim() || '-';
  const driverName = String(booking.driver || '').trim();
  const lines = [
    isEdit ? '✏️ แก้ไขข้อมูลส่งมอบกุญแจ' : '🔑 บริษัทส่งมอบกุญแจให้ผู้ใช้รถแล้ว',
    'ทะเบียน: ' + (booking.plate || '-'),
    'ผู้จอง: ' + userName + (booking.dept ? ' (' + booking.dept + ')' : ''),
    driverName ? ('ผู้ขับขี่: ' + driverName) : '',
    'เวลาจอง: ' + formatLineDateTime_(booking.start) + ' - ' + formatLineDateTime_(booking.end),
    'จุดหมาย: ' + (booking.dest || '-'),
    '📍 จุดจอด: ' + (booking.handoverParking || '-'),
    '🔋 แบตคงเหลือ: ' + (booking.handoverBattery || '-'),
    '👤 ผู้ใช้รถ (ผู้รับกุญแจ): ' + (booking.handoverRecipient || '-')
  ].filter(function (line) { return line; });
  if (booking.handoverAt) {
    lines.push('⏱ ส่งมอบเมื่อ: ' + formatLineDateTime_(booking.handoverAt));
  }
  if (booking.contactPhone) {
    lines.push('📞 ติดต่อผู้จอง: ' + booking.contactPhone);
  }
  return lines.join('\n');
}

function notifyCompanyHandoverLine_(ss, booking, isEdit) {
  if (!booking || !booking.plate) return { status: 'skipped', reason: 'no_booking' };
  if (!isCompanyLineNotifyPlate_(ss, booking.plate)) {
    return { status: 'skipped', reason: 'calendar_only_or_not_tc', msg: 'รถคันนี้ไม่แจ้ง LINE' };
  }
  const cfg = getLineConfig_();
  if (!cfg.token || !cfg.groupId) {
    return { status: 'failed', reason: 'missing_config', msg: 'ยังไม่ได้บันทึก LINE Token / Group ID' };
  }
  const sendResult = sendLineMessageDetailed_(formatHandoverLineMessage_(booking, isEdit));
  return {
    status: sendResult.success ? 'sent' : 'failed',
    reason: sendResult.success ? 'ok' : 'line_api',
    msg: sendResult.msg
  };
}

function formatBookingLineMessage_(eventType, booking) {
  const userName = String((booking.name || '') + ' ' + (booking.surname || '')).trim() || '-';
  const titleMap = {
    NEW: '🚗 จองใหม่ — ส่งรถตามเวลา',
    UPDATE: '✏️ แก้ไขการจอง',
    DELETE: '❌ ยกเลิกการจอง',
    REMINDER: '⏰ เตือนก่อนส่งรถ',
    DAILY: '📋 สรุปรายการส่งรถพรุ่งนี้'
  };
  const lines = [
    titleMap[eventType] || '📢 แจ้งเตือนการจอง',
    'ทะเบียน: ' + (booking.plate || '-'),
    'ผู้จอง: ' + userName + (booking.dept ? ' (' + booking.dept + ')' : ''),
    'เวลา: ' + formatLineDateTime_(booking.start) + ' - ' + formatLineDateTime_(booking.end),
    'จุดหมาย: ' + (booking.dest || '-'),
    'ผู้ขับ: ' + (booking.driver || '-')
  ];
  if (booking.contactPhone) {
    lines.push('📞 ติดต่อ: ' + booking.contactPhone);
  }
  return lines.join('\n');
}

function notifyCompanyBookingLine_(ss, eventType, booking, options) {
  const result = tryNotifyCompanyBookingLine_(ss, eventType, booking, options);
  return result;
}

function tryNotifyCompanyBookingLine_(ss, eventType, booking, options) {
  options = options || {};
  if (options.skip) return { status: 'skipped', reason: 'skip_flag' };
  if (!booking || !booking.plate) return { status: 'skipped', reason: 'no_booking' };
  if (isDemoCarBooking_(booking)) return { status: 'skipped', reason: 'demo_car' };
  if (!isCompanyLineNotifyPlate_(ss, booking.plate, options.vData)) {
    if (isCompanyVisiblePlate_(ss, booking.plate, options.vData)) {
      return {
        status: 'skipped',
        reason: 'calendar_only',
        msg: 'รถคันนี้ให้ TC เห็นในปฏิทินอย่างเดียว — ไม่ส่ง LINE'
      };
    }
    return {
      status: 'skipped',
      reason: 'not_company_car',
      msg: 'รถคันนี้ไม่ได้ตั้งเป็นเก็บ/ส่งโดยบริษัท (TC) — ไม่ส่ง LINE'
    };
  }
  const cfg = getLineConfig_();
  if (!cfg.token || !cfg.groupId) {
    return {
      status: 'failed',
      reason: 'missing_config',
      msg: 'ยังไม่ได้บันทึก LINE Token / Group ID ใน Admin → ตั้งค่าระบบ'
    };
  }
  const sendResult = sendLineMessageDetailed_(formatBookingLineMessage_(eventType, booking));
  return {
    status: sendResult.success ? 'sent' : 'failed',
    reason: sendResult.success ? 'ok' : 'line_api',
    msg: sendResult.msg
  };
}

function getCompanyManagedPlates_(ss) {
  const vData = getSheetOrThrow_(ss, 'Vehicles').getDataRange().getValues();
  const plates = {};
  for (let i = 1; i < vData.length; i++) {
    if (isTcLineVisibleVehicleRow_(vData[i])) {
      plates[normalizePlateKey_(vData[i][1])] = vData[i][1];
    }
  }
  return plates;
}

function deliveryReminderCheck() {
  warmAppCache_();
  pruneExpiredProperties_(100);
  const ss = setupDatabase();
  const cfg = getLineConfig_();
  if (!cfg.token || !cfg.groupId) return;
  const companyPlates = getCompanyManagedPlates_(ss);
  const bData = getSheetOrThrow_(ss, 'Bookings').getDataRange().getValues();
  const now = Date.now();
  const windowMs = cfg.reminderMin * 60 * 1000;
  // Trigger runs every 15 minutes — accept from (reminderMin) down to ~25 minutes before start
  // so a booking is not skipped if the exact ±5min slice is missed between runs.
  const earliestMs = windowMs;
  const latestMs = 25 * 60 * 1000;
  const cache = CacheService.getScriptCache();

  for (let i = 1; i < bData.length; i++) {
    const plateKey = normalizePlateKey_(bData[i][1]);
    if (!companyPlates[plateKey] || isDemoCarBooking_(bData[i])) continue;
    const startMs = parseTimeSafe_(bData[i][5]);
    if (!startMs || startMs <= now) continue;
    const diff = startMs - now;
    if (diff > earliestMs || diff < latestMs) continue;
    const bookingId = String(bData[i][0] || '');
    const cacheKey = LINE_REMINDER_CACHE_PREFIX + bookingId;
    if (wasReminderAlreadySent_(bookingId, cache)) continue;
    const booking = {
      id: bookingId,
      plate: bData[i][1],
      name: bData[i][2],
      surname: bData[i][3],
      dept: bData[i][4],
      start: bData[i][5],
      end: bData[i][6],
      dest: bData[i][7],
      driver: bData[i][8],
      contactPhone: bData[i][13] || ''
    };
    if (sendLineMessage_(formatBookingLineMessage_('REMINDER', booking))) {
      try {
        PropertiesService.getScriptProperties().setProperty(cacheKey, String(startMs));
      } catch (err) {}
      cache.put(cacheKey, '1', 86400);
    }
  }
}

function wasReminderAlreadySent_(bookingId, cache) {
  const cacheKey = LINE_REMINDER_CACHE_PREFIX + bookingId;
  if (cache.get(cacheKey) === '1') return true;
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty(cacheKey)) {
      cache.put(cacheKey, '1', 86400);
      return true;
    }
  } catch (err) {}
  return false;
}

function dailyDeliverySummary() {
  const ss = setupDatabase();
  const cfg = getLineConfig_();
  if (!cfg.token || !cfg.groupId) return;
  const companyPlates = getCompanyManagedPlates_(ss);
  const bData = getSheetOrThrow_(ss, 'Bookings').getDataRange().getValues();
  const tz = 'Asia/Bangkok';
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const targetKey = Utilities.formatDate(tomorrow, tz, 'yyyy-MM-dd');
  const items = [];

  for (let i = 1; i < bData.length; i++) {
    const plateKey = normalizePlateKey_(bData[i][1]);
    if (!companyPlates[plateKey] || isDemoCarBooking_(bData[i])) continue;
    const startMs = parseTimeSafe_(bData[i][5]);
    if (!startMs) continue;
    const startKey = Utilities.formatDate(new Date(startMs), tz, 'yyyy-MM-dd');
    if (startKey !== targetKey) continue;
    items.push({
      startMs: startMs,
      line: formatLineDateTime_(bData[i][5]) + ' ' + bData[i][1] + ' — ' +
        String((bData[i][2] || '') + ' ' + (bData[i][3] || '')).trim() +
        (bData[i][4] ? ' (' + bData[i][4] + ')' : '') + ' → ' + (bData[i][7] || '-')
    });
  }

  if (!items.length) return;
  items.sort(function (a, b) { return a.startMs - b.startMs; });
  const body = ['📋 สรุปรายการส่งรถพรุ่งนี้ (' + items.length + ' คัน)']
    .concat(items.map(function (item, idx) { return (idx + 1) + '. ' + item.line; }))
    .join('\n');
  sendLineMessage_(body);
}

function collectUpcomingCompanyBookingItems_(ss, horizonMs) {
  const companyPlates = getCompanyManagedPlates_(ss);
  const bData = getSheetOrThrow_(ss, 'Bookings').getDataRange().getValues();
  const now = Date.now();
  const cutoff = now + (horizonMs || 7 * 24 * 60 * 60 * 1000);
  const items = [];
  for (let i = 1; i < bData.length; i++) {
    const plateKey = normalizePlateKey_(bData[i][1]);
    if (!companyPlates[plateKey] || isDemoCarBooking_(bData[i])) continue;
    const startMs = parseTimeSafe_(bData[i][5]);
    if (!startMs || startMs <= now || startMs > cutoff) continue;
    items.push({
      startMs: startMs,
      booking: {
        id: String(bData[i][0] || ''),
        plate: bData[i][1],
        name: bData[i][2],
        surname: bData[i][3],
        dept: bData[i][4],
        start: bData[i][5],
        end: bData[i][6],
        dest: bData[i][7],
        driver: bData[i][8],
        contactPhone: bData[i][13] || ''
      }
    });
  }
  items.sort(function (a, b) { return a.startMs - b.startMs; });
  return items;
}

function buildUpcomingCompanyBookingsSummaryText_(items, cfg, options) {
  options = options || {};
  const prefix = options.testPrefix ? '🧪 ทดสอบ LINE\n' : '';
  const title = prefix + '📋 สรุปการจองที่กำลังมาถึง (บริษัท)';
  if (!items.length) return title + '\nไม่มีรายการใน 7 วันข้างหน้า';
  const now = Date.now();
  const reminderMs = (cfg.reminderMin || 180) * 60 * 1000;
  const lines = [title + ' (' + items.length + ' รายการ)'];
  items.forEach(function (item, idx) {
    const b = item.booking;
    const userName = String((b.name || '') + ' ' + (b.surname || '')).trim() || '-';
    let line = (idx + 1) + '. ' + formatLineDateTime_(b.start) + ' ' + (b.plate || '-') + ' — ' + userName;
    if (b.dept) line += ' (' + b.dept + ')';
    line += ' → ' + (b.dest || '-');
    if (b.contactPhone) line += ' | 📞 ' + b.contactPhone;
    if (item.startMs - now <= reminderMs) line += ' ⏰';
    lines.push(line);
  });
  return lines.join('\n');
}

function testLineUpcomingSummary(token, form) {
  try {
    requireAdminSession_(token);
    const ss = setupDatabase();
    const cfg = getLineConfig_();
    const cfgOverride = {};
    if (form && form.lineChannelAccessToken) cfgOverride.token = String(form.lineChannelAccessToken || '').trim();
    if (form && form.lineGroupId) cfgOverride.groupId = String(form.lineGroupId || '').trim();
    const effectiveCfg = Object.assign({}, cfg, cfgOverride);
    if (!effectiveCfg.token || !effectiveCfg.groupId) {
      return { success: false, msg: 'กรุณาใส่ Channel Access Token และ Group ID ก่อนทดสอบ' };
    }
    const items = collectUpcomingCompanyBookingItems_(ss);
    const text = buildUpcomingCompanyBookingsSummaryText_(items, effectiveCfg, { testPrefix: true });
    return sendLineMessageDetailed_(text, cfgOverride);
  } catch (err) {
    return { success: false, msg: String(err.message || err) };
  }
}

function dailyExpiryCheck() {
  const ss = getSpreadsheet_();
  const data = getSheetOrThrow_(ss, 'Vehicles').getDataRange().getValues();
  const now = new Date();
  
  let actAlerts = [];
  let leaseAlerts = [];

  for (let i = 1; i < data.length; i++) {
    let plate = data[i][1];
    let actExpiry = new Date(data[i][9]); // คอลัมน์ J (พ.ร.บ.)
    let leaseExpiry = new Date(data[i][12]); // คอลัมน์ M (หมดสัญญาเช่า)

    // เช็ค พ.ร.บ.
    if (actExpiry && !isNaN(actExpiry.getTime())) {
      let diffDays = (actExpiry - now) / (1000 * 60 * 60 * 24);
      if (diffDays >= 0 && diffDays <= 30) actAlerts.push(`- ทะเบียน ${plate} พ.ร.บ. จะหมดใน ${Math.ceil(diffDays)} วัน (${actExpiry.toLocaleDateString('th-TH')})`);
      else if (diffDays < 0) actAlerts.push(`- ทะเบียน ${plate} พ.ร.บ. หมดอายุแล้ว!`);
    }

    // เช็ค วันหมดสัญญาเช่า (วันคืนรถ)
    if (leaseExpiry && !isNaN(leaseExpiry.getTime())) {
      let diffDaysLease = (leaseExpiry - now) / (1000 * 60 * 60 * 24);
      if (diffDaysLease >= 0 && diffDaysLease <= 30) leaseAlerts.push(`- ทะเบียน ${plate} จะหมดสัญญาใน ${Math.ceil(diffDaysLease)} วัน (${leaseExpiry.toLocaleDateString('th-TH')})`);
      else if (diffDaysLease < 0) leaseAlerts.push(`- ทะเบียน ${plate} หมดสัญญาเช่าแล้ว!`);
    }
  }

  let emailBody = "";
  if (actAlerts.length > 0) emailBody += "⚠️ รายการ พ.ร.บ. ใกล้หมดอายุ / หมดอายุ:\n" + actAlerts.join("\n") + "\n\n";
  if (leaseAlerts.length > 0) emailBody += "⚠️ รายการ สัญญาเช่ารถใกล้หมด / ต้องคืนรถ:\n" + leaseAlerts.join("\n") + "\n\n";

  if (emailBody !== "") {
    MailApp.sendEmail({ 
      to: ADMIN_EMAIL, 
      subject: "⚠️ แจ้งเตือน พ.ร.บ. / สัญญาเช่ารถ (EMD CAR)", 
      body: "ระบบตรวจสอบพบรายการที่ต้องดำเนินการ ดังนี้:\n\n" + emailBody + "\nกรุณาดำเนินการเพื่อหลีกเลี่ยงปัญหาการใช้งานครับ" 
    });
  }
}
function quickUpdateMileage(id, plate, newMile, clientIp, token) {
  try {
    const role = requireMutationAccess_(token);
    const mile = parseFloat(newMile);
    if (!isFinite(mile) || mile < 0) {
      return { success: false, msg: 'กรุณาระบุเลขไมล์ให้ถูกต้อง' };
    }
    const ss = getSpreadsheet_();
    const sheet = getSheetOrThrow_(ss, 'Vehicles');
    const data = sheet.getDataRange().getValues();
    const actionEmail = getActionEmail_(role);
    const ip = sanitizeClientIp_(clientIp);
    const wantId = String(id || '').trim();
    const wantPlate = normalizePlateKey_(plate);

    for (let i = 1; i < data.length; i++) {
      const rowId = String(data[i][0] || '').trim();
      const rowPlate = normalizePlateKey_(data[i][1]);
      if ((wantId && rowId === wantId) || (!wantId && wantPlate && rowPlate === wantPlate)) {
        sheet.getRange(i + 1, 8).setValue(mile);
        clearAppCache_();
        appendLogRow_(getSheetOrThrow_(ss, 'Logs'), actionEmail, 'UPDATE_MILEAGE', data[i][1] || plate, 'แก้ไขไมล์ด่วน: ' + mile + ' km', 'แก้เลขไมล์ที่กรอกผิด', ip);
        return { success: true, msg: 'อัปเดตเลขไมล์เรียบร้อยครับ', currentMile: mile };
      }
    }
    return { success: false, msg: 'ไม่พบรถในระบบ' };
  } catch(e) { return { success: false, msg: e.message }; }
}