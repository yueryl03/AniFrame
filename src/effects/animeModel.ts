// Official, unmodified AnimeGANv2 Shinkai checkpoint by Xin Chen.
// The author's terms allow free non-commercial use.
const upstream = 'https://raw.githubusercontent.com/TachibanaYoshino/AnimeGANv2/724b5ce75185c2e838d30c9077dbb967ab034254/pb_and_onnx_model/Shinkai_53.onnx'
const sha256 = '4b57475c2bdc71348a52e6d495abc9e346242619fdb0e519a2957c7c7885c4bb'

async function verified(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, '0')).join('') === sha256
}

export async function loadAnimeModel(base: string) {
  const url = new URL(import.meta.env.VITE_ANIME_MODEL_URL || upstream, base).href
  const cache = await globalThis.caches?.open('aniframe-anime-v1').catch(() => undefined)
  const cached = await cache?.match(url).catch(() => undefined)
  if (cached) {
    const bytes = await cached.arrayBuffer()
    if (await verified(bytes)) return new Uint8Array(bytes)
  }
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error('Model download returned HTTP ' + response.status)
  const bytes = await response.arrayBuffer()
  if (!await verified(bytes)) throw new Error('Anime model checksum did not match')
  // The model still runs when private browsing or storage quotas prevent caching.
  await cache?.put(url, new Response(bytes)).catch(() => {})
  return new Uint8Array(bytes)
}
