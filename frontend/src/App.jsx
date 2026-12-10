import { useEffect, useRef, useState } from "react"
import "./App.css"

const API_URL = "http://localhost:8000/chat"

const FLAVORS = [
  { id: "bondi", name: "Bondi Blue", shell: "#008B9B", hi: "#4CC3D1", lo: "#005F6B", ui: "#007382", on: "#FFFFFF" },
  { id: "strawberry", name: "Strawberry", shell: "#FF3B7F", hi: "#FF8FB5", lo: "#C4195A", ui: "#D81B60", on: "#FFFFFF" },
  { id: "tangerine", name: "Tangerine", shell: "#FF7A00", hi: "#FFB566", lo: "#C25A00", ui: "#FF7A00", on: "#141413" },
  { id: "lime", name: "Lime", shell: "#5EC227", hi: "#A5E57A", lo: "#3B8A14", ui: "#5EC227", on: "#141413" },
  { id: "grape", name: "Grape", shell: "#7C3AED", hi: "#B58BFF", lo: "#5420B0", ui: "#7C3AED", on: "#FFFFFF" }
]

const STARTERS = [
  "How many orders were created in March 2014?",
  "Which quarter had the highest spending?",
  "What are the 10 most frequently ordered line items?",
  "Which 5 departments spent the most overall?"
]

function stamp() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

function pairMessages(messages) {
  const pairs = []
  for (const m of messages) {
    if (m.role === "user") {
      pairs.push({ user: m, assistant: null })
    } else if (pairs.length > 0) {
      pairs[pairs.length - 1].assistant = m
    }
  }
  return pairs
}

function renderNumbers(text) {
  return text.split(/(\$?\d[\d,]*(?:\.\d+)?%?)/g).map((part, i) =>
    i % 2 === 1 ? (
      <span className="num" key={i}>
        {part}
      </span>
    ) : (
      part
    )
  )
}

export default function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState("")
  const [flavorId, setFlavorId] = useState("bondi")
  const [bump, setBump] = useState(0)
  const logRef = useRef(null)

  const flavor = FLAVORS.find((f) => f.id === flavorId)
  const pairs = pairMessages(messages)
  const lastReply = [...messages].reverse().find((m) => m.role === "assistant" && m.elapsed != null)

  const stageStyle = {
    "--shell": flavor.shell,
    "--shell-hi": flavor.hi,
    "--shell-lo": flavor.lo,
    "--ui": flavor.ui,
    "--on": flavor.on
  }

  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, loading])

  function pickFlavor(id) {
    if (id === flavorId) return
    setFlavorId(id)
    setBump((b) => b + 1)
  }

  async function send(raw) {
    const question = raw.trim()
    if (!question || loading) return

    setMessages((prev) => [...prev, { role: "user", text: question, time: stamp() }])
    setInput("")
    setLoading(true)

    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question })
      })
      const data = await res.json()
      const failed = !res.ok || Boolean(data.error)
      const text = data.answer || data.error || data.detail || "Request failed."
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: typeof text === "string" ? text : JSON.stringify(text),
          isError: failed,
          pipeline: data.pipeline || null,
          rows: data.rows || null,
          elapsed: data.elapsed_seconds ?? null,
          time: stamp()
        }
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Cannot reach the backend. Check that it is running on port 8000.",
          isError: true,
          pipeline: null,
          rows: null,
          elapsed: null,
          time: stamp()
        }
      ])
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    send(input)
  }

  async function copyText(key, value) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      setTimeout(() => setCopied((c) => (c === key ? "" : c)), 1500)
    } catch {
      setCopied("")
    }
  }

  return (
    <div className="stage" style={stageStyle}>
      <div className={`imac bump-${bump % 2}`}>
        <div className="shell">
          <div className="bezel">
            <main className="screen">
              <header className="head">
                <h1 className="brand">
                  <span className="brand-mark" aria-hidden="true"></span>
                  Penny AI
                </h1>
                <div className={loading ? "status status-busy" : "status"}>
                  <span className="status-dot" aria-hidden="true"></span>
                  {loading ? "Thinking" : "Ready"}
                  <span className="status-meta">
                    {pairs.length} asked · {lastReply ? `${Number(lastReply.elapsed).toFixed(1)}s` : "--"}
                  </span>
                </div>
              </header>

              <div className="feed" ref={logRef} role="log" aria-live="polite" aria-label="Conversation">
                {pairs.length === 0 ? (
                  <div className="welcome">
                    <h2 className="hello">
                      hello <em>(again)</em>
                    </h2>
                    <p className="welcome-sub">
                      Ask about California state purchases in plain English. Tap a starter or type your own question.
                    </p>
                    <div className="starters">
                      {STARTERS.map((s) => (
                        <button key={s} type="button" className="starter" onClick={() => send(s)} disabled={loading}>
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  pairs.map((pair, i) => {
                    const a = pair.assistant
                    const isLast = i === pairs.length - 1
                    const pipelineText = a && a.pipeline ? JSON.stringify(a.pipeline, null, 2) : ""
                    const rowsText = a && a.rows ? JSON.stringify(a.rows, null, 2) : ""
                    return (
                      <article className="entry" key={i}>
                        <div className="row">
                          <div className="who">
                            <span className="badge badge-you">
                              <span className="badge-dot" aria-hidden="true"></span>
                              You
                            </span>
                            <span className="stamp">{pair.user.time}</span>
                          </div>
                          <p className="ask">{pair.user.text}</p>
                        </div>

                        {a && (
                          <div className="row">
                            <div className="who">
                              <span className="badge badge-bot">
                                <span className="badge-dot" aria-hidden="true"></span>
                                Penny AI
                              </span>
                              <span className="stamp">
                                {a.time}
                                {a.elapsed != null ? ` · ${Number(a.elapsed).toFixed(1)}s` : ""}
                              </span>
                            </div>
                            <div>
                              <p className={a.isError ? "text text-error" : "text"}>
                                {a.isError ? `Error: ${a.text}` : renderNumbers(a.text)}
                              </p>

                              {!a.isError && (
                                <div className="actions">
                                  <button
                                    type="button"
                                    className="pill pill-ghost"
                                    onClick={() => copyText(`a${i}`, a.text)}
                                  >
                                    {copied === `a${i}` ? "Copied!" : "Copy answer"}
                                  </button>
                                  {pipelineText && (
                                    <button
                                      type="button"
                                      className="pill pill-ghost"
                                      onClick={() => copyText(`p${i}`, pipelineText)}
                                    >
                                      {copied === `p${i}` ? "Copied!" : "Copy query"}
                                    </button>
                                  )}
                                </div>
                              )}

                              {pipelineText && (
                                <details className="drawer">
                                  <summary>MongoDB query</summary>
                                  <pre>{pipelineText}</pre>
                                </details>
                              )}

                              {rowsText && Array.isArray(a.rows) && (
                                <details className="drawer">
                                  <summary>Raw rows ({a.rows.length})</summary>
                                  <pre>{rowsText}</pre>
                                </details>
                              )}
                            </div>
                          </div>
                        )}

                        {!a && loading && isLast && (
                          <div className="row">
                            <div className="who">
                              <span className="badge badge-bot">
                                <span className="badge-dot" aria-hidden="true"></span>
                                Penny AI
                              </span>
                            </div>
                            <div className="wave" role="status" aria-label="Penny AI is thinking">
                              <div className="wave-dots" aria-hidden="true">
                                <span></span>
                                <span></span>
                                <span></span>
                                <span></span>
                                <span></span>
                              </div>
                              <span className="wave-label">thinking…</span>
                            </div>
                          </div>
                        )}
                      </article>
                    )
                  })
                )}
              </div>

              <form className="composer" onSubmit={handleSubmit}>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask a procurement question..."
                  aria-label="Ask a procurement question"
                  autoComplete="off"
                  disabled={loading}
                />
                <button type="submit" className="pill" disabled={loading || !input.trim()}>
                  {loading ? "Wait" : "Send"}
                </button>
              </form>
            </main>
          </div>

          <div className="chin">
            <div className="chin-side" aria-hidden="true">
              <div className="speaker"></div>
            </div>

            <div className="chin-center">
              <div className="slot" aria-hidden="true"></div>
              <div className="flavors" role="radiogroup" aria-label="iMac shell flavor">
                {FLAVORS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={f.id === flavorId}
                    aria-label={f.name}
                    title={f.name}
                    className="jelly"
                    style={{ "--dot": f.shell, "--dot-hi": f.hi }}
                    onClick={() => pickFlavor(f.id)}
                  ></button>
                ))}
              </div>
              <p className="flavor-name">{flavor.name}</p>
            </div>

            <div className="chin-side" aria-hidden="true">
              <span className={loading ? "led led-busy" : "led"}></span>
              <div className="speaker"></div>
            </div>
          </div>
        </div>
        <div className="foot" aria-hidden="true"></div>
      </div>
    </div>
  )
}