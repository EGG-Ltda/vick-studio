import { useEffect, useRef } from 'react'
import type { ComponentPropsWithoutRef } from 'react'

type FormDialogProps = Pick<
  ComponentPropsWithoutRef<'dialog'>,
  'children' | 'className' | 'aria-labelledby' | 'aria-describedby'
>

/** Form dialogs stay open until their owner explicitly closes or unmounts them. */
export function FormDialog(props: FormDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus = document.activeElement
    dialog?.showModal()
    const initialFocus = dialog?.querySelector<HTMLElement>(
      'input:not(:disabled):not(.salon-selection-native), button.salon-selection-trigger:not(:disabled), select:not(:disabled):not(.salon-selection-native), textarea:not(:disabled)',
    ) ?? dialog?.querySelector<HTMLElement>('button:not(:disabled)')
    initialFocus?.focus()
    return () => {
      dialog?.close()
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])

  return (
    <dialog
      {...props}
      ref={dialogRef}
      onCancel={(event) => event.preventDefault()}
    />
  )
}
