import { SalonInput } from '../../components/selection/SalonInput'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { PackageBooking } from '../social/PackageBooking'

import logo from '../../assets/vick-florez-logo.webp'
import { BookingForm } from './BookingForm'
import {
  bookingDate,
  bookingRequest,
  bookingStatus,
  cancellationText,
  money,
} from './bookingApi'
import type {
  BookingCatalog,
  BookingOrder,
  CustomerSession,
} from './bookingApi'
import './booking.css'

function BookingSummary({ order }: { order: BookingOrder }) {
  return (
    <article className="booking-summary">
      <span className={`booking-status ${order.status}`}>
        {bookingStatus(order.status)}
      </span>
      <h3>
        Reserva #{order.id} · {order.employeeName}
      </h3>
      {order.groupId && (
        <span className="dependency-group-badge">
          Conjunto de atendimentos #{order.groupId}
        </span>
      )}
      <p>{order.treatments?.map((treatment) => treatment.name).join(' + ')}</p>
      <p>
        {bookingDate(order.startsAt)} — {bookingDate(order.endsAt)} (Brasília)
      </p>
      <p>
        Total: {money(order.totalPrice)} · Sinal: {money(order.depositRequired)}
      </p>
      {order.status === 'awaiting_deposit' && (
        <>
          <p>
            Confirmação do sinal até{' '}
            <strong>{bookingDate(order.depositDueAt)}</strong>.
          </p>
          <p className="booking-instructions">{order.paymentInstructions}</p>
          <p>
            A equipe precisa confirmar o recebimento para garantir sua reserva.
          </p>
        </>
      )}
      {order.status === 'cancelled' && (
        <p>{cancellationText(order.cancellationReason)}</p>
      )}
      {order.depositConfirmedAt && (
        <p>Sinal confirmado em {bookingDate(order.depositConfirmedAt)}.</p>
      )}
    </article>
  )
}
export default function BookingPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [isPackageSelected, setIsPackageSelected] = useState(false)
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('pacote')
    if (id && /^\d+$/.test(id)) sessionStorage.setItem('bookingPackage', id)
  }, [location.search])
  const isReservationPage = useLocation().pathname === '/agendar/reservar'
  const successHeading = useRef<HTMLHeadingElement>(null)
  const [session, setSession] = useState<CustomerSession | null>(null),
    [catalog, setCatalog] = useState<BookingCatalog | null>(null)
  const [mode, setMode] = useState<'entry' | 'register' | 'login'>('entry'),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [created, setCreated] = useState<BookingOrder | null>(null)
  const [form, setForm] = useState({
    name: '',
    birthDate: '',
    cpf: '',
    phone: '',
    email: '',
  })
  useEffect(() => {
    if (created) successHeading.current?.focus()
  }, [created])
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      bookingRequest<BookingCatalog>('/booking/catalog', {
        signal: controller.signal,
      }),
      bookingRequest<CustomerSession>('/customer/session', {
        signal: controller.signal,
      }).catch(() => null),
    ])
      .then(([data, account]) => {
        if (!controller.signal.aborted) {
          setCatalog(data)
          setSession(account)
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])
  async function authenticate(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const account = await bookingRequest<CustomerSession>(
        `/customer/${mode}`,
        {
          method: 'POST',
          body: JSON.stringify(
            mode === 'register' ? form : { cpf: form.cpf, email: form.email },
          ),
        },
      )
      setSession(account)
      setForm({
        name: '',
        birthDate: '',
        cpf: '',
        phone: '',
        email: '',
      })
      navigate('/agendar/reservar', { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.')
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    setBusy(true)
    try {
      await bookingRequest('/customer/logout', { method: 'POST' })
      setSession(null)
      setCreated(null)
      setMode('entry')
      navigate('/agendar', { replace: true })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign out.')
    } finally {
      setBusy(false)
    }
  }
  if (!loading && !session && isReservationPage)
    return <Navigate to="/agendar" replace />
  if (!loading && session && !isReservationPage)
    return <Navigate to="/agendar/reservar" replace />
  return (
    <main className={`booking-page${!session ? ' booking-page-auth' : ''}`}>
      <header className="booking-header">
        <Link to="/" aria-label="Voltar ao início">
          <img src={logo} alt="Vick Florez" />
        </Link>
        <span>Seu momento de florescer</span>
        <Link to="/" className="booking-home-link">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="m10 5-7 7 7 7M3 12h18" />
          </svg>
          Voltar para o início
        </Link>
        {session && (
          <button type="button" disabled={busy} onClick={() => void logout()}>
            Trocar identificação
          </button>
        )}
      </header>
      <div
        className={`booking-container${!session ? ' booking-container-auth' : ''}`}
      >
        <div className="booking-intro">
          <span className="salon-eyebrow">Agendamento online</span>
          <h1>{session ? 'Escolha seu atendimento' : 'Reserve seu cuidado'}</h1>
          <p>Escolha seu procedimento e um horário com a nossa equipe.</p>
        </div>
        {error && (
          <p className="booking-error" role="alert">
            {error}
          </p>
        )}
        {loading && <p role="status">Preparando sua experiência…</p>}
        {!loading && !session && (
          <section className="booking-auth">
            {mode === 'entry' ? (
              <div className="booking-entry">
                <button
                  className="primary-button"
                  onClick={() => setMode('register')}
                >
                  Primeiro agendamento
                </button>
                <button onClick={() => setMode('login')}>
                  Já possuo cadastro
                </button>
              </div>
            ) : (
              <form className="booking-form" onSubmit={authenticate}>
                <h2>
                  {mode === 'register'
                    ? 'Seu primeiro agendamento'
                    : 'Identifique seu cadastro'}
                </h2>
                <fieldset disabled={busy}>
                  {mode === 'register' && (
                    <>
                      <label>
                        Nome completo
                        <SalonInput
                          required
                          autoComplete="name"
                          minLength={3}
                          maxLength={255}
                          value={form.name}
                          onChange={(e) =>
                            setForm({ ...form, name: e.target.value })
                          }
                        />
                      </label>

                      <label>
                        Data de nascimento
                        <SalonInput
                          required
                          type="date"
                          autoComplete="bday"
                          max={new Intl.DateTimeFormat('en-CA', {
                            timeZone: 'America/Sao_Paulo',
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                          }).format(new Date())}
                          min="0001-01-01"
                          value={form.birthDate}
                          onChange={(event) =>
                            setForm({ ...form, birthDate: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Telefone
                        <SalonInput
                          required
                          type="tel"
                          autoComplete="tel"
                          value={form.phone}
                          onChange={(e) =>
                            setForm({ ...form, phone: e.target.value })
                          }
                        />
                      </label>
                    </>
                  )}
                  <label>
                    CPF
                    <SalonInput
                      required
                      inputMode="numeric"
                      maxLength={14}
                      value={form.cpf}
                      onChange={(e) =>
                        setForm({ ...form, cpf: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    E-mail
                    <SalonInput
                      required
                      type="email"
                      autoComplete="email"
                      maxLength={255}
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                    />
                  </label>
                  <p className="booking-note">
                    Seus dados permitem apenas solicitar novos agendamentos.
                    Para consultar ou alterar reservas existentes, fale com o
                    Studio.
                  </p>
                </fieldset>
                <button className="primary-button" disabled={busy}>
                  {busy
                    ? 'Aguarde…'
                    : mode === 'register'
                      ? 'Criar cadastro e continuar'
                      : 'Continuar para o agendamento'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode('entry')
                    setError('')
                  }}
                >
                  Voltar
                </button>
              </form>
            )}
          </section>
        )}
        {session && catalog && (
          <>
            <PackageBooking
              catalog={catalog}
              onSelectionChange={setIsPackageSelected}
              onBooked={() => {}}
            />

            {created ? (
              <section aria-live="polite">
                <h2 ref={successHeading} tabIndex={-1}>
                  {created.groupId
                    ? 'Conjunto de atendimentos registrado'
                    : 'Solicitação registrada'}
                </h2>
                {created.groupId && (
                  <p>
                    Todos os atendimentos do conjunto #{created.groupId} foram
                    reservados juntos. Confira os horários e o sinal informados
                    na confirmação.
                  </p>
                )}
                <BookingSummary order={created} />
                <button type="button" onClick={() => setCreated(null)}>
                  Agendar outro atendimento
                </button>
              </section>
            ) : (
              !isPackageSelected && (
                <BookingForm catalog={catalog} onBooked={setCreated} />
              )
            )}
          </>
        )}
      </div>
    </main>
  )
}
