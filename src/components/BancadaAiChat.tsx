import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { AiOutcome, AiSuggestion } from '../bancadaAi'
import { useCopy } from '../i18n'

export type AiChatMessage = {
  id: number
  role: 'user' | 'assistant'
  body: string
  suggestion: AiSuggestion | null
}

type Props = {
  outcome: AiOutcome
  status: 'aberto' | 'em_andamento' | 'resolvido'
  canChat: boolean
  messages: AiChatMessage[]
  error: string
  apiKey: string
  onKeyChange: (value: string) => void
  onSend: (text: string | null, key: string, signal: AbortSignal) => Promise<void>
  onResolve: () => void
  onEscalate: () => void
}

/**
 * A assistente lê as mensagens em português, então os atalhos sempre enviam
 * este texto — só o rótulo do botão muda de idioma.
 */
const ATALHOS = {
  naoFuncionou: 'Não funcionou',
  resolveu: 'Resolveu, obrigado',
}

const copy = {
  pt: {
    keyLabel: 'Chave pessoal do OpenRouter',
    start: 'Iniciar triagem',
    notice: 'O OpenRouter recebe a descrição do chamado e a conversa. Sua chave fica em memória até você sair.',
    invalidKey: 'Confira sua chave do OpenRouter.',
    limited: 'Limite do OpenRouter atingido. Tente mais tarde.',
    unavailable: 'A assistente está indisponível. Tente novamente ou fale com um agente.',

    titulo: 'Assistente',
    situacao: { triagem: 'em triagem', resolvido_ia: 'resolvido pela IA', escalado: 'com agente' },
    legendaFechado: 'Chamado fechado pela assistente.',
    legendaEscalado: 'Histórico ficou no chamado para o agente.',
    legendaResolvido: 'Chamado já resolvido.',
    autorAssistente: 'Assistente Bancada',
    autorUsuario: 'Você',
    atalhoNaoFuncionou: 'Não funcionou',
    atalhoResolveu: 'Resolveu',
    placeholder: 'Descreva o que aconteceu depois dos passos…',
    enviando: 'Enviando…',
    enviar: 'Enviar',
    issoResolveu: 'Isso resolveu',
    falarComAgente: 'Falar com um agente',
  },
  en: {
    keyLabel: 'Personal OpenRouter key',
    start: 'Start triage',
    notice: 'OpenRouter receives the ticket details and conversation. Your key stays in memory until you sign out.',
    invalidKey: 'Check your OpenRouter key.',
    limited: 'OpenRouter rate limit reached. Try again later.',
    unavailable: 'The assistant is unavailable. Try again or talk to an agent.',

    titulo: 'Assistant',
    situacao: { triagem: 'triaging', resolvido_ia: 'resolved by AI', escalado: 'with an agent' },
    legendaFechado: 'Ticket closed by the assistant.',
    legendaEscalado: 'The transcript stayed on the ticket for the agent.',
    legendaResolvido: 'Ticket already resolved.',
    autorAssistente: 'Bancada assistant',
    autorUsuario: 'You',
    atalhoNaoFuncionou: "Didn't work",
    atalhoResolveu: 'It worked',
    placeholder: 'Tell us what happened after those steps…',
    enviando: 'Sending…',
    enviar: 'Send',
    issoResolveu: 'This resolved it',
    falarComAgente: 'Talk to an agent',
  },
  fr: {
    keyLabel: 'Clé personnelle OpenRouter',
    start: 'Démarrer le triage',
    notice: 'OpenRouter reçoit le contenu du ticket et la conversation. La clé reste en mémoire jusqu’à la déconnexion.',
    invalidKey: 'Vérifiez votre clé OpenRouter.',
    limited: 'Limite OpenRouter atteinte. Réessayez plus tard.',
    unavailable: 'L’assistant est indisponible. Réessayez ou contactez un agent.',
 titulo: 'Assistant', situacao: { triagem: 'en cours de triage', resolvido_ia: 'résolu par l’IA', escalado: 'avec un agent' }, legendaFechado: 'Ticket fermé par l’assistant.', legendaEscalado: 'L’historique reste disponible pour l’agent.', legendaResolvido: 'Ticket déjà résolu.', autorAssistente: 'Assistant Bancada', autorUsuario: 'Vous', atalhoNaoFuncionou: 'Cela ne fonctionne pas', atalhoResolveu: 'Problème résolu', placeholder: 'Décrivez ce qui s’est passé après ces étapes…', enviando: 'Envoi…', enviar: 'Envoyer', issoResolveu: 'Cela a résolu le problème', falarComAgente: 'Parler à un agent', },
}

export default function BancadaAiChat({
  outcome,
  status,
  canChat,
  messages,
  error,
  apiKey,
  onKeyChange,
  onSend,
  onResolve,
  onEscalate,
}: Props) {
  const t = useCopy(copy)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const thread = useRef<HTMLDivElement>(null)
  const suggested = [...messages].reverse().find((item) => item.role === 'assistant')?.suggestion ?? null

  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight })
  }, [messages])

  const [requestError, setRequestError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    setSending(false)
    return () => {
      active.current?.abort()
      active.current = null
    }
  }, [canChat])

  async function post(text: string | null) {
    if (!apiKey.trim() || active.current || (text !== null && !text.trim())) return
    const request = new AbortController()
    active.current = request
    setSending(true)
    setRequestError('')
    try {
      await onSend(text?.trim() ?? null, apiKey.trim(), request.signal)
      if (!request.signal.aborted) setDraft('')
    } catch (cause) {
      if (!request.signal.aborted) {
        const status = cause instanceof Error ? cause.message : ''
        setRequestError(status === '401' || status === '403' ? t.invalidKey : status === '429' ? t.limited : t.unavailable)
      }
    } finally {
      if (active.current === request) {
        active.current = null
        setSending(false)
      }
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void post(messages.length ? draft : null)
  }

  const subtitle =
    outcome === 'resolvido_ia'
      ? t.legendaFechado
      : outcome === 'escalado'
        ? t.legendaEscalado
        : status === 'resolvido'
          ? t.legendaResolvido
          : t.notice

  return (
    <section className="ai-chat">
      <header className="ai-head">
        <div>
          <h4>{t.titulo}</h4>
          <p className="status">{subtitle}</p>
        </div>
        <span className={`badge ${outcome}`}>{t.situacao[outcome]}</span>
      </header>
      <div className="ai-thread" ref={thread}>
        {messages.map((message) => (
          <article key={message.id} className={`ai-bubble ${message.role}`}>
            <strong>{message.role === 'assistant' ? t.autorAssistente : t.autorUsuario}</strong>
            <p>{message.body}</p>
          </article>
        ))}
      </div>
      {error || requestError ? <p role="alert" className="error">{error || requestError}</p> : null}
      {canChat ? (
        <form className="ai-compose" onSubmit={submit}>
          <label>
            {t.keyLabel}
            <input type="password" autoComplete="off" value={apiKey} disabled={sending}
              onChange={(event) => onKeyChange(event.target.value)} />
          </label>
          {messages.length > 0 && (
            <>
              <div className="ai-quick">
                <button
                  className="chip"
                  type="button"
                  disabled={sending || !apiKey.trim()}
                  onClick={() => void post(ATALHOS.naoFuncionou)}
                >
                  {t.atalhoNaoFuncionou}
                </button>
                <button
                  className="chip"
                  type="button"
                  disabled={sending || !apiKey.trim()}
                  onClick={() => void post(ATALHOS.resolveu)}
                >
                  {t.atalhoResolveu}
                </button>
              </div>
              <textarea
                rows={3}
                disabled={sending}
                placeholder={t.placeholder}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void post(draft)
                  }
                }}
              />
            </>
          )}
          <div className="ai-actions">
            <button className="solid-btn" type="submit" disabled={sending || !apiKey.trim() || (messages.length > 0 && !draft.trim())}>
              {sending ? t.enviando : messages.length ? t.enviar : t.start}
            </button>
            <button
              className={`ghost-btn ${suggested === 'resolved' ? 'glow' : ''}`}
              type="button"
              disabled={sending}
              onClick={onResolve}
            >
              {t.issoResolveu}
            </button>
            <button
              className={`ghost-btn ${suggested === 'escalate' ? 'glow' : ''}`}
              type="button"
              disabled={sending}
              onClick={onEscalate}
            >
              {t.falarComAgente}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  )
}
