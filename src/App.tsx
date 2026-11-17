import { useEffect, useState } from 'react'
import { profile } from './data'
import About from './components/About'
import Contact from './components/Contact'
import Demos from './components/Demos'
import Experience from './components/Experience'
import GitHubProjects from './components/GitHubProjects'
import Header from './components/Header'
import Hero from './components/Hero'
import Projects from './components/Projects'
import { useCopy, useLang } from './i18n'

const copy = {
  pt: { footer: 'SPA em React + Vite · dados ao vivo do GitHub' },
  en: { footer: 'React + Vite SPA · live data from GitHub' },
  fr: { footer: 'Application React + Vite · données GitHub en direct' },
}

export default function App() {
  const [year] = useState(() => new Date().getFullYear())
  const lang = useLang()
  const t = useCopy(copy)

  useEffect(() => {
    document.title = `${profile.shortName} · ${profile.title[lang]}`
  }, [lang])

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const root = document.documentElement
    const hero = document.querySelector<HTMLElement>('.hero')
    let frame = 0
    const update = () => {
      frame = 0
      const distance = root.scrollHeight - window.innerHeight
      root.style.setProperty('--scroll-progress', String(distance > 0 ? Math.min(1, window.scrollY / distance) : 0))
      hero?.style.setProperty('--hero-drift', motion.matches ? '0px' : `${Math.min(window.scrollY, 700) * 0.08}px`)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    motion.addEventListener('change', schedule)
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    resize?.observe(document.body)
    update()

    // Observe individual elements so long demo sections never stay hidden.
    const selector = '.section .kicker, .section h2, .section .lede, .about-copy > p:not(.kicker), .skill-card, .job, .cards > .card, .demo-stack > *, .contact-card'
    const tracked = new Set<HTMLElement>()
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer?.unobserve(entry.target)
        }
      })
    }, { threshold: 0, rootMargin: '0px 0px -40px 0px' }) : null
    const register = () => {
      document.querySelectorAll<HTMLElement>(selector).forEach((item) => {
        if (tracked.has(item) || !observer) return
        tracked.add(item)
        const siblings = Array.from(item.parentElement?.children ?? [])
        item.style.setProperty('--reveal-delay', `${Math.min(siblings.indexOf(item) % 3, 2) * 85}ms`)
        item.classList.add('scroll-reveal')
        observer.observe(item)
      })
    }
    register()
    // GitHub cards arrive asynchronously; include them without resetting animations.
    const mutations = new MutationObserver(register)
    mutations.observe(document.querySelector('main')!, { childList: true, subtree: true })
    return () => {
      observer?.disconnect()
      mutations.disconnect()
      resize?.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      motion.removeEventListener('change', schedule)
      cancelAnimationFrame(frame)
      root.style.removeProperty('--scroll-progress')
      hero?.style.removeProperty('--hero-drift')
      tracked.forEach((item) => {
        item.classList.remove('scroll-reveal', 'is-visible')
        item.style.removeProperty('--reveal-delay')
      })
    }
  }, [])

  return (
    <>
      <div className="scroll-progress" aria-hidden="true" />
      <Header />
      <main>
        <Hero />
        <About />
        <Experience />
        <Projects />
        <Demos />
        <GitHubProjects />
        <Contact />
      </main>
      <footer className="wrap site-footer">
        <span>
          © {year} {profile.name}
        </span>
        <span>{t.footer}</span>
      </footer>
    </>
  )
}
