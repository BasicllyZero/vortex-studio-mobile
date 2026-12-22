// .vrtx reading and writing. Format worked out from sample files; unknown data is kept as-is.
(function (root) {
  'use strict';
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const BLOCK = 128 * 1024;

  // A part is: u64 name length, name, then 14 float32s.
  function findParts(data) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const parts = [];
    for (let i = 0; i + 8 < data.length; i++) {
      const len = view.getUint32(i, true);
      if (len < 1 || len > 200 || view.getUint32(i + 4, true) !== 0) continue;
      const start = i + 8 + len;
      if (start + 56 > data.length) continue;
      let name;
      try { name = utf8.decode(data.subarray(i + 8, i + 8 + len)); } catch (e) { continue; }
      if (/[\x00-\x1f]/.test(name)) continue;
      const v = [];
      for (let k = 0; k < 14; k++) v.push(view.getFloat32(start + k * 4, true));
      if (!v.every(Number.isFinite)) continue;
      const pos = v.slice(0, 3), quat = v.slice(3, 7), size = v.slice(7, 10), color = v.slice(10);
      if (pos.some(n => Math.abs(n) > 1e6)) continue;
      if (size.some(n => n < 1e-3 || n > 1e5)) continue;
      if (color.some(n => n < 0 || n > 1)) continue;
      const norm = Math.hypot(...quat);
      if (norm < 0.5 || norm > 1.5) continue;
      parts.push({ name, offset: start, pos, quat, size, color, badRotation: Math.abs(norm - 1) > 0.01 });
      i = start + 55;
    }
    return parts;
  }

  function parse(file, decompress) {
    if (file.length < 6 || String.fromCharCode(...file.subarray(0, 4)) !== 'VRTX') throw new Error('Not a .vrtx file');
    if (file[4] !== 5) throw new Error('Unsupported .vrtx version ' + file[4] + ' (only 5)');
    const data = new Uint8Array(decompress(file.subarray(5)));
    return { data, parts: findParts(data) };
  }

  // field: 'pos' (3), 'quat' (4), 'size' (3) or 'color' (4). Length never changes.
  function patch(data, part, field, values) {
    const first = { pos: 0, quat: 3, size: 7, color: 10 }[field];
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    values.forEach((n, k) => view.setFloat32(part.offset + (first + k) * 4, n, true));
    part[field] = values.slice();
    if (field === 'quat') part.badRotation = false;
  }

  // Writes a valid zstd frame made of raw (stored) blocks, so no compressor is needed.
  function write(data) {
    const blocks = Math.max(1, Math.ceil(data.length / BLOCK));
    const out = new Uint8Array(5 + 6 + blocks * 3 + data.length);
    out.set([0x56, 0x52, 0x54, 0x58, 5, 0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x38]);
    let o = 11;
    for (let b = 0; b < blocks; b++) {
      const chunk = data.subarray(b * BLOCK, (b + 1) * BLOCK);
      const header = (chunk.length << 3) | (b === blocks - 1 ? 1 : 0);
      out.set([header & 255, (header >> 8) & 255, (header >> 16) & 255], o);
      out.set(chunk, o + 3);
      o += 3 + chunk.length;
    }
    return out;
  }

  const api = { parse, patch, write, findParts };
  if (typeof module !== 'undefined') module.exports = api; else root.Vrtx = api;
})(this);
