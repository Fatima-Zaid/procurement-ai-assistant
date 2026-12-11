import { useEffect, useRef, useState } from "react";
import { checkHealth, sendChat } from "./api";
import Sprite from "./Sprite";
import { CANDLE, CAT, MOON, MUG, PLANT, SKYLINE, SPARKLE } from "./sprites";
import "./App.css";

const STARTERS = [
  "How many orders were created in March 2014?",
  "Which quarter had the highest spending?",
  "What are the most frequently ordered line items?",
];

const WELCOME = {
  id: 0,
  role: "bot",
  text: "PENNY OS ready. Ask me about California state purchases.",
};

const SPARKLES = [
  { top: "14%", left: "7%", delay: "0s" },
  { top: "9%", left: "24%", delay: "1s" },
  { top: "22%", left: "38%", delay: "2s" },
  { top: "11%", left: "57%", delay: "0.5s" },
  { top: "26%", left: "72%", delay: "1.5s" },
  { top: "17%", left: "90%", delay: "2.5s" },
];

const KEY_COUNT = 42;

function asText(value) {
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function Details({ label, children }) {
  return (
    <details className="drawer">
      <summary>{label}</summary>
      <pre>{children}</pre>
    </details>
  );
}

function Message({ msg }) {
  const hasRows = Array.isArray(msg.rows) && msg.rows.length > 0;
  return (
    <div className={`msg ${msg.role}${msg.error ? " error" : ""}`}>
      <p>{msg.text}</p>
      {msg.query && <Details label="MONGO QUERY">{asText(msg.query)}</Details>}
      {hasRows && (
        <Details label={`RAW ROWS (${msg.rows.length})`}>
          {asText(msg.rows.slice(0, 10))}
        </Details>
      )}
    </div>
  );
}

export default function App() {
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(null);
  const feedRef = useRef(null);
  const inputRef = useRef(null);
  const nextId = useRef(1);

  useEffect(() => {
    checkHealth().then(setOnline);
    const timer = setInterval(() => checkHealth().then(setOnline), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const feed = feedRef.current;
    if (feed) {
      feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    }
  }, [messages, loading]);

  async function send(text) {
    const question = text.trim();
    if (!question || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: nextId.current++, role: "user", text: question },
    ]);
    setInput("");
    setLoading(true);

    try {
      const data = await sendChat(question);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "bot",
          text: data.answer,
          query: data.pipeline,
          error: Boolean(data.error),
          rows: data.rows,
        },
      ]);
      setOnline(true);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "bot",
          error: true,
          text: "Connection lost. Start the backend on port 8000 and try again.",
        },
      ]);
      setOnline(false);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    send(input);
  }

  const statusLabel =
    online === null ? "CHECKING" : online ? "ONLINE" : "OFFLINE";
  const statusClass = online === null ? "wait" : online ? "up" : "down";

  return (
    <main className="scene">
      <div className="sky" aria-hidden="true">
        <div className="lights" />
        {SPARKLES.map((s) => (
          <span
            key={s.left}
            className="sparkle"
            style={{ top: s.top, left: s.left, animationDelay: s.delay }}
          >
            <Sprite sprite={SPARKLE} size={3} />
          </span>
        ))}
        <div className="moon">
          <Sprite sprite={MOON} size={5} />
        </div>
        <Sprite sprite={SKYLINE} className="skyline" />
      </div>

      <div className="setup">
        <div className="stack">
          <div className="cap" aria-hidden="true">
            <div className="cat">
              <Sprite sprite={CAT} size={5} />
            </div>
          </div>

          <div className="crt">
            <div className="bezel">
              <div className="glow">
                <div className="screen-frame">
                  <div className="screen">
                    <header className="titlebar">
                      <span className="winbtns" aria-hidden="true">
                        <i />
                        <i />
                      </span>
                      <span className="stripes" aria-hidden="true" />
                      <span className="title">PENNY.EXE</span>
                      <span className="stripes" aria-hidden="true" />
                      <span className={`status ${statusClass}`}>
                        <i className="dot" />
                        {statusLabel}
                      </span>
                    </header>

                    <div
                      className="feed"
                      ref={feedRef}
                      role="log"
                      aria-live="polite"
                      aria-label="Chat history"
                    >
                      {messages.map((m) => (
                        <Message key={m.id} msg={m} />
                      ))}
                      {loading && (
                        <div className="msg bot thinking" aria-label="Thinking">
                          <p>
                            THINKING
                            <span className="blocks">
                              <b />
                              <b />
                              <b />
                            </span>
                          </p>
                        </div>
                      )}
                      {messages.length === 1 && !loading && (
                        <div className="starters">
                          {STARTERS.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="pill"
                              onClick={() => send(s)}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <form className="composer" onSubmit={handleSubmit}>
                      <label className="prompt" htmlFor="chat-input">
                        C:\&gt;
                      </label>
                      <input
                        id="chat-input"
                        ref={inputRef}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="ask about purchases..."
                        autoComplete="off"
                        disabled={loading}
                      />
                      <button
                        type="submit"
                        className="send"
                        disabled={loading || !input.trim()}
                      >
                        SEND
                      </button>
                    </form>

                    <div className="scanlines" aria-hidden="true" />
                  </div>
                </div>
              </div>
            </div>

            <div className="controls" aria-hidden="true">
              <span className="badge">PENNY</span>
              <span className="knob" />
              <span className="knob" />
              <span className="btn-s" />
              <span className="btn-s" />
              <span className="btn-s" />
              <span className="grille" />
              <span className={`led ${online ? "on" : ""}`} />
            </div>
          </div>
        </div>

        <div className="base-row" aria-hidden="true">
          <div className="side">
            <Sprite sprite={PLANT} size={5} />
          </div>
          <div className="base">
            <span className="drive" />
            <span className="drive" />
            <span className="vents" />
            <span className="note">ask nicely :)</span>
            <span className={`led ${online ? "on" : ""}`} />
          </div>
          <div className="side candle">
            <Sprite sprite={CANDLE} size={5} />
          </div>
        </div>

        <div className="desk" aria-hidden="true">
          <div className="notewrap">
            <div className="notepad" />
            <div className="pencil" />
          </div>
          <div className="keyboard">
            {Array.from({ length: KEY_COUNT }, (_, i) => (
              <span key={i} className="key" />
            ))}
            <span className="space" />
          </div>
          <div className="mugwrap">
            <span className="steam one" />
            <span className="steam two" />
            <Sprite sprite={MUG} size={5} />
          </div>
        </div>
      </div>
    </main>
  );
}