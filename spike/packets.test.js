// node --test spike/  公式ドキュメント記載のパケット例と一致することを確認する。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from './packets.js';

const h = (s) => s.toLowerCase();

test('ドキュメントの送信例と一致', () => {
  assert.equal(p.hex(p.openScreen(p.SCREEN.home)), h('01 05 80 05 00 01 02 00 32 00'));
  assert.equal(p.hex(p.openScreen(p.SCREEN.text)), h('01 05 80 05 00 01 02 00 47 00'));
  assert.equal(p.hex(p.plainText('Hello')), h('01 16 80 0A 00 01 07 00 5A 6B 48 65 6C 6C 6F'));
  assert.equal(
    p.hex(p.canvasText([{ id: 0, x: 16, y: 8, width: 240, height: 40, text: 'Hello' }])),
    h('01 1B 80 11 00 02 0E 00 00 10 00 08 00 F0 00 28 00 48 65 6C 6C 6F'),
  );
  assert.equal(p.hex(p.imuStart()), h('01 19 80 05 00 01 02 00 01 00'));
  assert.equal(p.hex(p.micOpen(0)), h('01 09 80 05 00 01 02 00 00 00'));
  assert.equal(p.hex(p.micClose()), h('01 09 80 05 00 02 02 00 00 00'));
});

test('キャンバスの190バイト上限', () => {
  const el = (text) => [{ id: 0, x: 0, y: 0, width: 576, height: 360, text }];
  assert.doesNotThrow(() => p.canvasText(el('a'.repeat(178))));
  assert.throws(() => p.canvasText(el('a'.repeat(179))));
  assert.doesNotThrow(() => p.canvasText(el('a'.repeat(173)), { clear: true }));
  assert.throws(() => p.canvasText(el('a'.repeat(174)), { clear: true }));
});

test('受信パケットの解析', () => {
  const bytes = (s) => Uint8Array.from(s.split(' ').map((x) => parseInt(x, 16)));
  assert.deepEqual(p.parse(bytes('01 82 80 04 00 01 01 00 02')), { kind: 'key', code: 2, name: 'double_tap' });
  assert.deepEqual(p.parse(bytes('01 80 80 08 00 01 01 00 19 02 01 00 01')), { kind: 'ack', command: 0x19, ok: true });
  // ts=1000ms, accel=(0,0,1000)mg, gyro=(1.0,0,-1.0)dps, pitch=-12.5, yaw=30.0
  const imu = p.parse(bytes('01 89 80 17 00 01 14 00 e8 03 00 00 00 00 00 00 e8 03 0a 00 00 00 f6 ff 83 ff 2c 01'));
  assert.deepEqual(imu, {
    kind: 'imu', timestampMs: 1000, accelMg: [0, 0, 1000], gyroDps: [1, 0, -1], pitchDeg: -12.5, yawDeg: 30,
  });
  assert.deepEqual(p.parse(bytes('01 87 80 0c 00 01 01 00 50 02 01 00 01 03 01 00 00')), {
    kind: 'status', battery: 80, worn: true, charging: false,
  });
  assert.equal(p.parse(bytes('ff 00')).kind, 'unknown');
});
