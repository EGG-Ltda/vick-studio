import { ServiceImageEditor } from '../../components/ServiceImageEditor'
import { SalonInput } from '../../components/selection/SalonInput'
import { useAuth } from '../../core/auth/useAuth'
import { allowed } from '../../core/auth/permissions'
import { apiRequest } from '../../core/api/http'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { SalonModal } from '../../components/SalonModal'

import { listTreatments, saveTreatment } from '../../core/api/treatments'
import type { Treatment } from '../../core/api/treatments'
import type { Dependency } from '../../core/api/treatments'
import { DependencyEditor } from '../dependencies/DependencyEditor'

function TreatmentsPage() {
  const { user } = useAuth()
  const [treatments, setTreatments] = useState<Treatment[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [imageId, setImageId] = useState<number | null>(null)
  const [imageAlt, setImageAlt] = useState('')
  const [dependencies, setDependencies] = useState<Dependency[]>([])
  useEffect(() => {
    const controller = new AbortController()
    listTreatments(false, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setTreatments(items)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [hideDisabled, setHideDisabled] = useState(true)
  const [form, setForm] = useState({
    name: '',
    description: '',
    duration: '',
    price: '',
  })
  function closeForm() {
    if (saving || uploading) return
    setImageId(null)
    setImageAlt('')
    setError('')
    setForm({ name: '', description: '', duration: '', price: '' })
    setEditingId(null)
    setDependencies([])
    setShowForm(false)
  }
  function editTreatment(treatment: Treatment) {
    setError('')
    setImageId(treatment.imageId ?? null)
    setImageAlt(treatment.imageAlt ?? '')
    setEditingId(treatment.id)
    setDependencies(treatment.dependencies ?? [])
    setForm({
      name: treatment.name,
      description: treatment.description,
      duration: String(treatment.durationMinutes),
      price: String(treatment.price),
    })
    setShowForm(true)
  }
  async function addTreatment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (uploading) return
    setSaving(true)
    setError('')
    try {
      const saved = await saveTreatment(
        {
          name: form.name.trim(),
          description: form.description.trim(),
          durationMinutes: Number(form.duration),
          price: Number(form.price),
          dependencies,
          imageId,
          imageAlt,
          isActive:
            treatments.find((item) => item.id === editingId)?.isActive ?? true,
        },
        editingId ?? undefined,
      )
      setTreatments((current) =>
        editingId === null
          ? [...current, saved]
          : current.map((item) => (item.id === saved.id ? saved : item)),
      )
      setForm({ name: '', description: '', duration: '', price: '' })
      setImageId(null)
      setImageAlt('')
      setEditingId(null)
      setDependencies([])
      setShowForm(false)
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o serviço.',
      )
    } finally {
      setSaving(false)
    }
  }
  async function toggleTreatment(treatment: Treatment) {
    setSaving(true)
    setError('')
    try {
      const saved = await apiRequest<Treatment>(
        `/treatments/${treatment.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !treatment.isActive }),
        },
      )
      setTreatments((current) =>
        current.map((item) =>
          item.id === saved.id ? { ...item, ...saved } : item,
        ),
      )
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar o serviço.',
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className="dashboard-view">
      <header className="dashboard-view-header">
        <div>
          <span className="salon-eyebrow">Cuidado em cada experiência</span>
          <h1>Serviços</h1>
          <p>Configure os serviços oferecidos pelo Studio.</p>
        </div>
        {allowed(user, 'services.manage') && (
          <button
            className="primary-button"
            type="button"
            disabled={saving || uploading}
            onClick={() => {
              setError('')
              setDependencies([])
              setShowForm(true)
            }}
          >
            <span aria-hidden="true">＋</span> Novo serviço
          </button>
        )}
      </header>
      {error && !showForm && <p role="alert">{error}</p>}
      {loading && <p role="status">Carregando serviços…</p>}
      {showForm && (
        <SalonModal
          title={editingId !== null ? 'Editar serviço' : 'Novo serviço'}
          description="Personalize os cuidados oferecidos pelo seu Studio."
          onClose={closeForm}
          busy={saving || uploading}
        >
          <form className="user-form" onSubmit={addTreatment}>
            <fieldset disabled={saving || uploading} className="treatment-form-fields">
              <label>
                Nome
                <SalonInput
                  autoFocus
                  maxLength={255}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                Descrição
                <textarea
                  required
                  maxLength={1023}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                />
              </label>
              <label>
                Duração (min)
                <SalonInput
                  type="number"
                  min="1"
                  value={form.duration}
                  onChange={(event) =>
                    setForm({ ...form, duration: event.target.value })
                  }
                  required
                />
              </label>
              <label>
                Preço
                <SalonInput
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price}
                  onChange={(event) =>
                    setForm({ ...form, price: event.target.value })
                  }
                  required
                />
              </label>
            </fieldset>
            <ServiceImageEditor imageId={imageId} imageAlt={imageAlt} disabled={saving} onBusyChange={setUploading} onChange={(id, alt) => { setImageId(id); setImageAlt(alt) }} />
            <DependencyEditor
              value={dependencies}
              onChange={setDependencies}
              treatments={treatments}
              editingId={editingId}
              disabled={saving || uploading}
            />
            {error && <p role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" onClick={closeForm} disabled={saving}>
                Cancelar
              </button>
              <button
                className="primary-button"
                type="submit"
                disabled={saving || uploading}
              >
                {editingId !== null ? 'Salvar alterações' : 'Cadastrar serviço'}
              </button>
            </div>
          </form>
        </SalonModal>
      )}
      <div className="list-toolbar">
        <div>
          <h2>Catálogo de serviços</h2>
          <span>Experiências pensadas para cada cliente.</span>
        </div>
        {allowed(user, 'services.inactive') && (
          <label className="treatment-filter">
            <SalonInput
              type="checkbox"
              checked={hideDisabled}
              onChange={(event) => setHideDisabled(event.target.checked)}
            />
            Esconder serviços desabilitados
          </label>
        )}
      </div>
      {!loading &&
        !error &&
        treatments.filter((treatment) => !hideDisabled || treatment.isActive)
          .length === 0 && <p role="status">Nenhum serviço disponível.</p>}
      <div className="treatment-grid">
        {treatments
          .filter((treatment) => !hideDisabled || treatment.isActive)
          .map((treatment) => (
            <article className="treatment-card" key={treatment.id}>
              <div>
                <span className="treatment-kicker">Serviço</span>
                <h2>{treatment.name}</h2>
              </div>
              <strong>R$ {treatment.price.toFixed(2).replace('.', ',')}</strong>
              <p>{treatment.durationMinutes} minutos de atendimento</p>
              <span
                className={`status-tag ${treatment.isActive ? 'status-active' : 'status-inactive'}`}
              >
                {treatment.isActive ? 'Disponível' : 'Indisponível'}
              </span>
              <div className="treatment-card-actions">
                {allowed(user, 'services.manage') && (
                  <button
                    type="button"
                    disabled={saving || uploading}
                    onClick={() => editTreatment(treatment)}
                    aria-label={`Editar ${treatment.name}`}
                  >
                    Editar
                  </button>
                )}
                {allowed(user, 'services.status') && (
                  <button
                    type="button"
                    aria-label={`${treatment.isActive ? 'Desabilitar' : 'Habilitar'} ${treatment.name}`}
                    disabled={saving || uploading}
                    onClick={() => void toggleTreatment(treatment)}
                  >
                    {treatment.isActive ? 'Desabilitar' : 'Habilitar'}
                  </button>
                )}
              </div>
            </article>
          ))}
      </div>
    </section>
  )
}

export default TreatmentsPage
