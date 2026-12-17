import { useState } from 'react'
import type { FormEvent } from 'react'
import { SalonModal } from '../../components/SalonModal'
import { customerRequest } from './customersApi'
import { CustomerAvatar } from './CustomerAvatar'

export function CustomerPhotoModal({
  id,
  name,
  photoVersion,
  onClose,
  onSaved,
}: {
  id: number
  name: string
  photoVersion?: string | null
  onClose: () => void
  onSaved: (version: string | null) => void
}) {
  const [selected, setSelected] = useState<{
    mime: string
    base64: string
    preview: string
  } | null>(null)
  const [remove, setRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  async function choose(file?: File) {
    if (!file) return
    setError('')
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      !file.size ||
      file.size > 3145728
    ) {
      setError('Selecione uma imagem JPEG, PNG ou WebP de até 3 MB.')
      return
    }
    setReading(true)
    try {
      const preview = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Não foi possível ler a foto.'))
        reader.readAsDataURL(file)
      })
      setSelected({ preview, mime: file.type, base64: preview.split(',')[1] })
      setRemove(false)
    } catch {
      setError('Não foi possível ler a foto. Tente novamente.')
    } finally {
      setReading(false)
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if ((!selected && !remove) || reading || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await customerRequest<{ photoVersion: string | null }>(
        `/customers/${id}/photo`,
        {
          method: remove ? 'DELETE' : 'PUT',
          ...(remove
            ? {}
            : {
                body: JSON.stringify({
                  mime: selected!.mime,
                  base64: selected!.base64,
                }),
              }),
        },
      )
      onSaved(result.photoVersion)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar a foto.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <SalonModal
      title="Foto da cliente"
      description={`Foto opcional para identificar ${name} durante o atendimento.`}
      onClose={onClose}
      busy={busy || reading}
      size="compact"
    >
      <form className="booking-form customer-photo-form" onSubmit={save}>
        {selected ? (
          <img
            className="customer-photo-preview"
            src={selected.preview}
            alt={`Prévia da foto de ${name}`}
          />
        ) : (
          <CustomerAvatar
            id={id}
            name={name}
            photoVersion={remove ? null : photoVersion}
          />
        )}
        <fieldset disabled={busy || reading}>
          <label>
            Selecionar foto
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-describedby="customer-photo-help"
              onChange={(event) => {
                void choose(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </label>
          <small id="customer-photo-help">
            JPEG, PNG ou WebP de até 3 MB. A foto será enquadrada como avatar.
            Confira a prévia antes de salvar.
          </small>
          {(selected || (photoVersion && !remove)) && (
            <button
              type="button"
              onClick={() => {
                setSelected(null)
                setRemove(Boolean(photoVersion))
                setError('')
              }}
            >
              Remover foto
            </button>
          )}
        </fieldset>
        {reading && <p role="status">Preparando prévia…</p>}
        {busy && <p role="status">Salvando foto…</p>}
        {remove && (
          <p>Ao salvar, a foto será removida e as iniciais serão exibidas.</p>
        )}
        {error && (
          <p role="alert" className="booking-error">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button
            className="primary-button"
            disabled={busy || reading || (!selected && !remove)}
          >
            {busy ? 'Salvando…' : 'Salvar foto'}
          </button>
        </div>
      </form>
    </SalonModal>
  )
}
