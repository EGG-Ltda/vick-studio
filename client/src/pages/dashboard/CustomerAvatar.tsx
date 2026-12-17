import { useState } from 'react'

export function CustomerAvatar({
  id,
  name,
  photoVersion,
}: {
  id: number
  name: string
  photoVersion?: string | null
}) {
  const [failedSource, setFailedSource] = useState('')
  const [loadedSource, setLoadedSource] = useState('')
  const source = photoVersion
    ? `/api/customers/${id}/photo?v=${encodeURIComponent(photoVersion)}`
    : ''
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .filter((_, index, words) => index === 0 || index === words.length - 1)
      .map((word) => word[0])
      .join('')
      .toLocaleUpperCase('pt-BR') || '?'
  const showImage = source && failedSource !== source
  return (
    <span
      className="customer-avatar"
      role="img"
      aria-label={`Identificação de ${name}`}
      aria-busy={Boolean(showImage && loadedSource !== source)}
    >
      <span aria-hidden="true">{initials}</span>
      {showImage && (
        <img
          src={source}
          alt=""
          aria-hidden="true"
          className={loadedSource === source ? 'is-loaded' : ''}
          onLoad={() => setLoadedSource(source)}
          onError={() => setFailedSource(source)}
        />
      )}
    </span>
  )
}
