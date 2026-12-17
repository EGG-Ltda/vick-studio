import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { SalonModal } from '../../components/SalonModal'
import { SalonInput } from '../../components/selection/SalonInput'
import { SalonSelect } from '../../components/selection/SalonSelect'
import { money } from '../booking/bookingApi'
import { inventoryRequest } from './inventoryApi'
import type { Product } from './inventoryApi'

export function WalkInSaleModal({ product, onClose, onSaved }: {
  product: Product
  onClose: () => void
  onSaved: () => void
}) {
  const [quantity, setQuantity] = useState('1')
  const [method, setMethod] = useState('')
  const [methods, setMethods] = useState<{ id: number; name: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{ body: string; key: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    inventoryRequest<typeof methods>('/inventory/sales/payment-methods', { signal: controller.signal })
      .then(setMethods)
      .catch(() => {
        if (!controller.signal.aborted) setError('Não foi possível carregar as formas de pagamento.')
      })
    return () => controller.abort()
  }, [])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const payload = { quantity: Number(quantity), methodId: Number(method) }
    const body = JSON.stringify(payload)
    if (request.current?.body !== body) request.current = { body, key: crypto.randomUUID() }
    setBusy(true)
    setError('')
    try {
      await inventoryRequest(`/inventory/products/${product.id}/sales`, {
        method: 'POST',
        body: JSON.stringify({ ...payload, requestKey: request.current.key }),
      })
      onSaved()
    } catch {
      setError('Não foi possível registrar a venda. Atualize o estoque e confira a quantidade e a forma de pagamento.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SalonModal title="Registrar venda avulsa" description={product.name} busy={busy} onClose={onClose}>
      {error && <p role="alert" className="booking-error">{error}</p>}
      <form className="booking-form" onSubmit={save}>
        <fieldset disabled={busy}>
          <label>
            Quantidade
            <SalonInput type="number" min="1" max={Math.min(product.stock, 10000)} required
              value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </label>
          <label>
            Forma de pagamento
            <SalonSelect required value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="">Selecione</option>
              {methods.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </SalonSelect>
          </label>
          <p>Total recebido: {money(Number(quantity) * (product.salePrice ?? 0))}</p>
          <button type="submit" className="primary-button" disabled={!method}>
            {busy ? 'Registrando…' : 'Confirmar venda e recebimento'}
          </button>
        </fieldset>
      </form>
    </SalonModal>
  )
}
