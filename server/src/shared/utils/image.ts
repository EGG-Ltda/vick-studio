import z from 'zod'
import { bookingError } from '@/modules/booking/service'

export function decodeImage(body: unknown) {
  const result = z
    .object({
      mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
      base64: z
        .string()
        .max(4194304)
        .regex(/^[A-Za-z0-9+/]+={0,2}$/),
    })
    .safeParse(body)
  if (!result.success)
    bookingError('Selecione uma imagem JPEG, PNG ou WebP válida de até 3 MB.')
  const d = result.data
  const bytes = Buffer.from(d.base64, 'base64')
  if (
    bytes.length > 3145728 ||
    bytes.length < 12 ||
    bytes.toString('base64') !== d.base64
  )
    bookingError('Selecione uma imagem JPEG, PNG ou WebP de até 3 MB.')
  const png =
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.subarray(12, 16).toString() === 'IHDR'
  const jpeg =
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255 &&
    bytes[bytes.length - 2] === 255 &&
    bytes[bytes.length - 1] === 217
  const webp =
    bytes.subarray(0, 4).toString() === 'RIFF' &&
    bytes.subarray(8, 12).toString() === 'WEBP' &&
    bytes.readUInt32LE(4) + 8 === bytes.length
  if (!(d.mime === 'image/png' ? png : d.mime === 'image/jpeg' ? jpeg : webp))
    bookingError('O conteúdo do arquivo não corresponde ao formato da imagem.')
  return { mime: d.mime, bytes }
}
