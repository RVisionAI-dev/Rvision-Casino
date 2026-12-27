/**
 * SHA-256 seeded cryptographic helpers using native Web Crypto API (SHA-256).
 * Every round commits a serverSeedHash before play and reveals serverSeed after.
 */

export async function sha256Hex(message: string): Promise<string> {
  const encoded = new TextEncoder().encode(message);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function generateRandomSeed(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export interface FairRoundSeed {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

export async function createFairRoundSeed(
  clientSeed: string,
  nonce: number
): Promise<FairRoundSeed> {
  const serverSeed = generateRandomSeed(16);
  const serverSeedHash = await sha256Hex(serverSeed);
  return { serverSeed, serverSeedHash, clientSeed, nonce };
}

/**
 * Deterministic PRNG stream derived from SHA-256(serverSeed:clientSeed:nonce:cursor).
 * Returns uniform floats in [0, 1).
 */
export class FairRng {
  private serverSeed: string;
  private clientSeed: string;
  private nonce: number;
  private cursor = 0;
  private pool: number[] = [];

  constructor(serverSeed: string, clientSeed: string, nonce: number) {
    this.serverSeed = serverSeed;
    this.clientSeed = clientSeed;
    this.nonce = nonce;
  }

  private async refill(): Promise<void> {
    const hash = await sha256Hex(
      `${this.serverSeed}:${this.clientSeed}:${this.nonce}:${this.cursor}`
    );
    this.cursor += 1;
    // Split 64-hex hash into 8 independent 32-bit unsigned ints
    for (let i = 0; i < 64; i += 8) {
      const slice = hash.slice(i, i + 8);
      const val = parseInt(slice, 16) / 0x100000000;
      this.pool.push(val);
    }
  }

  async nextFloat(): Promise<number> {
    if (this.pool.length === 0) {
      await this.refill();
    }
    return this.pool.shift()!;
  }

  async nextInt(maxExclusive: number): Promise<number> {
    const f = await this.nextFloat();
    return Math.floor(f * maxExclusive);
  }

  async shuffle<T>(items: T[]): Promise<T[]> {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = await this.nextInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export async function verifyFairCommitment(
  serverSeed: string,
  expectedHash: string
): Promise<boolean> {
  const actual = await sha256Hex(serverSeed.trim());
  return actual === expectedHash.trim().toLowerCase();
}
