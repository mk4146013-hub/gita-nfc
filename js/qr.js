// Zero-dependency pure-JS QR Code generator (Byte mode, ECC Level L, Versions 1..10)
// Used for Desktop Birthday QR Pairing (no camera or external service required on desktop).
(function (root) {
  'use strict';

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // [version, totalCodewords, ecPerBlock, [[numBlocks, dataCodewordsPerBlock], ...], alignmentPositions]
  const VERSION_SPECS = [
    null,
    [1,  26,   7,  [[1, 19]], []],
    [2,  44,  10,  [[1, 34]], [6, 18]],
    [3,  70,  15,  [[1, 55]], [6, 22]],
    [4,  100, 20,  [[1, 80]], [6, 26]],
    [5,  134, 26,  [[1, 108]], [6, 30]],
    [6,  172, 18,  [[2, 68]], [6, 34]],
    [7,  196, 20,  [[2, 78]], [6, 22, 38]],
    [8,  242, 24,  [[2, 97]], [6, 24, 42]],
    [9,  292, 30,  [[2, 116]], [6, 26, 46]],
    [10, 346, 18,  [[2, 68], [2, 69]], [6, 28, 50]]
  ];

  function encodeBytes(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
    const arr = [];
    for (let i = 0; i < text.length; i++) arr.push(text.charCodeAt(i) & 0xff);
    return new Uint8Array(arr);
  }

  function selectVersion(byteLen) {
    for (let v = 1; v < VERSION_SPECS.length; v++) {
      const spec = VERSION_SPECS[v];
      const dataCap = spec[3].reduce((acc, [n, d]) => acc + n * d, 0);
      const countBits = v < 10 ? 8 : 16;
      const overheadBits = 4 + countBits;
      if (Math.ceil((overheadBits + byteLen * 8) / 8) <= dataCap) return v;
    }
    throw new Error('QR payload exceeds supported length');
  }

  function buildCodewords(bytes, version) {
    const spec = VERSION_SPECS[version];
    const ecPerBlock = spec[2];
    const groups = spec[3];
    const totalData = groups.reduce((acc, [n, d]) => acc + n * d, 0);
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, version < 10 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    const maxBits = totalData * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const data = new Uint8Array(totalData);
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data[i >> 3] = b;
    }
    const padBytes = [0xec, 0x11];
    for (let p = bits.length >> 3, idx = 0; p < totalData; p++, idx++) {
      data[p] = padBytes[idx & 1];
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, dc] of groups) {
      for (let i = 0; i < count; i++) {
        const blk = data.slice(offset, offset + dc);
        offset += dc;
        dataBlocks.push(blk);
        ecBlocks.push(rsRemainder(blk, ecPerBlock));
      }
    }

    const out = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of ecBlocks) out.push(blk[i]);
    }
    return new Uint8Array(out);
  }

  function makeMatrix(version) {
    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const func = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, val) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mod[r][c] = val ? 1 : 0;
        func[r][c] = 1;
      }
    };

    const drawFinder = (top, left) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inSquare = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setFunc(top + r, left + c, inSquare && (border || inner));
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }
    setFunc(size - 8, 8, 1); // Dark module

    const align = VERSION_SPECS[version][4];
    for (const r of align) {
      for (const c of align) {
        if (func[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Reserve format & version info areas
    for (let i = 0; i < 9; i++) {
      if (!func[8][i]) setFunc(8, i, 0);
      if (!func[i][8]) setFunc(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, 0);
      setFunc(size - 1 - i, 8, 0);
    }
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vBits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vBits >>> i) & 1;
        const a = Math.floor(i / 3);
        const b = (i % 3) + size - 11;
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { size, mod, func };
  }

  function applyDataAndMask(size, mod, func, codewords, maskId) {
    const m = mod.map((row) => new Int8Array(row));
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    const maskFn = (r, c) => {
      switch (maskId) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      }
    };

    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? size - 1 - vert : vert;
          if (!func[r][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              bit = (codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            m[r][c] = bit ^ (maskFn(r, c) ? 1 : 0);
          }
        }
      }
    }

    // Format bits for ECC Level L (01) + maskId
    const data = (0b01 << 3) | maskId;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmt = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) m[8][i] = (fmt >>> i) & 1;
    m[8][7] = (fmt >>> 6) & 1;
    m[8][8] = (fmt >>> 7) & 1;
    m[7][8] = (fmt >>> 8) & 1;
    for (let i = 9; i < 15; i++) m[14 - i][8] = (fmt >>> i) & 1;
    for (let i = 0; i < 8; i++) m[size - 1 - i][8] = (fmt >>> i) & 1;
    for (let i = 8; i < 15; i++) m[8][size - 15 + i] = (fmt >>> i) & 1;
    return m;
  }

  function generateQrMatrix(text) {
    const bytes = encodeBytes(String(text || ''));
    const version = selectVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);
    const { size, mod, func } = makeMatrix(version);
    const matrix = applyDataAndMask(size, mod, func, codewords, 2);
    return { version, size, matrix };
  }

  function renderQrSvgString(text, pixelSize = 220) {
    const { size, matrix } = generateQrMatrix(text);
    const quiet = 4;
    const total = size + quiet * 2;
    let paths = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c] === 1) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" role="img" aria-label="Birthday pairing QR code"><rect width="${total}" height="${total}" fill="#fbf4e3" rx="2"/><path d="${paths}" fill="#091124"/></svg>`;
  }

  root.__gitaQr = { generateQrMatrix, renderQrSvgString };
})(typeof window !== 'undefined' ? window : globalThis);
