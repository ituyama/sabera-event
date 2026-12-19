// SABERA 公開 Bluetooth コマンド仕様 (https://sdk.sabera.glass/bluetooth-commands.html) に基づくパケット生成・解析。
// 純粋関数のみ。実機では未検証。

export const UUID = {
  commandService: 'f48a23c0-f69a-11e8-8eb2-f2801f1b9fd1',
  commandWrite: 'f48a24c1-f69a-11e8-8eb2-f2801f1b9fd1',
  commandNotify: 'f48a25c2-f69a-11e8-8eb2-f2801f1b9fd1',
  audioService: 'e49a3001-f69a-11e8-8eb2-f2801f1b9fd1',
  audioNotify: 'e49a3003-f69a-11e8-8eb2-f2801f1b9fd1',
};

export const CANVAS = { width: 576, height: 360, maxElements: 8, maxPayload: 190 };

const le16 = (n) => [n & 0xff, (n >> 8) & 0xff];
const utf8 = (s) => Array.from(new TextEncoder().encode(s));
const tlv = (type, value) => [type, ...le16(value.length), ...value];

export function packet(commandId, innerTlvs) {
  return Uint8Array.from([0x01, commandId, 0x80, ...le16(innerTlvs.length), ...innerTlvs]);
}

export const SCREEN = { home: 0x32, text: 0x47 };
export const openScreen = (screenId) => packet(0x05, tlv(0x01, le16(screenId)));

// 汎用テキスト画面の本文。1パケット200バイトまで（分割は未対応）。
export function plainText(text) {
  const body = utf8(text);
  if (body.length > 200) throw new Error(`本文が200バイトを超えています (${body.length})`);
  return packet(0x16, tlv(0x01, [0x5a, 0x6b, ...body]));
}

// elements: [{ id, x, y, width, height, text }]。clear=true で全消去してから配置する。
export function canvasText(elements, { clear = false } = {}) {
  const inner = clear ? tlv(0x01, [0x01, 0x00]) : [];
  for (const e of elements) {
    if (e.id < 0 || e.id >= CANVAS.maxElements) throw new Error(`id は 0〜7 です (${e.id})`);
    inner.push(...tlv(0x02, [e.id, ...le16(e.x), ...le16(e.y), ...le16(e.width), ...le16(e.height), ...utf8(e.text)]));
  }
  if (inner.length > CANVAS.maxPayload) {
    throw new Error(`キャンバスのペイロードが190バイトを超えています (${inner.length})`);
  }
  return packet(0x1b, inner);
}
export const canvasClose = () => packet(0x1b, tlv(0x01, [0x00, 0x00]));

export const imuStart = () => packet(0x19, tlv(0x01, [0x01, 0x00]));
export const imuStop = () => packet(0x19, tlv(0x01, [0x00, 0x00]));
export const micOpen = (channel) => packet(0x09, tlv(0x01, [channel, 0x00]));
export const micClose = () => packet(0x09, tlv(0x02, [0x00, 0x00]));
export const requestSystemStatus = () => packet(0x0a, tlv(0x01, [0x00, 0x00]));

const KEY_NAMES = {
  0x00: 'none', 0x01: 'tap', 0x02: 'double_tap', 0x03: 'hold',
  0x09: 'down', 0x0a: 'enter', 0x0b: 'up', 0x13: 'right', 0x14: 'left', 0x1b: 'back',
};

function readTlvs(bytes, start, end) {
  const out = [];
  let i = start;
  while (i + 3 <= end) {
    const len = bytes[i + 1] | (bytes[i + 2] << 8);
    out.push({ type: bytes[i], value: bytes.subarray(i + 3, Math.min(i + 3 + len, end)) });
    i += 3 + len;
  }
  return out;
}

const uint = (v) => (v.length >= 2 ? v[0] | (v[1] << 8) : v[0]);

// 受信パケットを解析する。形式が合わなければ { kind: 'unknown' }。
export function parse(data) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength);
  if (b.length < 5 || b[0] !== 0x01 || b[2] !== 0x80) return { kind: 'unknown' };
  const id = b[1];
  const tlvs = readTlvs(b, 5, Math.min(b.length, 5 + (b[3] | (b[4] << 8))));
  const find = (t) => tlvs.find((x) => x.type === t)?.value;
  if (id === 0x82) {
    const v = find(0x01);
    if (!v?.length) return { kind: 'unknown' };
    return { kind: 'key', code: v[0], name: KEY_NAMES[v[0]] ?? `0x${v[0].toString(16)}` };
  }
  if (id === 0x89) {
    const v = find(0x01);
    if (!v || v.length < 20) return { kind: 'unknown' };
    const d = new DataView(v.buffer, v.byteOffset, v.byteLength);
    const s = (o) => d.getInt16(o, true);
    return {
      kind: 'imu',
      timestampMs: d.getUint32(0, true),
      accelMg: [s(4), s(6), s(8)],
      gyroDps: [s(10) / 10, s(12) / 10, s(14) / 10],
      pitchDeg: s(16) / 10,
      yawDeg: s(18) / 10,
    };
  }
  if (id === 0x87) {
    const [bat, worn, chg] = [find(0x01), find(0x02), find(0x03)];
    return {
      kind: 'status',
      battery: bat ? uint(bat) : null,
      worn: worn ? uint(worn) === 1 : null,
      charging: chg ? uint(chg) === 1 : null,
    };
  }
  if (id === 0x80) {
    const [cmd, res] = [find(0x01), find(0x02)];
    return { kind: 'ack', command: cmd ? cmd[0] : null, ok: res ? res[0] === 1 : null };
  }
  return { kind: 'unknown' };
}

export const hex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join(' ');
