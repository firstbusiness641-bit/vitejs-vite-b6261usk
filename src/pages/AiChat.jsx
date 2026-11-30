import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useApp } from '../context/AppContext'
import { Badge, Card, CardHead, Icon, Spinner } from '../components/UI'

const SUGGESTIONS = [
  {
    group: 'Understanding my money',
    items: [
      'How much money did I earn this month?',
      'Where does most of my income come from?',
      'How much did I spend?',
      'Explain my financial dashboard.',
    ],
  },
  {
    group: 'Improving my finances',
    items: [
      'How can I organize my expenses?',
      'Help me create a monthly budget.',
      'How can I work toward my savings goal?',
      'What spending patterns should I review?',
    ],
  },
  {
    group: 'Income and opportunities',
    items: [
      'What are some ways people earn money online?',
      'What income sources could I explore?',
      'How do creators earn money?',
      'What should I understand before starting freelancing?',
    ],
  },
  {
    group: 'Using FixIt',
    items: [
      'How do I record my income?',
      'How do I add an account?',
      'How do I use my savings goals?',
      'Explain my analytics.',
    ],
  },
]

export default function AiChat() {
  const { state, prefs, savePrefs, refresh, toast } = useApp()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const bottomRef = useRef(null)
  const recognitionRef = useRef(null)

  const ai = state?.ai ?? { configured: false, coinCost: 0 }
  const balance = state?.wallet?.balance ?? 0
  const voiceEnabled = Boolean(prefs?.aiVoiceEnabled)
  const dataAccess = Boolean(prefs?.aiDataAccess)
  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window
  const recognitionSupported =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
      recognitionRef.current?.abort?.()
    }
  }, [])

  const speak = useCallback(
    (text) => {
      if (!('speechSynthesis' in window) || !text) return
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 1
      utterance.onend = () => setSpeaking(false)
      utterance.onerror = () => {
        setSpeaking(false)
        toast('Voice playback is unavailable in this browser.', 'error')
      }
      setSpeaking(true)
      window.speechSynthesis.speak(utterance)
    },
    [toast],
  )

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    setSpeaking(false)
  }

  const send = async (question) => {
    const text = (question ?? input).trim()
    if (!text || sending) return
    setError(null)
    const next = [...messages, { role: 'user', content: text }]
    setMessages(next)
    setInput('')
    setSending(true)
    try {
      const res = await api('/ai/chat', {
        method: 'POST',
        body: { messages: next.slice(-12), useData: dataAccess },
      })
      setMessages((current) => [...current, { role: 'assistant', content: res.reply, meta: res }])
      if (voiceEnabled && speechSupported) speak(res.reply)
      await refresh()
    } catch (err) {
      const code = err.details?.code
      setError({
        message: err.message,
        code,
        insufficient: code === 'insufficient_coins' || err.status === 402,
        unconfigured: code === 'ai_not_configured' || err.status === 503,
      })
      setMessages((current) => current.filter((m, index) => !(index === current.length - 1 && m.role === 'user' && m.content === text)))
      setMessages(messages)
      setInput(text)
    } finally {
      setSending(false)
    }
  }

  const toggleMic = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      toast('Speech-to-text is not supported in this browser.', 'error')
      return
    }
    if (listening) {
      recognitionRef.current?.stop?.()
      setListening(false)
      return
    }
    const recognition = new Recognition()
    recognition.lang = navigator.language || 'en-US'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      setInput((current) => (current ? `${current} ${transcript}` : transcript))
    }
    recognition.onerror = (event) => {
      setListening(false)
      toast(
        event.error === 'not-allowed'
          ? 'Microphone permission was denied. Allow it in your browser to use speech-to-text.'
          : `Speech recognition error: ${event.error}`,
        'error',
      )
    }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    try {
      recognition.start()
      setListening(true)
    } catch (err) {
      toast(`Could not start the microphone: ${err.message}`, 'error')
    }
  }

  const coinCost = Number(ai.coinCost || 0)
  const canAfford = balance >= coinCost
  const disabled = sending || !ai.configured

  const header = useMemo(() => {
    if (!ai.configured) return { tone: 'neutral', text: 'Not connected' }
    return { tone: 'success', text: ai.model ? `Connected · ${ai.model}` : 'Connected' }
  }, [ai])

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1>FixIt AI</h1>
          <p className="page-sub">
            Your financial assistant. Answers use your records only when you allow it, and cost {coinCost} FixIt Coin
            {coinCost === 1 ? '' : 's'} per question.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Badge tone={header.tone}>{header.text}</Badge>
          <Badge tone="neutral">{balance} coins</Badge>
        </div>
      </header>

      {!ai.configured ? (
        <div className="alert warn">
          <strong>FixIt AI is not connected yet.</strong> The server has no AI provider key, so no answer can be
          generated — FixIt will not simulate one. Add <code className="mono">AI_API_KEY</code> (and optionally{' '}
          <code className="mono">AI_MODEL</code>, <code className="mono">AI_BASE_URL</code>) in Settings → Environment
          variables, then reload. Every other feature keeps working.
        </div>
      ) : null}

      <div className="ai-layout">
        <Card className="ai-panel" data-tour="ai-chat">
          <CardHead
            title="Conversation"
            subtitle={dataAccess ? 'Using your recorded finances' : 'Not using your financial records'}
            action={
              messages.length ? (
                <button className="btn btn-ghost btn-sm" onClick={() => setMessages([])}>
                  Clear
                </button>
              ) : null
            }
          />

          <div className="ai-messages">
            {messages.length === 0 ? (
              <div className="ai-welcome">
                <span className="guide-avatar" aria-hidden="true">
                  ✦
                </span>
                <p className="small strong">Ask me about your money.</p>
                <p className="tiny muted">
                  I can explain your dashboard, summarise income and spending, help you build a budget, or walk you
                  through a FixIt feature. I never invent balances — if a record is missing, I will tell you which one
                  to add.
                </p>
              </div>
            ) : (
              messages.map((message, index) => (
                <div className={`ai-bubble ${message.role === 'user' ? 'user' : 'assistant'}`} key={`${message.role}-${index}`}>
                  <p className="small">{message.content}</p>
                  {message.meta ? (
                    <p className="tiny muted ai-meta">
                      {message.meta.coinsSpent ? `${message.meta.coinsSpent} coin${message.meta.coinsSpent === 1 ? '' : 's'} · ` : ''}
                      {message.meta.usedData ? 'read your records' : 'no personal data sent'}
                      {message.meta.source ? ` · ${message.meta.source}` : ''}
                    </p>
                  ) : null}
                </div>
              ))
            )}
            {sending ? (
              <div className="ai-bubble assistant">
                <span className="row" style={{ gap: 8 }}>
                  <Spinner /> <span className="tiny muted">Thinking…</span>
                </span>
              </div>
            ) : null}
            <div ref={bottomRef} />
          </div>

          {error ? (
            <div className="alert error">
              <p className="small">{error.message}</p>
              {error.insufficient ? (
                <p className="tiny">
                  <Link to="/coins">Get more FixIt Coins</Link> or <Link to="/ads">check the rewards section</Link>.
                </p>
              ) : null}
            </div>
          ) : null}

          {!canAfford && ai.configured ? (
            <div className="alert warn">
              You have {balance} coins and each question costs {coinCost}. Claim your daily reward in{' '}
              <Link to="/coins">FixIt Coins</Link> to continue.
            </div>
          ) : null}

          <form
            className="ai-input-row"
            data-tour="ai-input"
            onSubmit={(event) => {
              event.preventDefault()
              send()
            }}
          >
            <span className="input-icon grow">
              <Icon name="ai" size={15} />
              <input
                className="input"
                placeholder={ai.configured ? 'Ask about your money…' : 'Connect an AI provider to ask questions'}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                disabled={disabled}
                aria-label="Your question"
              />
            </span>
            <button
              type="button"
              className={`btn btn-ghost ${listening ? 'listening' : ''}`}
              onClick={toggleMic}
              title={recognitionSupported ? 'Dictate a question' : 'Speech-to-text not supported'}
              aria-label="Dictate a question"
            >
              <Icon name="mic" size={16} />
            </button>
            <button className="btn btn-primary" type="submit" disabled={disabled || !input.trim() || !canAfford}>
              {sending ? 'Sending…' : 'Send'}
            </button>
          </form>
        </Card>

        <div className="stack">
          <Card data-tour="ai-usage">
            <CardHead title="AI settings" subtitle="You control access and voice" />
            <label className="toggle-row">
              <span>
                <span className="small strong">Use my financial records</span>
                <span className="tiny muted block">
                  Sends balances, transactions, income, budgets and goals to the AI provider for this conversation.
                </span>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={dataAccess}
                onChange={async (event) => {
                  try {
                    await savePrefs({ aiDataAccess: event.target.checked })
                    toast(event.target.checked ? 'AI data access enabled' : 'AI data access disabled', 'success')
                  } catch (err) {
                    toast(err.message, 'error')
                  }
                }}
              />
            </label>
            <label className="toggle-row" data-tour="ai-voice">
              <span>
                <span className="small strong">Speak answers aloud</span>
                <span className="tiny muted block">
                  {speechSupported ? 'Uses your browser speech synthesis.' : 'Not supported in this browser.'}
                </span>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={voiceEnabled}
                disabled={!speechSupported}
                onChange={async (event) => {
                  try {
                    await savePrefs({ aiVoiceEnabled: event.target.checked })
                    if (!event.target.checked) stopSpeaking()
                    toast(event.target.checked ? 'AI voice on' : 'AI voice off', 'success')
                  } catch (err) {
                    toast(err.message, 'error')
                  }
                }}
              />
            </label>
            {speaking ? (
              <button className="btn btn-ghost btn-sm btn-block" onClick={stopSpeaking}>
                <Icon name="pause" size={14} /> Stop voice playback
              </button>
            ) : null}
            <p className="tiny muted" style={{ marginTop: 10 }}>
              Usage limit: {coinCost} coin{coinCost === 1 ? '' : 's'} per question · balance {balance}. Educational
              guidance only — not licensed financial advice.
            </p>
          </Card>

          <Card data-tour="ai-suggestions">
            <CardHead title="Suggested questions" subtitle="Tap one to ask immediately" />
            <div className="stack-sm">
              {SUGGESTIONS.map((group) => (
                <div className="stack-sm" key={group.group}>
                  <p className="tiny muted strong" style={{ textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                    {group.group}
                  </p>
                  <div className="chip-row">
                    {group.items.map((question) => (
                      <button
                        className="chip"
                        key={question}
                        disabled={disabled || !canAfford}
                        onClick={() => send(question)}
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
