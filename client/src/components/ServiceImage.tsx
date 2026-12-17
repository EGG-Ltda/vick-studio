import { useState } from 'react'

export function ServiceImage({
  imageId,
  alt,
  className,
}: {
  imageId?: number | null
  alt: string
  className?: string
}) {
  const [failedSource, setFailedSource] = useState('')
  if (!imageId) return null
  const src = `/api/public/treatment-images/${imageId}`
  if (failedSource === src) return null
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSource(src)}
    />
  )
}
