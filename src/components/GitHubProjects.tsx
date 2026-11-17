import { useEffect, useMemo, useState } from 'react'
import { hiddenRepos, profile } from '../data'
import { useCopy, useLang } from '../i18n'

type Repo = {
  name: string
  description: string | null
  html_url: string
  homepage: string | null
  language: string | null
  languages?: string[]
  stargazers_count: number
  pushed_at: string
  fork: boolean
}

const LANGUAGE_BATCH_SIZE = 5

const copy = {
  pt: {
    kicker: 'GitHub',
    title: 'Repositórios ao vivo',
    loading: 'Carregando repositórios…',
    count: (total: number) => `${total} repositórios públicos`,
    failed: 'Não deu para buscar o GitHub agora. Os destaques acima continuam no ar.',
    placeholder: 'Filtrar por nome, stack ou descrição',
    filterLabel: 'Filtrar repositórios',
    noDescription: 'Sem descrição no GitHub — o código está no repositório.',
    open: 'Abrir repo',
    site: 'Site',
  },
  en: {
    kicker: 'GitHub',
    title: 'Live repositories',
    loading: 'Loading repositories…',
    count: (total: number) => `${total} public repositories`,
    failed: "Couldn't reach GitHub right now. The featured projects above are still available.",
    placeholder: 'Filter by name, stack or description',
    filterLabel: 'Filter repositories',
    noDescription: 'No description on GitHub — the code is in the repository.',
    open: 'Open repo',
    site: 'Website',
  },
  fr: { kicker: 'GitHub', title: 'Dépôts en direct', loading: 'Chargement des dépôts…', count: (total: number) => `${total} dépôts publics`, failed: 'Impossible de contacter GitHub pour le moment. Les projets ci-dessus restent disponibles.', placeholder: 'Filtrer par nom, technologie ou description', filterLabel: 'Filtrer les dépôts', noDescription: 'Aucune description sur GitHub ; le code se trouve dans le dépôt.', open: 'Ouvrir le dépôt', site: 'Site web', },
}

export default function GitHubProjects() {
  const [repos, setRepos] = useState<Repo[]>([])
  const [query, setQuery] = useState('')
  const [erro, setErro] = useState(false)
  const [loading, setLoading] = useState(true)
  const t = useCopy(copy)
  const lang = useLang()

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const response = await fetch(
          `https://api.github.com/users/${profile.githubUser}/repos?per_page=100&sort=updated`,
          { signal: controller.signal },
        )
        if (!response.ok) throw new Error('GitHub indisponível')
        const data = (await response.json()) as Repo[]
        const filtered = data.filter((repo) => !repo.fork && !hiddenRepos.has(repo.name) && repo.name !== 'portifolio')
        setRepos(filtered)
        setErro(false)
        setLoading(false)
        await loadLanguages(filtered)
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        setErro(true)
        setLoading(false)
      }
    }

    async function loadLanguages(items: readonly Repo[]): Promise<void> {
      const { signal } = controller
      const owner = encodeURIComponent(profile.githubUser)
      const pending = Array.from(new Map(
        items.filter((repo) => repo.languages === undefined).map((repo) => [repo.name, repo]),
      ).values())
      let stopRequests = false

      async function fetchLanguages(repo: Repo): Promise<readonly [string, string[]] | null> {
        if (signal.aborted || stopRequests) return null

        try {
          const response = await fetch(
            `https://api.github.com/repos/${owner}/${encodeURIComponent(repo.name)}/languages`,
            { signal },
          )
          // Avoid sending more requests when access is denied or throttled.
          if (response.status === 403 || response.status === 429) {
            stopRequests = true
            return null
          }
          if (!response.ok) return null

          const data: unknown = await response.json()
          if (signal.aborted || data === null || typeof data !== 'object' || Array.isArray(data)) return null

          const entries = Object.entries(data)
          const validEntries = entries.filter((entry): entry is [string, number] => (
            typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] >= 0
          ))
          // A malformed response must not replace the primary-language fallback.
          if (validEntries.length !== entries.length) return null

          const languages = validEntries
            .sort(([nameA, bytesA], [nameB, bytesB]) => bytesB - bytesA || nameA.localeCompare(nameB))
            .map(([language]) => language)
          return [repo.name, languages]
        } catch {
          // Network failures and cancellation leave existing repository data intact.
          return null
        }
      }

      for (let start = 0; start < pending.length && !signal.aborted && !stopRequests; start += LANGUAGE_BATCH_SIZE) {
        const batch = pending.slice(start, start + LANGUAGE_BATCH_SIZE)
        const results = await Promise.all(batch.map(fetchLanguages))
        if (signal.aborted) return

        const languagesByRepo = new Map(results.filter((result) => result !== null))
        if (languagesByRepo.size === 0) continue

        // Update once per batch rather than rendering after every response.
        setRepos((current) => {
          if (signal.aborted) return current
          return current.map((repo) => {
            const languages = languagesByRepo.get(repo.name)
            return languages === undefined ? repo : { ...repo, languages }
          })
        })
      }
    }

    void load()
    return () => controller.abort()
  }, [])

  /* O status é derivado para acompanhar a troca de idioma depois da busca. */
  const status = erro ? t.failed : loading ? t.loading : t.count(repos.length)

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase()
    return repos
      .filter((repo) => {
        if (!term) return true
        return (
          repo.name.toLowerCase().includes(term) ||
          (repo.description ?? '').toLowerCase().includes(term) ||
          (repo.languages ?? (repo.language ? [repo.language] : [])).some((language) => language.toLowerCase().includes(term))
        )
      })
      .slice(0, 9)
    }, [query, repos])
    
  return (
    <section className="section" id="github">
      <div className="wrap">
        <p className="kicker">{t.kicker}</p>
        <h2>{t.title}</h2>
        <div className="github-toolbar">
          <p className="status">{status}</p>
          <input
            type="search"
            placeholder={t.placeholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t.filterLabel}
            lang={lang}
          />
        </div>
        <div className="cards">
          {visible.map((repo) => (
            <article className="card" key={repo.name}>
              <div className="chips">
                {(repo.languages ?? (repo.language ? [repo.language] : [])).map((language) => (
                  <span className="chip" key={language}>{language}</span>
                ))}
                <span className="chip">★ {repo.stargazers_count}</span>
              </div>
              <h3>{repo.name}</h3>
              <p>{repo.description || t.noDescription}</p>
              <div className="card-links">
                <a href={repo.html_url} target="_blank" rel="noreferrer">
                  {t.open}
                </a>
                {repo.homepage ? (
                  <a href={repo.homepage} target="_blank" rel="noreferrer">
                    {t.site}
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
