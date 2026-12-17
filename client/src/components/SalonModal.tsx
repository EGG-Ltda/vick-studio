import { useId } from 'react'
import { FormDialog } from './FormDialog'
import type { ReactNode } from 'react'

type SalonModalProps = {
  title: string
  description: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
  size?: 'standard' | 'compact' | 'wide'
}

export function SalonModal({
  title,
  description,
  children,
  onClose,
  busy = false,
  size = 'standard',
}: SalonModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  return (
    <FormDialog
      className={`salon-modal salon-modal--${size}`}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <div className="salon-modal-panel">
        <header className="salon-modal-header">
          <div>
            <span className="salon-eyebrow">Área do salão</span>
            <h2 id={titleId}>{title}</h2>
            <p id={descriptionId}>{description}</p>
          </div>
          <button
            className="modal-close"
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar formulário"
          >
            ×
          </button>
        </header>
        {children}
      </div>
    </FormDialog>
  )
}
