/**
 * Zero-dependency Reed-Solomon QR matrix generator & rounded vector SVG builder.
 * Ported directly from the Daam reference prototype for pixel-identical Daam Pass QR cards.
 */

const QRMode = {
  MODE_NUMBER: 1 << 0,
  MODE_ALPHA_NUM: 1 << 1,
  MODE_8BIT_BYTE: 1 << 2,
  MODE_KANJI: 1 << 3,
} as const;

const QRErrorCorrectLevel = {
  L: 1,
  M: 0,
  Q: 3,
  H: 2,
} as const;

const QRMaskPattern = {
  PATTERN000: 0,
  PATTERN001: 1,
  PATTERN010: 2,
  PATTERN011: 3,
  PATTERN100: 4,
  PATTERN101: 5,
  PATTERN110: 6,
  PATTERN111: 7,
} as const;

const EXP_TABLE = new Array<number>(256);
const LOG_TABLE = new Array<number>(256);
for (let i = 0; i < 8; i++) EXP_TABLE[i] = 1 << i;
for (let i = 8; i < 256; i++) {
  EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
}
for (let i = 0; i < 255; i++) LOG_TABLE[EXP_TABLE[i]] = i;

const QRMath = {
  glog(n: number): number {
    if (n < 1) throw new Error(`glog(${n})`);
    return LOG_TABLE[n];
  },
  gexp(n: number): number {
    let val = n;
    while (val < 0) val += 255;
    while (val >= 256) val -= 255;
    return EXP_TABLE[val];
  },
};

class QRBitBuffer {
  buffer: number[] = [];
  length = 0;

  get(index: number): boolean {
    const bufIndex = Math.floor(index / 8);
    return ((this.buffer[bufIndex] >>> (7 - (index % 8))) & 1) === 1;
  }

  put(num: number, length: number): void {
    for (let i = 0; i < length; i++) {
      this.putBit(((num >>> (length - i - 1)) & 1) === 1);
    }
  }

  getLengthInBits(): number {
    return this.length;
  }

  putBit(bit: boolean): void {
    const bufIndex = Math.floor(this.length / 8);
    if (this.buffer.length <= bufIndex) this.buffer.push(0);
    if (bit) this.buffer[bufIndex] |= 0x80 >>> (this.length % 8);
    this.length++;
  }
}

class QR8bitByte {
  mode = QRMode.MODE_8BIT_BYTE;
  data: Uint8Array;

  constructor(text: string) {
    this.data = new TextEncoder().encode(text);
  }

  getLength(): number {
    return this.data.length;
  }

  write(buffer: QRBitBuffer): void {
    for (let i = 0; i < this.data.length; i++) {
      buffer.put(this.data[i], 8);
    }
  }
}

class QRPolynomial {
  num: number[];

  constructor(num: number[], shift: number) {
    let offset = 0;
    while (offset < num.length && num[offset] === 0) offset++;
    this.num = new Array<number>(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i++) this.num[i] = num[i + offset];
  }

  get(index: number): number {
    return this.num[index];
  }

  getLength(): number {
    return this.num.length;
  }

  multiply(e: QRPolynomial): QRPolynomial {
    const num = new Array<number>(this.getLength() + e.getLength() - 1).fill(0);
    for (let i = 0; i < this.getLength(); i++) {
      for (let j = 0; j < e.getLength(); j++) {
        num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i)) + QRMath.glog(e.get(j)));
      }
    }
    return new QRPolynomial(num, 0);
  }

  mod(e: QRPolynomial): QRPolynomial {
    if (this.getLength() - e.getLength() < 0) return this;
    const ratio = QRMath.glog(this.get(0)) - QRMath.glog(e.get(0));
    const num = this.num.slice();
    for (let x = 0; x < e.getLength(); x++) {
      num[x] ^= QRMath.gexp(QRMath.glog(e.get(x)) + ratio);
    }
    return new QRPolynomial(num, 0).mod(e);
  }
}

interface RSBlock {
  totalCount: number;
  dataCount: number;
}

const RS_BLOCK_TABLE: readonly number[][] = [
  [1, 26, 19], [1, 26, 16], [1, 26, 13], [1, 26, 9],
  [1, 44, 34], [1, 44, 28], [1, 44, 22], [1, 44, 16],
  [1, 70, 55], [1, 70, 44], [2, 35, 17], [2, 35, 13],
  [1, 100, 80], [2, 50, 32], [2, 50, 24], [4, 25, 9],
  [1, 134, 108], [2, 67, 43], [2, 33, 15, 2, 34, 16], [2, 33, 11, 2, 34, 12],
  [2, 86, 68], [4, 43, 27], [4, 43, 19], [4, 43, 15],
  [2, 98, 78], [4, 49, 31], [2, 32, 14, 4, 33, 15], [4, 39, 13, 1, 40, 14],
  [2, 121, 97], [2, 60, 38, 2, 61, 39], [4, 40, 18, 2, 41, 19], [4, 40, 14, 2, 41, 15],
  [2, 146, 116], [3, 58, 36, 2, 59, 37], [4, 36, 16, 4, 37, 17], [4, 36, 12, 4, 37, 13],
  [2, 86, 68, 2, 87, 69], [4, 69, 43, 1, 70, 44], [6, 43, 19, 2, 44, 20], [6, 43, 15, 2, 44, 16],
  [4, 101, 81], [1, 80, 50, 4, 81, 51], [4, 50, 22, 4, 51, 23], [3, 36, 12, 8, 37, 13],
  [2, 116, 92, 2, 117, 93], [6, 58, 36, 2, 59, 37], [4, 46, 20, 6, 47, 21], [7, 42, 14, 4, 43, 15],
];

function getRSBlocks(typeNumber: number, errorCorrectLevel: number): RSBlock[] {
  const offset =
    errorCorrectLevel === QRErrorCorrectLevel.L
      ? 0
      : errorCorrectLevel === QRErrorCorrectLevel.M
        ? 1
        : errorCorrectLevel === QRErrorCorrectLevel.Q
          ? 2
          : 3;
  const rsBlock = RS_BLOCK_TABLE[(typeNumber - 1) * 4 + offset];
  const list: RSBlock[] = [];
  for (let i = 0; i < rsBlock.length / 3; i++) {
    const count = rsBlock[i * 3];
    const totalCount = rsBlock[i * 3 + 1];
    const dataCount = rsBlock[i * 3 + 2];
    for (let j = 0; j < count; j++) list.push({ totalCount, dataCount });
  }
  return list;
}

const PATTERN_POSITION_TABLE: readonly number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
];

const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | 1;
const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | 1;
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

function getBCHDigit(data: number): number {
  let digit = 0;
  let val = data;
  while (val !== 0) {
    digit++;
    val >>>= 1;
  }
  return digit;
}

function getBCHTypeInfo(data: number): number {
  let d = data << 10;
  while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
    d ^= G15 << (getBCHDigit(d) - getBCHDigit(G15));
  }
  return ((data << 10) | d) ^ G15_MASK;
}

function getBCHTypeNumber(data: number): number {
  let d = data << 12;
  while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
    d ^= G18 << (getBCHDigit(d) - getBCHDigit(G18));
  }
  return (data << 12) | d;
}

function getMask(maskPattern: number, i: number, j: number): boolean {
  switch (maskPattern) {
    case QRMaskPattern.PATTERN000: return (i + j) % 2 === 0;
    case QRMaskPattern.PATTERN001: return i % 2 === 0;
    case QRMaskPattern.PATTERN010: return j % 3 === 0;
    case QRMaskPattern.PATTERN011: return (i + j) % 3 === 0;
    case QRMaskPattern.PATTERN100: return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
    case QRMaskPattern.PATTERN101: return ((i * j) % 2) + ((i * j) % 3) === 0;
    case QRMaskPattern.PATTERN110: return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
    case QRMaskPattern.PATTERN111: return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
    default: return false;
  }
}

function getErrorCorrectPolynomial(len: number): QRPolynomial {
  let a = new QRPolynomial([1], 0);
  for (let i = 0; i < len; i++) {
    a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0));
  }
  return a;
}

function getLengthInBits(mode: number, type: number): number {
  if (type < 10) {
    return mode === QRMode.MODE_NUMBER ? 10 : mode === QRMode.MODE_ALPHA_NUM ? 9 : 8;
  }
  return mode === QRMode.MODE_NUMBER ? 12 : mode === QRMode.MODE_ALPHA_NUM ? 11 : 16;
}

class QRCode {
  typeNumber: number;
  errorCorrectLevel: number;
  modules: (boolean | null)[][] = [];
  moduleCount = 0;
  dataCache: number[] | null = null;
  dataList: QR8bitByte[] = [];

  constructor(typeNumber: number, errorCorrectLevel: number) {
    this.typeNumber = typeNumber;
    this.errorCorrectLevel = errorCorrectLevel;
  }

  addData(data: string): void {
    this.dataList.push(new QR8bitByte(data));
    this.dataCache = null;
  }

  isDark(row: number, col: number): boolean {
    return Boolean(this.modules[row][col]);
  }

  getLostPoint(): number {
    const count = this.moduleCount;
    let lostPoint = 0;
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        let sameCount = 0;
        const dark = this.isDark(row, col);
        for (let r = -1; r <= 1; r++) {
          if (row + r < 0 || count <= row + r) continue;
          for (let c = -1; c <= 1; c++) {
            if (col + c < 0 || count <= col + c || (r === 0 && c === 0)) continue;
            if (dark === this.isDark(row + r, col + c)) sameCount++;
          }
        }
        if (sameCount > 5) lostPoint += 3 + sameCount - 5;
      }
    }
    return lostPoint;
  }

  make(): void {
    if (this.typeNumber < 1) {
      for (let typeNumber = 1; typeNumber <= 12; typeNumber++) {
        const rsBlocks = getRSBlocks(typeNumber, this.errorCorrectLevel);
        const buffer = new QRBitBuffer();
        let totalDataCount = 0;
        for (const block of rsBlocks) totalDataCount += block.dataCount;
        for (const data of this.dataList) {
          buffer.put(data.mode, 4);
          buffer.put(data.getLength(), getLengthInBits(data.mode, typeNumber));
          data.write(buffer);
        }
        if (buffer.getLengthInBits() <= totalDataCount * 8) {
          this.typeNumber = typeNumber;
          break;
        }
      }
    }
    this.makeImpl(false, this.getBestMaskPattern());
  }

  private makeImpl(test: boolean, maskPattern: number): void {
    this.moduleCount = this.typeNumber * 4 + 17;
    this.modules = Array.from({ length: this.moduleCount }, () =>
      new Array<boolean | null>(this.moduleCount).fill(null),
    );
    this.setupPositionProbePattern(0, 0);
    this.setupPositionProbePattern(this.moduleCount - 7, 0);
    this.setupPositionProbePattern(0, this.moduleCount - 7);
    this.setupPositionAdjustPattern();
    this.setupTimingPattern();
    this.setupTypeInfo(test, maskPattern);
    if (this.typeNumber >= 7) this.setupTypeNumber(test);
    if (this.dataCache === null) this.dataCache = this.createData();
    this.mapData(this.dataCache, maskPattern);
  }

  private setupPositionProbePattern(row: number, col: number): void {
    for (let r = -1; r <= 7; r++) {
      if (row + r <= -1 || this.moduleCount <= row + r) continue;
      for (let c = -1; c <= 7; c++) {
        if (col + c <= -1 || this.moduleCount <= col + c) continue;
        this.modules[row + r][col + c] =
          (0 <= r && r <= 6 && (c === 0 || c === 6)) ||
          (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
          (2 <= r && r <= 4 && 2 <= c && c <= 4);
      }
    }
  }

  private getBestMaskPattern(): number {
    let minLostPoint = 0;
    let pattern = 0;
    for (let i = 0; i < 8; i++) {
      this.makeImpl(true, i);
      const lostPoint = this.getLostPoint();
      if (i === 0 || minLostPoint > lostPoint) {
        minLostPoint = lostPoint;
        pattern = i;
      }
    }
    return pattern;
  }

  private setupTimingPattern(): void {
    for (let r = 8; r < this.moduleCount - 8; r++) {
      if (this.modules[r][6] === null) this.modules[r][6] = r % 2 === 0;
    }
    for (let c = 8; c < this.moduleCount - 8; c++) {
      if (this.modules[6][c] === null) this.modules[6][c] = c % 2 === 0;
    }
  }

  private setupPositionAdjustPattern(): void {
    const pos = PATTERN_POSITION_TABLE[this.typeNumber - 1] || [];
    for (const row of pos) {
      for (const col of pos) {
        if (this.modules[row][col] !== null) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            this.modules[row + r][col + c] =
              Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
          }
        }
      }
    }
  }

  private setupTypeNumber(test: boolean): void {
    const bits = getBCHTypeNumber(this.typeNumber);
    for (let i = 0; i < 18; i++) {
      const mod = !test && ((bits >> i) & 1) === 1;
      this.modules[Math.floor(i / 3)][(i % 3) + this.moduleCount - 8 - 3] = mod;
      this.modules[(i % 3) + this.moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
    }
  }

  private setupTypeInfo(test: boolean, maskPattern: number): void {
    const bits = getBCHTypeInfo((this.errorCorrectLevel << 3) | maskPattern);
    for (let v = 0; v < 15; v++) {
      const mod = !test && ((bits >> v) & 1) === 1;
      if (v < 6) this.modules[v][8] = mod;
      else if (v < 8) this.modules[v + 1][8] = mod;
      else this.modules[this.moduleCount - 15 + v][8] = mod;
    }
    for (let h = 0; h < 15; h++) {
      const mod = !test && ((bits >> h) & 1) === 1;
      if (h < 8) this.modules[8][this.moduleCount - h - 1] = mod;
      else if (h < 9) this.modules[8][15 - h] = mod;
      else this.modules[8][15 - h - 1] = mod;
    }
    this.modules[this.moduleCount - 8][8] = !test;
  }

  private mapData(data: number[], maskPattern: number): void {
    let inc = -1;
    let row = this.moduleCount - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    for (let col = this.moduleCount - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      while (true) {
        for (let c = 0; c < 2; c++) {
          if (this.modules[row][col - c] === null) {
            let dark =
              byteIndex < data.length
                ? ((data[byteIndex] >>> bitIndex) & 1) === 1
                : false;
            if (getMask(maskPattern, row, col - c)) dark = !dark;
            this.modules[row][col - c] = dark;
            bitIndex--;
            if (bitIndex === -1) {
              byteIndex++;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || this.moduleCount <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  }

  private createData(): number[] {
    const rsBlocks = getRSBlocks(this.typeNumber, this.errorCorrectLevel);
    const buffer = new QRBitBuffer();
    for (const data of this.dataList) {
      buffer.put(data.mode, 4);
      buffer.put(data.getLength(), getLengthInBits(data.mode, this.typeNumber));
      data.write(buffer);
    }
    let totalDataCount = 0;
    for (const block of rsBlocks) totalDataCount += block.dataCount;
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) buffer.put(0, 4);
    while (buffer.getLengthInBits() % 8 !== 0) buffer.putBit(false);
    while (buffer.getLengthInBits() < totalDataCount * 8) {
      buffer.put(0xec, 8);
      if (buffer.getLengthInBits() >= totalDataCount * 8) break;
      buffer.put(0x11, 8);
    }
    let offset = 0;
    let maxDcCount = 0;
    let maxEcCount = 0;
    const dcdata: number[][] = [];
    const ecdata: number[][] = [];
    for (const block of rsBlocks) {
      const dcCount = block.dataCount;
      const ecCount = block.totalCount - dcCount;
      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);
      const dc = new Array<number>(dcCount);
      for (let i = 0; i < dcCount; i++) dc[i] = 0xff & buffer.buffer[i + offset];
      dcdata.push(dc);
      offset += dcCount;
      const rsPoly = getErrorCorrectPolynomial(ecCount);
      const rawPoly = new QRPolynomial(dc, rsPoly.getLength() - 1);
      const modPoly = rawPoly.mod(rsPoly);
      const ec = new Array<number>(rsPoly.getLength() - 1);
      for (let x = 0; x < ec.length; x++) {
        const modIndex = x + modPoly.getLength() - ec.length;
        ec[x] = modIndex >= 0 ? modPoly.get(modIndex) : 0;
      }
      ecdata.push(ec);
    }
    const result: number[] = [];
    for (let z = 0; z < maxDcCount; z++) {
      for (let s = 0; s < rsBlocks.length; s++) {
        if (z < dcdata[s].length) result.push(dcdata[s][z]);
      }
    }
    for (let xx = 0; xx < maxEcCount; xx++) {
      for (let t = 0; t < rsBlocks.length; t++) {
        if (xx < ecdata[t].length) result.push(ecdata[t][xx]);
      }
    }
    return result;
  }
}

export function cleanProfileHandle(handle: string): string {
  return (
    String(handle || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '') || 'guest'
  );
}

export interface ProfilePassUrlParams {
  handle: string;
  name: string;
  bio?: string;
  joinedSince?: string;
  classification?: string;
}

/**
 * Builds a scannable cross-device `/u/[handle]` URL embedding compact profile metadata
 * so QR scans from phones display real user info before a backend DB is connected.
 */
export function buildProfilePassUrl(origin: string, params: ProfilePassUrlParams): string {
  const safeOrigin = (origin || 'https://daam.shop').replace(/\/+$/, '');
  const slug = cleanProfileHandle(params.handle);
  const query = new URLSearchParams();
  if (params.name.trim()) query.set('n', params.name.trim().slice(0, 36));
  if (params.bio?.trim()) query.set('b', params.bio.trim().slice(0, 72));
  if (params.joinedSince?.trim()) query.set('j', params.joinedSince.trim().slice(0, 24));
  if (params.classification?.trim()) query.set('t', params.classification.trim().slice(0, 28));
  const qs = query.toString();
  return `${safeOrigin}/u/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`;
}

export function getQrModules(text: string): boolean[][] {
  const qr = new QRCode(-1, QRErrorCorrectLevel.M);
  qr.addData(String(text).slice(0, 270));
  qr.make();
  return qr.modules.map((row) => row.map(Boolean));
}

export function buildRoundedQrSvg(
  payload: string,
  fg: string,
  badgeTextColor: string,
): string {
  const modules = getQrModules(payload);
  const n = modules.length;
  const quiet = 3;
  const full = n + quiet * 2;

  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  const centerStart = Math.floor(n / 2) - 2;
  const centerEnd = centerStart + 4;
  const isCenterBadge = (r: number, c: number) =>
    r >= centerStart && r <= centerEnd && c >= centerStart && c <= centerEnd;

  let dots = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (isFinder(r, c) || isCenterBadge(r, c)) continue;
      if (modules[r][c]) {
        const x = (c + quiet + 0.12).toFixed(2);
        const y = (r + quiet + 0.12).toFixed(2);
        dots += `<rect x="${x}" y="${y}" width="0.76" height="0.76" rx="0.38" fill="${fg}"/>`;
      }
    }
  }

  const drawFinder = (r0: number, c0: number) => {
    const x = c0 + quiet;
    const y = r0 + quiet;
    return `
      <rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.8" fill="none" stroke="${fg}" stroke-width="1"/>
      <rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="1" fill="${fg}"/>
    `;
  };

  const badgeX = centerStart + quiet;
  const badgeSize = 5;

  return `<svg viewBox="0 0 ${full} ${full}" class="w-full h-full" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Daam Profile Pass QR">${dots}${drawFinder(0, 0)}${drawFinder(0, n - 7)}${drawFinder(n - 7, 0)}<rect x="${badgeX + 0.25}" y="${badgeX + 0.25}" width="${badgeSize - 0.5}" height="${badgeSize - 0.5}" rx="1.4" fill="${fg}"/><text x="${full / 2}" y="${full / 2 + 1.15}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="3.2" fill="${badgeTextColor}">D</text></svg>`;
}

