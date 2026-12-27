import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGas, vehicleRow } from './lib/gas-sandbox.mjs';

const TC = { 20: 'COMPANY', 21: 'pwa', 22: 'YES' };
const booking = (id, plate, start, end, demo = 'NO') =>
  [id, plate, 'A', 'B', 'D', start, end, 'X', 'A B', '', '', '', '', '0812345678', '', '', '', '', demo];
function setup(extra = {}) {
  const g = createGas({
    vehicles: [vehicleRow('V1', '1กก1111'), vehicleRow('V2', '2ขข2222', TC), vehicleRow('V3', '3คค3333', { 11: 'HIDDEN' })],
    ...extra
  });
  const admin = g.call('verifyAdminLogin', ['admin', '1234', true]);
  const emd = g.call('verifyEmdLogin', ['emd2', true]);
  const tc = g.call('verifyCompanyLogin', ['tc', '', true]);
  return { ...g, admin, emd, tc };
}
const form = (o) => ({ plate: '1กก1111', user: 'A B', dept: 'D', dest: 'X', driver: 'A B', start: '2027-03-01T08:00', end: '2027-03-01T10:00', ...o });

describe('login with data', () => {
  it('returns the same payload as getAppData, filtered by role', () => {
    const s = setup();
    assert.deepEqual(s.emd.data, s.call('getAppData', [false], s.emd.token));
    assert.deepEqual(s.emd.data.vehicles.map((v) => v.id), ['V1', 'V2']);
    assert.ok(s.emd.data.vehicles.every((v) => v.pass === '' && v.email === ''));
    assert.deepEqual(s.tc.data.vehicles.map((v) => v.id), ['V2']);
    assert.equal(s.tc.data.vehicles[0].pass, undefined);
    assert.equal(s.admin.data.vehicles.length, 3);
  });
  it('omits data for clients that do not ask, and on a wrong code', () => {
    const s = setup();
    assert.equal(s.call('verifyEmdLogin', ['emd2']).data, undefined);
    assert.equal(s.call('verifyEmdLogin', ['nope', true]).success, false);
    assert.equal(s.call('verifyAdminLogin', ['admin', 'bad', true]).data, undefined);
  });
});

describe('payload cache', () => {
  it('is not refilled by a sheet read that overlapped a write', () => {
    const s = setup();
    s.gas.clearAppCache_();
    const build = s.gas.buildAppPayload_;
    s.gas.buildAppPayload_ = (...a) => { const p = build(...a); s.gas.clearAppCache_(); return p; };
    s.gas.loadAppPayload_(false);
    assert.equal(s.store.has('APP_DATA_CORE_V5'), false);
  });
  it('serves a warmed cache without reading the sheet', () => {
    const s = setup();
    s.gas.clearAppCache_();
    s.gas.warmAppCache_();
    const before = s.sheets.Vehicles.reads;
    s.call('getAppData', [false], s.emd.token);
    assert.equal(s.sheets.Vehicles.reads, before);
  });
});

describe('updateVehicleInfo', () => {
  it('lets every role edit remarks and act expiry, and nothing else', () => {
    const s = setup();
    for (const token of [s.admin.token, s.emd.token, s.tc.token]) {
      const before = s.sheets.Vehicles.rows[2].slice();
      const res = s.call('updateVehicleInfo', [{ id: 'V2', remarks: 'แอร์เสีย', actExpiry: '2028-02-29', plate: 'HACK', status: 'HIDDEN' }], token);
      assert.equal(res.success, true, res.msg);
      const after = s.sheets.Vehicles.rows[2];
      assert.equal(after[10], 'แอร์เสีย');
      assert.equal(new Date(after[9]).getDate(), 29);
      before.forEach((v, i) => { if (i !== 9 && i !== 10) assert.deepEqual(after[i], v, 'column ' + i); });
      assert.equal(s.call('getAppData', [false], token).vehicles.find((v) => v.id === 'V2').remarks, 'แอร์เสีย');
    }
    assert.equal(s.sheets.Logs.rows.at(-1)[2], 'UPDATE_VEHICLE_INFO');
  });
  it('changes only the submitted field and can clear remarks', () => {
    const s = setup();
    s.call('updateVehicleInfo', [{ id: 'V1', remarks: 'x' }], s.emd.token);
    assert.equal(s.sheets.Vehicles.rows[1][9], '2027-01-05');
    s.call('updateVehicleInfo', [{ id: 'V1', remarks: '' }], s.emd.token);
    assert.equal(s.sheets.Vehicles.rows[1][10], '');
  });
  it('rejects no session, unseen cars and bad dates; neutralises formulas', () => {
    const s = setup();
    const call = (f, t) => s.call('updateVehicleInfo', [f], t).success;
    assert.equal(call({ id: 'V1', remarks: 'x' }, ''), false);
    assert.equal(call({ id: 'V1', remarks: 'x' }, s.tc.token), false);
    assert.equal(call({ id: 'V3', remarks: 'x' }, s.emd.token), false);
    assert.equal(call({ id: 'V1', actExpiry: '2027-02-30' }, s.emd.token), false);
    assert.equal(s.gas.sheetSafeText_('=IMPORTXML(1)'), "'=IMPORTXML(1)");
  });
});

describe('permissions', () => {
  it('only Admin can delete a vehicle', () => {
    const s = setup();
    assert.equal(s.call('deleteVehicle', ['V1', 'HARD'], s.emd.token).success, false);
    assert.equal(s.call('deleteVehicle', ['V1', 'SOFT'], s.admin.token).success, true);
  });
});

describe('saveBooking', () => {
  it('detects a conflict that the cache does not know about yet', () => {
    const s = setup();
    s.sheets.Bookings.appendRow(booking('B1', '1กก1111', '2027-03-01T09:00', '2027-03-01T11:00'));
    const res = s.call('saveBooking', [form()], s.emd.token);
    assert.equal(res.success, false);
    assert.match(res.msg, /ซ้ำซ้อน/);
    assert.equal(s.sheets.Bookings.rows.length, 2);
  });
  it('creates, then edits, keeping the original recorder', () => {
    const s = setup();
    const made = s.call('saveBooking', [form()], s.emd.token);
    assert.equal(made.success, true, made.msg);
    const edit = s.call('saveBooking', [form({ id: made.booking.id, dest: 'Y' })], s.emd.token);
    assert.equal(edit.success, true, edit.msg);
    assert.equal(s.sheets.Bookings.rows[1][7], 'Y');
    assert.equal(s.sheets.Bookings.rows[1][9], 'EMD');
  });
  it('Admin can turn DEMO CAR off, and a mileage edit keeps it on', () => {
    const s = setup({ bookings: [booking('B1', '2ขข2222', '2027-03-01T08:00', '2027-03-01T10:00', 'YES')] });
    const f = form({ id: 'B1', plate: '2ขข2222', contactPhone: '0812345678' });
    s.call('saveBooking', [{ ...f, skipLineNotify: true }], s.admin.token);
    assert.equal(s.sheets.Bookings.rows[1][18], 'YES');
    s.call('saveBooking', [{ ...f, demoCar: false, skipLineNotify: true }], s.admin.token);
    assert.equal(s.sheets.Bookings.rows[1][18], 'NO');
  });
});

describe('LINE reminder trigger', () => {
  it('skips DEMO CAR bookings', () => {
    const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
    const s = setup({ bookings: [booking('B1', '2ขข2222', at(1), at(2), 'YES'), booking('B2', '2ขข2222', at(2), at(3))] });
    s.props.set('LineChannelAccessToken', 't'); s.props.set('LineGroupId', 'g');
    s.gas.deliveryReminderCheck();
    assert.equal(s.lineMessages.length, 1);
    assert.ok(s.props.has('LINE_REMINDER_B2'));
  });
  it('prunes expired sessions but keeps live ones', () => {
    const s = setup();
    for (let i = 0; i < 20; i++) s.props.set('SESS_old' + i, JSON.stringify({ role: 'EMD', exp: 1 }));
    s.gas.deliveryReminderCheck();
    assert.equal([...s.props.keys()].filter((k) => k.startsWith('SESS_old')).length, 0);
    assert.equal(s.call('checkEmdSession', [s.emd.token], s.emd.token).success, true);
  });
});
