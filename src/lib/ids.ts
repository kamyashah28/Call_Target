export function randomId(): string {
  const anyCrypto = globalThis.crypto as Crypto | undefined;
  const uuidFn = (anyCrypto as any)?.randomUUID as undefined | (() => string);
  if (typeof uuidFn === 'function') return uuidFn.call(anyCrypto);

  const getRandomValues = anyCrypto?.getRandomValues?.bind(anyCrypto);
  if (typeof getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex
      .slice(8, 10)
      .join('')}-${hex.slice(10, 16).join('')}`;
  }

  // Last resort: non-crypto unique-ish id (still stable enough for local UI keys).
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
