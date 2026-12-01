// Confirmed public studio details; environment values can override them at build time.
const address = (import.meta.env.VITE_STUDIO_ADDRESS ?? 'R. Pelegrino Bernardo, 958 - Sl 2 - Olímpico, São Caetano do Sul - SP, 09560-000').trim()
const phone = (import.meta.env.VITE_STUDIO_WHATSAPP ?? '+55 11 94757-7698').trim()
const phoneDigits = phone.replace(/\D/g, '')
const email = (import.meta.env.VITE_STUDIO_EMAIL ?? '').trim()
const instagram = (import.meta.env.VITE_STUDIO_INSTAGRAM ?? 'vickfloreznails').trim().replace(/^@/, '')

export const studioContact = {
  address,
  mapsUrl: address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null,
  mapsEmbedUrl: address ? `https://www.google.com/maps?q=${encodeURIComponent(address)}&z=16&output=embed` : null,
  whatsappUrl: /^\d{10,15}$/.test(phoneDigits) ? `https://wa.me/${phoneDigits}` : null,
  phone,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
  instagram: /^[a-zA-Z0-9_.]{1,30}$/.test(instagram) ? instagram : null,
}
