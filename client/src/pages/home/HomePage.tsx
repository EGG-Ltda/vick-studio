import { ServiceImage } from '../../components/ServiceImage'
import '../../components/serviceImage.css'
import { PublicPromotions } from '../social/PublicPromotions'
import { useEffect, useState } from 'react'
import { listTreatments } from '../../core/api/treatments'
import type { PublicTreatment } from '../../core/api/treatments'
import { useNavigate } from 'react-router-dom'
import vickFlorezLogo from '../../assets/vick-florez-logo.webp'
import { routePaths } from '../../routes/routePaths'
import { studioContact } from './studioContact'

function HomePage() {
  const navigate = useNavigate()
  const [treatments, setTreatments] = useState<PublicTreatment[]>([])
  const [catalogStatus, setCatalogStatus] = useState('Carregando serviços…')
  useEffect(() => {
    let controller: AbortController
    function refresh() {
      controller?.abort()
      controller = new AbortController()
      const signal = controller.signal
      listTreatments(true, signal).then((items) => {
        if (signal.aborted) return
        setTreatments(items)
        setCatalogStatus(items.length ? '' : 'Nenhum serviço disponível no momento.')
      }).catch(() => {
        if (signal.aborted) return
        setTreatments([])
        setCatalogStatus('Não foi possível carregar os serviços. Tente novamente em instantes.')
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    const interval = window.setInterval(refresh, 30000)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refresh)
      window.clearInterval(interval)
    }
  }, [])

  function goToServices() {
    navigate('/agendar')
  }

  return (
    <main className="public-home-page">
      <div className="home-layout">
      <svg className="home-art" viewBox="0 0 1024 577" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="home-ribbon-wine" x1="0" y1="0" x2="0.72" y2="1">
            <stop stopColor="#9e2453" />
            <stop offset="0.48" stopColor="#941445" />
            <stop offset="1" stopColor="#5b0c2a" />
          </linearGradient>
          <linearGradient id="home-ribbon-rose" x1="0" y1="0" x2="1" y2=".82">
            <stop stopColor="#f0a7c3" />
            <stop offset="1" stopColor="#d85084" />
          </linearGradient>
          <filter id="home-ribbon-shadow" x="-40%" y="-10%" width="190%" height="120%">
            <feDropShadow dx="7" dy="8" stdDeviation="7" floodColor="#722442" floodOpacity=".2" />
          </filter>
        </defs>
        <path
          d="M0 0H182C179 55 143 86 112 119C81 153 70 195 80 236C88 273 115 295 129 328C145 367 132 409 107 444C88 470 77 507 78 577H0Z"
          fill="url(#home-ribbon-wine)"
          filter="url(#home-ribbon-shadow)"
        />
        <path
          d="M159 0C151 56 121 89 101 128C80 169 77 207 90 244C103 279 126 302 121 337C117 380 82 419 75 462C69 502 79 544 91 577H56C40 539 28 497 36 454C44 410 77 375 79 335C81 299 58 270 58 229C57 184 72 143 95 107C120 68 133 34 134 0Z"
          fill="url(#home-ribbon-rose)"
        />
        <path
          d="M180 0C171 61 132 94 104 132C79 167 67 208 73 246C81 294 108 318 106 356C104 409 62 453 45 508C39 529 37 551 37 577"
          fill="none"
          stroke="#ae3d68"
          strokeLinecap="round"
          strokeWidth="1.25"
        />
        <path
          d="M159 0C151 55 117 91 95 130C72 171 70 216 86 255C100 290 119 315 114 352C109 393 77 429 67 468C58 507 66 544 78 577"
          fill="none"
          stroke="rgb(252 232 240 / 72%)"
          strokeLinecap="round"
          strokeWidth="2.8"
        />
      </svg>
      <span className="home-dots" aria-hidden="true" />

      <header className="site-header">
        <a className="brand" href={routePaths.home} aria-label="Vick Florez - Início">
          <img src={vickFlorezLogo} alt="Vick Florez" />
        </a>
        <nav className="home-navigation" aria-label="Navegação principal">
          <a href="#servicos">Serviços</a>
          <a href="#sobre">Sobre</a>
          <a href="#contato">Contato</a>
        </nav>
        <div className="home-header-actions">
          <button className="home-primary-action home-header-booking" type="button" onClick={goToServices}>
            Agendar Agora
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M16 3v4M8 3v4M3 11h18m-13 4h2m4 0h2m-8 3h2" />
            </svg>
          </button>
          <button
            className="home-salon-action"
            type="button"
            aria-label="Área do Salão"
            title="Entrar na Área do Salão"
            onClick={() => navigate(routePaths.login)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
            </svg>
          </button>
        </div>
      </header>

      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-content">
          <h1 id="home-title">Seu momento de florescer.</h1>
          <p className="hero-description">Cuidado, beleza e bem-estar pensados para você.</p>
        </div>
      </section>

      <section className="home-services-intro" id="servicos" aria-labelledby="services-title">
        <span aria-hidden="true" />
        <h2 id="services-title">Nossos serviços</h2>
        {catalogStatus && <p role="status">{catalogStatus}</p>}
        <div className="home-treatment-grid">
          {treatments.map((treatment) => (
            <article className="home-treatment-card" key={treatment.id}>
              <ServiceImage className="home-treatment-image" imageId={treatment.imageId} alt={treatment.imageAlt || treatment.name} />
              <h3>{treatment.name}</h3>
              <p>{treatment.description}</p>
              <strong>{treatment.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
              <p>{treatment.durationMinutes} minutos</p>
            </article>
          ))}
        </div>
      </section>
      <PublicPromotions />
      <section className="home-about home-content-section" id="sobre" aria-labelledby="about-title" tabIndex={-1}>
        <div className="home-section-heading">
          <span className="home-section-kicker">Sobre o estúdio</span>
          <h2 id="about-title">Um tempo para você. Um cuidado em cada detalhe.</h2>
        </div>
        <div className="home-about-copy">
          <p>No Vick Florez, beleza e bem-estar fazem parte do mesmo momento: aquele que você reserva para cuidar de si.</p>
          <p>Nosso estúdio é um convite para desacelerar e valorizar o seu estilo, com atenção às suas escolhas em cada atendimento. Queremos que você se sinta acolhida, do primeiro contato ao seu próximo horário.</p>
          <a className="home-text-link" href="#servicos">Conheça nossos serviços <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      <section className="home-contact home-content-section" id="contato" aria-labelledby="contact-title" tabIndex={-1}>
        <div className="home-section-heading">
          <span className="home-section-kicker">Contato e localização</span>
          <h2 id="contact-title">Seu próximo momento começa aqui.</h2>
          <p>Escolha o seu cuidado e planeje a sua visita ao Vick Florez.</p>
        </div>
        <div className="home-contact-grid">
          <article className="home-contact-card">
            <div className="home-contact-card-heading">
            <svg className="home-contact-icon" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" />
            </svg>
              <span className="home-section-kicker">Nossa localização</span>
            </div>
            <h3>Onde estamos</h3>
            {studioContact.address ? <>
              <address>{studioContact.address}</address>
              <iframe
                className="home-location-map"
                title="Localização do Vick Florez no Google Maps"
                src={studioContact.mapsEmbedUrl!}
                width="600"
                height="280"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
              <a className="home-text-link" href={studioContact.mapsUrl!} target="_blank" rel="noopener noreferrer">Ver localização no mapa <span aria-hidden="true">↗</span><span className="visually-hidden"> (abre em nova aba)</span></a>
            </> : <p>A localização do estúdio será disponibilizada em breve.</p>}
          </article>
          <article className="home-contact-card">
            <div className="home-contact-card-heading">
              <svg className="home-contact-icon" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z" />
                <path d="M8 10h8M8 14h5" />
              </svg>
              <span className="home-section-kicker">Vamos conversar?</span>
            </div>
            <h3>Estamos por aqui</h3>
            <p>Para escolher seu serviço e reservar um horário, acesse nosso agendamento online.</p>
            <div className="home-contact-links">
              {studioContact.whatsappUrl && <a className="home-text-link" href={studioContact.whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp: {studioContact.phone}<span className="visually-hidden"> (abre em nova aba)</span></a>}
              {studioContact.email && <a className="home-text-link" href={`mailto:${studioContact.email}`}>{studioContact.email}</a>}
              {studioContact.instagram && <a className="home-text-link" href={`https://www.instagram.com/${studioContact.instagram}/`} target="_blank" rel="noopener noreferrer">Instagram: @{studioContact.instagram}<span className="visually-hidden"> (abre em nova aba)</span></a>}
            </div>
            <button className="home-primary-action" type="button" onClick={goToServices}>
              Agendar meu horário
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M16 3v4M8 3v4M3 11h18m-13 4h2m4 0h2m-8 3h2" />
              </svg>
            </button>
          </article>
        </div>
      </section>

      <footer className="home-footer">
        <span>Vick Florez · Cuidado, beleza e bem-estar.</span>
        <a className="home-footer-credit" href="https://egg-corporation.vercel.app/" target="_blank" rel="noopener noreferrer">
          <strong>@eggcorporation</strong>
        </a>
        <a className="home-text-link" href="#home-title">Voltar ao início <span aria-hidden="true">↑</span></a>
      </footer>
      </div>
    </main>
  )
}

export default HomePage
