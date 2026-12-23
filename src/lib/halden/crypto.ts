import { kvDelete, kvGet, kvSet, mediaDelete, mediaGet, mediaSet } from "@/lib/halden/idb";
import type { VaultData } from "@/lib/halden/types";

interface Sealed {
  iv: ArrayBuffer;
  cipher: ArrayBuffer;
}

function asBuffer(value: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (value instanceof Uint8Array) {
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer;
  }
  return value;
}

async function getKey(): Promise<CryptoKey> {
  const existing = await kvGet<CryptoKey>("device-key");
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await kvSet("device-key", key);
  return key;
}

async function seal(key: CryptoKey, bytes: BufferSource): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
  return { iv: iv.buffer.slice(0), cipher };
}

async function open(key: CryptoKey, sealed: Sealed): Promise<ArrayBuffer> {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(asBuffer(sealed.iv)) }, key, asBuffer(sealed.cipher));
  return plain;
}

export async function probeArchiveWrite(): Promise<void> {
  const token = crypto.getRandomValues(new Uint8Array(16));
  await kvSet("write-probe", token);
  const back = await kvGet<Uint8Array>("write-probe");
  await kvDelete("write-probe");
  if (!back || back.byteLength !== token.byteLength) {
    throw new Error("ARCHIVE_WRITE_FAILED");
  }
}

export async function loadKey(): Promise<CryptoKey> {
  return getKey();
}

export async function readVault(key: CryptoKey): Promise<VaultData | null> {
  const sealed = await kvGet<Sealed>("vault");
  if (!sealed) return null;
  const plain = await open(key, sealed);
  return JSON.parse(new TextDecoder().decode(plain)) as VaultData;
}

export async function writeVault(key: CryptoKey, data: VaultData): Promise<void> {
  const sealed = await seal(key, new TextEncoder().encode(JSON.stringify(data)));
  await kvSet("vault", sealed);
  const check = await readVault(key);
  if (!check || check.messages.length !== data.messages.length) {
    throw new Error("ARCHIVE_WRITE_FAILED");
  }
}

export async function writeMedia(key: CryptoKey, id: string, bytes: ArrayBuffer): Promise<void> {
  const sealed = await seal(key, bytes);
  await mediaSet(id, sealed);
}

export async function readMedia(key: CryptoKey, id: string): Promise<ArrayBuffer | null> {
  const sealed = await mediaGet<Sealed>(id);
  if (!sealed) return null;
  return open(key, sealed);
}

export async function removeMedia(id: string): Promise<void> {
  await mediaDelete(id);
}
