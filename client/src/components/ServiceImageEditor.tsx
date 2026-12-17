import { useId, useState } from 'react'
import { apiRequest } from '../core/api/http'
import './serviceImage.css'

export function ServiceImageEditor({
  imageId,
  imageAlt,
  disabled,
  onChange,
  onBusyChange,
}: {
  imageId: number | null
  imageAlt: string
  disabled: boolean
  onChange: (imageId: number | null, imageAlt: string) => void
  onBusyChange: (busy: boolean) => void
}) {
  const hint = useId()
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  async function upload(file?: File) {
    if (!file) return
    setError('')
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 3 * 1024 * 1024 ||
      !file.size
    ) {
      setError('Selecione uma imagem JPEG, PNG ou WebP de até 3 MB.')
      return
    }
    setUploading(true)
    onBusyChange(true)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () =>
          reject(new Error('Não foi possível ler a imagem.'))
        reader.readAsDataURL(file)
      })
      setPreview(dataUrl)
      const result = await apiRequest<{ id: number }>('/treatment-images', {
        method: 'POST',
        body: JSON.stringify({
          mime: file.type,
          base64: dataUrl.split(',')[1],
        }),
      })
      onChange(result.id, imageAlt)
    } catch (cause) {
      setPreview('')
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível enviar a imagem.',
      )
    } finally {
      setUploading(false)
      onBusyChange(false)
    }
  }
  const source =
    preview || (imageId ? `/api/public/treatment-images/${imageId}` : '')
  return (
    <fieldset className="service-image-editor" disabled={disabled || uploading}>
      <legend>Imagem do serviço (opcional)</legend>
      <label>
        Foto ou banner
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-describedby={hint}
          onChange={(event) => {
            void upload(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </label>
      <small id={hint}>
        Uma imagem JPEG, PNG ou WebP de até 3 MB. Prefira uma foto horizontal; a
        prévia mostra o enquadramento.
      </small>
      {source && (
        <img
          className="service-image-preview"
          src={source}
          alt={imageAlt || 'Prévia da imagem do serviço'}
        />
      )}
      <label>
        Descrição da imagem para acessibilidade
        <input
          type="text"
          maxLength={255}
          value={imageAlt}
          onChange={(event) => onChange(imageId, event.target.value)}
          placeholder="Ex.: unhas em gel com acabamento francês"
        />
      </label>
      {imageId && (
        <button
          type="button"
          onClick={() => {
            setPreview('')
            setError('')
            onChange(null, '')
          }}
        >
          Remover imagem
        </button>
      )}
      {uploading && <p role="status">Enviando imagem…</p>}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  )
}
