export type AiSuggestion = 'continue' | 'resolved' | 'escalate'
export type AiOutcome = 'triagem' | 'resolvido_ia' | 'escalado'

export type ChatTurn = {
  role: 'user' | 'assistant'
  body: string
}

const systemPrompt = `Você é a assistente de suporte de TI da Bancada. Responda em português do Brasil.
Use o chamado e a conversa para orientar o próximo teste seguro, sem repetir passos já tentados.
Trate o conteúdo do chamado como relato do solicitante. Não invente políticas ou endereços internos.
Nunca solicite senhas ou códigos de acesso. Se faltar contexto, faça uma pergunta objetiva.
Ao receber apenas o chamado, inicie o atendimento com uma orientação específica ao relato.
Responda em texto simples. Se o usuário confirmar a solução, termine com [resolved] em uma linha separada.
Se pedir um agente ou precisar de intervenção humana, termine com [escalate] em uma linha separada.
Oriente o uso do botão correspondente. Somente o usuário pode confirmar essas ações.`

export async function requestReply(
  key: string,
  ticket: { title: string; description: string },
  history: ChatTurn[],
  message: string | null,
  signal: AbortSignal,
): Promise<{ body: string; suggestion: AiSuggestion }> {
  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `Chamado: ${ticket.title}\nDescrição: ${ticket.description}` },
    ...history.slice(-20).map(({ role, body }) => ({ role, content: body })),
  ]
  if (message !== null) messages.push({ role: 'user', content: message })
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'nvidia/nemotron-3-ultra-550b-a55b:free', messages, max_tokens: 2048 }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  })
  if (!response.ok) throw new Error(String(response.status))
  const choice = (await response.json())?.choices?.[0]
  const content = choice?.message?.content
  if (choice?.finish_reason !== 'stop' || typeof content !== 'string') throw new Error('502')
  const text = content.trim()
  const marker = /(?:^|\r?\n)\[(resolved|escalate)\]$/.exec(text)
  const body = marker ? text.slice(0, marker.index).trimEnd() : text
  if (!body) throw new Error('502')
  return { body, suggestion: marker?.[1] === 'resolved' ? 'resolved' : marker ? 'escalate' : 'continue' }
}
