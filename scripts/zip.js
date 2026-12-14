/*
 * Minimal, dependency-free ZIP writer + reader (deflate or store, UTF-8 names).
 * Used to build the store uploads and to verify them in tests.
 * Output is reproducible: fixed timestamps, entries sorted by name.
 */
'use strict';

var zlib = require('zlib');

var CRC_TABLE = (function () {
  var t = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  var c = 0xFFFFFFFF;
  for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

var DOS_TIME = 0;                 // 00:00:00
var DOS_DATE = (0 << 9) | (1 << 5) | 1;   // 1980-01-01

// entries: [{ name: 'dir/file.txt', data: Buffer }]
function makeZip(entries) {
  var sorted = entries.slice().sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  var locals = [], centrals = [], offset = 0;

  sorted.forEach(function (e) {
    var name = Buffer.from(e.name, 'utf8');
    var raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data);
    var crc = crc32(raw);
    var deflated = zlib.deflateRawSync(raw, { level: 9 });
    var method = 8, body = deflated;
    if (deflated.length >= raw.length) { method = 0; body = raw; }

    var lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6);          // UTF-8 names
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(DOS_TIME, 10);
    lh.writeUInt16LE(DOS_DATE, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    locals.push(lh, name, body);

    var ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(DOS_TIME, 12);
    ch.writeUInt16LE(DOS_DATE, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, name);

    offset += 30 + name.length + body.length;
  });

  var cd = Buffer.concat(centrals);
  var end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(sorted.length, 8);
  end.writeUInt16LE(sorted.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat(locals.concat([cd, end]));
}

// Returns [{ name, data }] and throws if the archive is malformed or a CRC does not match.
function readZip(buf) {
  var eocd = -1;
  for (var i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('Not a zip: end of central directory not found');
  var count = buf.readUInt16LE(eocd + 10);
  var pos = buf.readUInt32LE(eocd + 16);
  var out = [];

  for (var n = 0; n < count; n++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error('Bad central directory entry ' + n);
    var method = buf.readUInt16LE(pos + 10);
    var crc = buf.readUInt32LE(pos + 16);
    var csize = buf.readUInt32LE(pos + 20);
    var usize = buf.readUInt32LE(pos + 24);
    var nlen = buf.readUInt16LE(pos + 28);
    var xlen = buf.readUInt16LE(pos + 30);
    var clen = buf.readUInt16LE(pos + 32);
    var lho = buf.readUInt32LE(pos + 42);
    var name = buf.toString('utf8', pos + 46, pos + 46 + nlen);

    if (buf.readUInt32LE(lho) !== 0x04034b50) throw new Error('Bad local header for ' + name);
    var dataStart = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    var body = buf.subarray(dataStart, dataStart + csize);
    var data = method === 0 ? Buffer.from(body) : zlib.inflateRawSync(body);
    if (data.length !== usize) throw new Error('Size mismatch for ' + name);
    if (crc32(data) !== crc) throw new Error('CRC mismatch for ' + name);
    out.push({ name: name, data: data });

    pos += 46 + nlen + xlen + clen;
  }
  return out;
}

module.exports = { makeZip: makeZip, readZip: readZip, crc32: crc32 };
