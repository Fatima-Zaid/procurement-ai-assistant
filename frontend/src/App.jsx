import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { checkHealth, sendChat } from "./api";
import "./App.css";

/* =========================================================================
   CONSTANTS
   ========================================================================= */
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

const SKYLINE_BLOCKS = [
  { x: 0,    y: 410, w: 72,  h: 274, lit: "#241947", shade: "#150e2e" },
  { x: 76,   y: 360, w: 64,  h: 324, lit: "#291c52", shade: "#171033" },
  { x: 168,  y: 280, w: 68,  h: 404, lit: "#2e205c", shade: "#181136" },
  { x: 244,  y: 390, w: 76,  h: 294, lit: "#221742", shade: "#130c29" },
  { x: 1060, y: 370, w: 76,  h: 314, lit: "#261a4a", shade: "#140d2b" },
  { x: 1144, y: 296, w: 68,  h: 388, lit: "#2c1e57", shade: "#171033" },
  { x: 1220, y: 380, w: 72,  h: 304, lit: "#231845", shade: "#140d2b" },
  { x: 1300, y: 332, w: 140, h: 352, lit: "#291c52", shade: "#150e2e" },
];

const WIN_COLORS = ["#ffe484", "#ffd166", "#d0bfff", "#ffadc2", "#9be7ff"];

const KEY_ROWS = [
  { y: 12, xStart: 42,  count: 14, w: 28,  gap: 4, keyH: 9, lipH: 3, rose: [0, 13] },
  { y: 26, xStart: 36,  count: 14, w: 29,  gap: 4, keyH: 9, lipH: 3, rose: [] },
  { y: 40, xStart: 30,  count: 14, w: 30,  gap: 4, keyH: 9, lipH: 3, rose: [13] },
  { y: 51, xStart: 126, count: 1,  w: 288, gap: 0, keyH: 7, lipH: 2, rose: [] },
];

const KEY_COUNT = KEY_ROWS.reduce((n, r) => n + r.count, 0);

const STICKY_NOTES = ["ask nicely :)", "hue-shifted ♥", "4-frame idle", "pls & ty!"];

const PHOSPHOR_TINTS = ["#131026", "#0d1f19", "#1f150f"];

const TITLE_TINTS = [/* not used, kept for parity */];

/* =========================================================================
   AUDIO (module-scoped, matches mock's tone())
   ========================================================================= */
let _audioCtx = null;
function tone(freq, type = "square", dur = 0.06, gainVal = 0.035) {
  try {
    if (!_audioCtx) {
      _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (_audioCtx.state === "suspended") _audioCtx.resume();
    const o = _audioCtx.createOscillator();
    const g = _audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, _audioCtx.currentTime);
    g.gain.setValueAtTime(gainVal, _audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, _audioCtx.currentTime + dur);
    o.connect(g);
    g.connect(_audioCtx.destination);
    o.start();
    o.stop(_audioCtx.currentTime + dur);
  } catch (_) {
    /* swallow audio errors (e.g. autoplay policy) */
  }
}

/* =========================================================================
   PARTICLE BURST (matches mock's spawnBurst())
   ========================================================================= */
function spawnBurst(el, glyph, color = "#ff9ebb") {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const p = document.createElement("div");
  p.textContent = glyph;
  p.className = "pixel-particle fixed z-50 font-pixel-mini text-xs";
  p.style.left = `${r.left + r.width / 2 - 6}px`;
  p.style.top = `${r.top - 4}px`;
  p.style.color = color;
  document.body.appendChild(p);
  setTimeout(() => p.remove(), 1150);
}

/* =========================================================================
   SKYLINE (rendered once, deterministic to avoid React StrictMode jitter)
   ========================================================================= */
function Skyline() {
  const elements = useMemo(() => {
    const els = [];
    SKYLINE_BLOCKS.forEach((b, bi) => {
      const halfW = Math.floor(b.w / 2);
      els.push(<rect key={`L-${bi}`} x={b.x} y={b.y} width={halfW} height={b.h} fill={b.lit} />);
      els.push(<rect key={`R-${bi}`} x={b.x + halfW} y={b.y} width={b.w - halfW} height={b.h} fill={b.shade} />);
      els.push(<rect key={`T-${bi}`} x={b.x} y={b.y} width={b.w} height={4} fill="#69569c" />);

      const cols = Math.max(1, Math.floor((b.w - 16) / 16));
      const rows = Math.floor((b.h - 40) / 20);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const lit = (r + c * 3) % 3 === 0 || (r * 7 + c * 11 + bi) % 5 < 2;
          if (!lit) continue;
          const wx = b.x + 8 + c * 16;
          const wy = b.y + 12 + r * 20;
          const isShaded = wx >= b.x + halfW;
          els.push(<rect key={`WR-${bi}-${r}-${c}`} x={wx} y={wy} width={8} height={8} fill="#0d081c" />);
          els.push(
            <rect
              key={`WP-${bi}-${r}-${c}`}
              x={wx + 2}
              y={wy + 2}
              width={4}
              height={4}
              fill={WIN_COLORS[(r + c) % WIN_COLORS.length]}
              opacity={isShaded ? 0.55 : 1}
              className={(r + c) % 4 === 0 ? "twinkle-4f-c" : undefined}
            />
          );
        }
      }
    });
    return els;
  }, []);

  return <g id="city-skyline-layer">{elements}</g>;
}

/* =========================================================================
   3D KEYCAPS
   ========================================================================= */
const Keyboard = function Keyboard({ pressedKey }) {
  const keys = useMemo(() => {
    const els = [];
    let globalIdx = 0;
    KEY_ROWS.forEach((row, ri) => {
      let curX = row.xStart;
      for (let i = 0; i < row.count; i++) {
        const isRose = row.rose.includes(i);
        const topFill = isRose ? "#e896a8" : "#ffffff";
        const lipFill = isRose ? "#9e5266" : "#9d94b8";
        const currentIdx = globalIdx;
        els.push(
          <rect key={`lip-${ri}-${i}`} x={curX} y={row.y + row.keyH - 1} width={row.w} height={row.lipH} fill={lipFill} />
        );
        els.push(
          <rect
            key={`top-${ri}-${i}`}
            x={curX}
            y={row.y}
            width={row.w}
            height={row.keyH}
            fill={pressedKey === currentIdx ? "#ffe082" : topFill}
          />
        );
        curX += row.w + row.gap;
        globalIdx++;
      }
    });
    return els;
  }, [pressedKey]);

  return <g id="keyboard-3d-keys">{keys}</g>;
};

/* =========================================================================
   SPRITES
   ========================================================================= */
function SkyStars() {
  return (
    <>
      <g className="twinkle-4f-a" fill="#ebe5ff">
        <rect x="96" y="132" width="4" height="20" />
        <rect x="88" y="140" width="20" height="4" />
      </g>
      <g className="twinkle-4f-b" fill="#c7b8f5">
        <rect x="336" y="96" width="4" height="16" />
        <rect x="330" y="102" width="16" height="4" />
      </g>
      <g className="twinkle-4f-c" fill="#fff0b8">
        <rect x="820" y="116" width="4" height="20" />
        <rect x="812" y="124" width="20" height="4" />
      </g>
      <g className="twinkle-4f-d" fill="#b8a8e8">
        <rect x="1036" y="256" width="4" height="16" />
        <rect x="1030" y="262" width="16" height="4" />
      </g>
      <rect x="216" y="220" width="4" height="4" fill="#fff5cc" className="twinkle-4f-b" />
      <rect x="640" y="88" width="4" height="4" fill="#d9ceff" className="twinkle-4f-d" />
      <rect x="1120" y="168" width="4" height="4" fill="#fff5cc" className="twinkle-4f-a" />
    </>
  );
}

function Moon() {
  return (
    <g id="sprite-moon" transform="translate(1168, 76)">
      <rect x="28" y="0" width="28" height="4" fill="#fff6d1" />
      <rect x="20" y="4" width="36" height="4" fill="#fff6d1" />
      <rect x="12" y="8" width="24" height="4" fill="#fff6d1" />
      <rect x="36" y="8" width="16" height="4" fill="#f5d982" />
      <rect x="8" y="12" width="20" height="4" fill="#fff6d1" />
      <rect x="28" y="12" width="16" height="4" fill="#f5d982" />
      <rect x="44" y="12" width="8" height="4" fill="#cfa44e" />
      <rect x="4" y="16" width="16" height="8" fill="#fff6d1" />
      <rect x="20" y="16" width="12" height="8" fill="#f5d982" />
      <rect x="32" y="16" width="12" height="8" fill="#cfa44e" />
      <rect x="0" y="24" width="16" height="32" fill="#fff6d1" />
      <rect x="16" y="24" width="12" height="32" fill="#f5d982" />
      <rect x="28" y="24" width="8" height="32" fill="#cfa44e" />
      <rect x="36" y="28" width="4" height="4" fill="#cfa44e" />
      <rect x="36" y="36" width="4" height="4" fill="#cfa44e" />
      <rect x="36" y="44" width="4" height="4" fill="#cfa44e" />
      <rect x="4" y="56" width="16" height="8" fill="#fff6d1" />
      <rect x="20" y="56" width="12" height="8" fill="#f5d982" />
      <rect x="32" y="56" width="12" height="8" fill="#cfa44e" />
      <rect x="8" y="64" width="20" height="4" fill="#f5d982" />
      <rect x="28" y="64" width="24" height="4" fill="#cfa44e" />
      <rect x="52" y="64" width="12" height="4" fill="#9c7332" />
      <rect x="12" y="68" width="24" height="4" fill="#f5d982" />
      <rect x="36" y="68" width="32" height="4" fill="#cfa44e" />
      <rect x="20" y="72" width="28" height="4" fill="#cfa44e" />
      <rect x="48" y="72" width="24" height="4" fill="#9c7332" />
      <rect x="28" y="76" width="36" height="4" fill="#9c7332" />
    </g>
  );
}

function StringBulbs() {
  return (
    <svg className="pixel-svg w-full h-5" preserveAspectRatio="none">
      <defs>
        <pattern id="string-bulbs" width="64" height="20" patternUnits="userSpaceOnUse">
          <rect x="0" y="0" width="64" height="4" fill="#140e26" />
          <rect x="0" y="4" width="64" height="2" fill="#3a2e61" />
          <rect x="16" y="6" width="8" height="8" fill="#ffd966" />
          <rect x="16" y="6" width="4" height="4" fill="#fff9db" />
          <rect x="20" y="10" width="4" height="4" fill="#d99b26" />
          <rect x="48" y="6" width="8" height="8" fill="#ff8fa3" />
          <rect x="48" y="6" width="4" height="4" fill="#ffe3e8" />
          <rect x="52" y="10" width="4" height="4" fill="#c94f68" />
        </pattern>
      </defs>
      <rect width="100%" height="20" fill="url(#string-bulbs)" />
    </svg>
  );
}

function CatSprite() {
  return (
    <svg id="sprite-cat" className="pixel-svg w-[112px] h-[56px] sm:w-[128px] sm:h-[64px]" viewBox="0 0 128 64">
      <rect x="16" y="48" width="92" height="4" fill="#171029" opacity="0.65" />
      <rect x="20" y="8" width="8" height="4" fill="#7c6ba8" />
      <rect x="20" y="12" width="4" height="4" fill="#9e8cc9" />
      <rect x="24" y="12" width="4" height="4" fill="#5b4b82" />
      <rect x="44" y="8" width="8" height="4" fill="#685791" />
      <rect x="44" y="12" width="4" height="4" fill="#8472b0" />
      <rect x="48" y="12" width="4" height="4" fill="#473969" />
      <rect x="28" y="12" width="16" height="4" fill="#8775b5" />
      <rect x="16" y="16" width="36" height="4" fill="#7664a3" />
      <rect x="16" y="16" width="16" height="4" fill="#9a88c7" />
      <rect x="16" y="20" width="36" height="12" fill="#5a4982" />
      <rect x="16" y="20" width="8" height="12" fill="#7664a3" />
      <rect x="44" y="20" width="8" height="12" fill="#3f3161" />
      <rect x="16" y="32" width="36" height="4" fill="#382b57" />
      <rect x="20" y="24" width="8" height="4" fill="#8ef5d4" />
      <rect x="20" y="24" width="4" height="4" fill="#d9fff2" />
      <rect x="40" y="24" width="8" height="4" fill="#8ef5d4" />
      <rect x="40" y="24" width="4" height="4" fill="#d9fff2" />
      <rect x="32" y="28" width="4" height="4" fill="#eb88a3" />
      <rect x="52" y="16" width="36" height="4" fill="#7c6ba8" />
      <rect x="52" y="16" width="12" height="4" fill="#9684c4" />
      <rect x="52" y="20" width="40" height="12" fill="#524278" />
      <rect x="84" y="20" width="8" height="12" fill="#392c59" />
      <rect x="52" y="32" width="40" height="4" fill="#332652" />
      <rect x="16" y="36" width="76" height="12" fill="#2c2047" />
      <rect x="24" y="36" width="4" height="4" fill="#46376b" />
      <rect x="32" y="36" width="4" height="4" fill="#46376b" />
      <rect x="40" y="36" width="4" height="4" fill="#46376b" />
      <rect x="28" y="40" width="4" height="4" fill="#46376b" />
      <rect x="36" y="40" width="4" height="4" fill="#46376b" />
      <g className="cat-tail-4f">
        <rect x="92" y="28" width="8" height="4" fill="#524278" />
        <rect x="96" y="20" width="8" height="8" fill="#6a5896" />
        <rect x="100" y="16" width="8" height="4" fill="#8c79ba" />
      </g>
      <rect x="0" y="52" width="128" height="6" fill="#ebe7f5" />
      <rect x="0" y="58" width="128" height="6" fill="#7c7394" />
    </svg>
  );
}

function PlantSprite() {
  return (
    <svg id="sprite-plant" className="pixel-svg w-[64px] h-[80px]" viewBox="0 0 64 80">
      <rect x="12" y="72" width="44" height="6" fill="#120c22" opacity="0.75" />
      <rect x="28" y="8" width="8" height="8" fill="#b5f2b8" />
      <rect x="16" y="16" width="12" height="8" fill="#9be39e" />
      <rect x="28" y="16" width="8" height="8" fill="#c7fcc9" />
      <rect x="36" y="16" width="12" height="8" fill="#74AA63" />
      <rect x="8" y="24" width="16" height="8" fill="#8ad18d" />
      <rect x="24" y="24" width="16" height="8" fill="#5e964e" />
      <rect x="40" y="24" width="16" height="8" fill="#4c7d3e" />
      <rect x="12" y="32" width="40" height="8" fill="#467339" />
      <rect x="16" y="40" width="32" height="4" fill="#315428" />
      <rect x="12" y="44" width="40" height="4" fill="#f0a899" />
      <rect x="12" y="48" width="40" height="4" fill="#d98777" />
      <rect x="16" y="52" width="32" height="16" fill="#bd6a5b" />
      <rect x="16" y="52" width="8" height="16" fill="#e09282" />
      <rect x="40" y="52" width="8" height="16" fill="#8f483c" />
      <rect x="16" y="68" width="32" height="4" fill="#6e342b" />
    </svg>
  );
}

function CandleSprite({ candleOn }) {
  return (
    <svg id="sprite-candle" className="pixel-svg w-[52px] h-[68px]" viewBox="0 0 52 68">
      <rect x="8" y="60" width="36" height="6" fill="#120c22" opacity="0.75" />
      <g
        id="candle-flame-wrap"
        className="flame-4f"
        style={{ display: candleOn ? "block" : "none" }}
      >
        <rect x="20" y="4" width="8" height="8" fill="#ff9f1c" />
        <rect x="24" y="8" width="4" height="8" fill="#fff4bd" />
        <rect x="20" y="16" width="8" height="4" fill="#ffbe3b" />
      </g>
      <rect x="24" y="20" width="4" height="4" fill="#2c223d" />
      <rect x="16" y="24" width="20" height="16" fill="#f7f0e1" />
      <rect x="16" y="24" width="4" height="16" fill="#ffffff" />
      <rect x="32" y="24" width="4" height="16" fill="#cfc2d6" />
      <rect x="12" y="40" width="28" height="4" fill="#ffd966" />
      <rect x="16" y="44" width="20" height="12" fill="#d9a336" />
      <rect x="16" y="44" width="4" height="12" fill="#ffe68c" />
      <rect x="32" y="44" width="4" height="12" fill="#94681c" />
      <rect x="12" y="56" width="28" height="4" fill="#7a5314" />
    </svg>
  );
}

function MugSprite() {
  return (
    <svg id="sprite-mug" className="pixel-svg w-[56px] h-[68px] sm:w-[64px] sm:h-[76px]" viewBox="0 0 64 76">
      <rect x="12" y="62" width="40" height="6" fill="#100b21" opacity="0.8" />
      <g className="steam-4f-1">
        <rect x="20" y="8" width="4" height="8" fill="#dcd4f0" />
        <rect x="24" y="4" width="4" height="4" fill="#ffffff" />
      </g>
      <g className="steam-4f-2">
        <rect x="36" y="10" width="4" height="8" fill="#cbbfe8" />
      </g>
      <rect x="16" y="22" width="28" height="4" fill="#fff7fa" />
      <rect x="20" y="22" width="20" height="4" fill="#694135" />
      <rect x="16" y="26" width="28" height="28" fill="#edd3da" />
      <rect x="16" y="26" width="4" height="28" fill="#ffffff" />
      <rect x="40" y="26" width="4" height="28" fill="#bd9ea8" />
      <rect x="16" y="54" width="28" height="4" fill="#9c7e88" />
      <rect x="44" y="30" width="8" height="4" fill="#edd3da" />
      <rect x="48" y="34" width="4" height="12" fill="#bd9ea8" />
      <rect x="44" y="46" width="8" height="4" fill="#9c7e88" />
    </svg>
  );
}

function NotepadSprite() {
  return (
    <svg id="sprite-notepad" className="pixel-svg w-[64px] h-[68px] sm:w-[72px] sm:h-[76px]" viewBox="0 0 72 76">
      <rect x="12" y="56" width="52" height="6" fill="#100b21" opacity="0.8" />
      <rect x="16" y="4" width="4" height="8" fill="#b5aec9" />
      <rect x="32" y="4" width="4" height="8" fill="#b5aec9" />
      <rect x="48" y="4" width="4" height="8" fill="#b5aec9" />
      <rect x="12" y="8" width="44" height="40" fill="#faf2f5" />
      <rect x="12" y="8" width="44" height="4" fill="#ffffff" />
      <rect x="12" y="12" width="44" height="4" fill="#e8b7c6" />
      <rect x="56" y="12" width="4" height="36" fill="#bfa6b5" />
      <rect x="16" y="48" width="44" height="4" fill="#9e8596" />
      <rect x="18" y="22" width="32" height="2" fill="#c7b8d4" />
      <rect x="18" y="29" width="26" height="2" fill="#c7b8d4" />
      <rect x="18" y="36" width="32" height="2" fill="#c7b8d4" />
      <rect x="12" y="62" width="4" height="4" fill="#eb8d9e" />
      <rect x="16" y="62" width="32" height="4" fill="#f5ca64" />
      <rect x="16" y="62" width="32" height="2" fill="#ffe49e" />
      <rect x="48" y="62" width="8" height="4" fill="#3a3152" />
    </svg>
  );
}

function PennyAvatar() {
  return (
    <svg id="sprite-penny" className="pixel-svg w-[44px] h-[52px]" viewBox="0 0 44 52">
      <rect x="12" y="0" width="20" height="4" fill="#a8764c" />
      <rect x="8" y="4" width="28" height="4" fill="#8B5E3C" />
      <rect x="8" y="4" width="8" height="4" fill="#b88456" />
      <rect x="28" y="4" width="8" height="4" fill="#5e3d24" />
      <rect x="8" y="8" width="28" height="4" fill="#ffe6cf" />
      <rect x="8" y="12" width="28" height="12" fill="#FFDAB9" />
      <rect x="28" y="12" width="8" height="12" fill="#e6b895" />
      <rect x="12" y="16" width="4" height="4" fill="#262038" />
      <rect x="28" y="16" width="4" height="4" fill="#262038" />
      <rect x="8" y="20" width="4" height="4" fill="#E8967A" />
      <rect x="32" y="20" width="4" height="4" fill="#d47d63" />
      <rect x="18" y="20" width="8" height="4" fill="#d46677" />
      <rect x="4" y="24" width="4" height="8" fill="#FFDAB9" />
      <rect x="36" y="24" width="4" height="8" fill="#e6b895" />
      <rect x="8" y="24" width="28" height="12" fill="#4A9EDA" />
      <rect x="8" y="24" width="8" height="12" fill="#74b9eb" />
      <rect x="28" y="24" width="8" height="12" fill="#2d6fa3" />
      <rect x="18" y="28" width="8" height="4" fill="#74AA63" />
      <rect x="12" y="36" width="8" height="12" fill="#444059" />
      <rect x="24" y="36" width="8" height="12" fill="#322e42" />
    </svg>
  );
}

/* =========================================================================
   MESSAGE
   ========================================================================= */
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
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="bg-[#2c2254] border-2 border-[#8273c4] px-3 py-1.5 text-[#f5f2ff] max-w-[82%] shadow-[3px_3px_0px_#090614]">
          <span className="text-xs font-pixel-title text-[#b4a7eb] block">YOU</span>
          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
        </div>
      </div>
    );
  }

  const hasRows = Array.isArray(msg.rows) && msg.rows.length > 0;
  return (
    <div className="flex items-start gap-2.5">
      <div className="shrink-0 bg-[#1c1636] border-2 border-[#5c4f8f] p-1 shadow-[2px_2px_0px_#090614]">
        <PennyAvatar />
      </div>
      <div
        className={`flex-1 bg-[#1b1536] border-2 ${
          msg.error ? "border-[#E86A7A]" : "border-[#5c4f8f]"
        } px-3.5 py-2 ${
          msg.error ? "text-[#ffb3bd]" : "text-[#efeaff]"
        } max-w-[88%] shadow-[3px_3px_0px_#090614]`}
      >
        {msg.polite && !msg.error && (
          <div className="inline-block bg-[#74AA63]/20 border border-[#74AA63] px-2 py-0.5 text-xs font-pixel-title text-[#b4f0a5] mb-1">
            ♥ POLITE QUERY BONUS!
          </div>
        )}
        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
        {msg.query && <Details label="MONGO QUERY">{asText(msg.query)}</Details>}
        {hasRows && <Details label={`RAW ROWS (${msg.rows.length})`}>{asText(msg.rows.slice(0, 10))}</Details>}
      </div>
    </div>
  );
}

/* =========================================================================
   MAIN APP
   ========================================================================= */
export default function App() {
  // chat / backend
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(null);

  // UI chrome (local, no backend impact)
  const [pwrOn, setPwrOn] = useState(true);
  const [showStandby, setShowStandby] = useState(false);
  const [candleOn, setCandleOn] = useState(true);
  const [stickyIdx, setStickyIdx] = useState(0);
  const [tintIdx, setTintIdx] = useState(0);
  const [pressedKey, setPressedKey] = useState(-1);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);

  const feedRef = useRef(null);
  const inputRef = useRef(null);
  const nextId = useRef(1);

  /* Health polling — unchanged from your original App.jsx */
  useEffect(() => {
    checkHealth().then(setOnline);
    const t = setInterval(() => checkHealth().then(setOnline), 15000);
    return () => clearInterval(t);
  }, []);

  /* Auto-scroll on new content */
  useEffect(() => {
    const feed = feedRef.current;
    if (feed) feed.scrollTop = feed.scrollHeight;
  }, [messages, loading]);

  /* ---- send() — your original logic preserved ---- */
  const send = useCallback(
    async (text) => {
      const question = text.trim();
      if (!question || loading) return;

      // Auto-wake the CRT if it's in standby
      if (!pwrOn) {
        setPwrOn(true);
        setShowStandby(false);
        tone(440, "square", 0.07);
        setTimeout(() => tone(880, "square", 0.1), 70);
      }

      tone(587.33, "square", 0.06);
      setMessages((prev) => [...prev, { id: nextId.current++, role: "user", text: question }]);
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
            rows: data.rows,
            error: Boolean(data.error),
            polite: /\b(please|pls|thank|thanks)\b/i.test(question),
          },
        ]);
        setOnline(true);
        tone(783.99, "triangle", 0.09);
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
    },
    [loading, pwrOn]
  );

  function handleSubmit(e) {
    e.preventDefault();
    send(input);
  }

  function handleInputKeyDown() {
    tone(290 + Math.random() * 150, "triangle", 0.04, 0.03);
    const idx = Math.floor(Math.random() * KEY_COUNT);
    setPressedKey(idx);
    setTimeout(() => setPressedKey(-1), 100);
  }

  /* ---- UI handlers ---- */
  function clearTerminal() {
    tone(330, "square", 0.06);
    setMessages([WELCOME]);
    nextId.current = 1;
  }

  function toggleMonitorPower() {
    if (pwrOn) {
      setPwrOn(false);
      tone(280, "sawtooth", 0.12);
      setTimeout(() => setShowStandby(true), 310);
    } else {
      setPwrOn(true);
      setShowStandby(false);
      tone(440, "square", 0.07);
      setTimeout(() => tone(880, "square", 0.1), 70);
    }
  }

  function cyclePhosphorTint() {
    setTintIdx((i) => (i + 1) % PHOSPHOR_TINTS.length);
    tone(520, "square", 0.05);
  }

  function cycleStickyNote() {
    setStickyIdx((i) => (i + 1) % STICKY_NOTES.length);
    tone(740, "square", 0.05, 0.03);
  }

  function interactCat(e) {
    tone(659.25, "sine", 0.11, 0.05);
    setTimeout(() => tone(880, "sine", 0.12, 0.05), 75);
    spawnBurst(e.currentTarget, "♥", "#ff8fa3");
  }
  function interactPlant(e) {
    tone(440, "triangle", 0.08);
    spawnBurst(e.currentTarget, "✦", "#a8f0ad");
  }
  function interactCandle() {
    setCandleOn((c) => !c);
    tone(candleOn ? 220 : 587.33, "sine", 0.09);
  }
  function interactMug(e) {
    tone(523.25, "sine", 0.09);
    setTimeout(() => tone(659.25, "sine", 0.11), 80);
    spawnBurst(e.currentTarget, "♨", "#fff3c4");
  }

  function recheckHealth() {
    tone(660, "square", 0.07);
    checkHealth().then(setOnline);
  }

  function pickScratchpadQuery(q) {
    setScratchpadOpen(false);
    send(q);
  }

  /* ---- derived online state ---- */
  const statusLabel = online === null ? "CHECKING" : online ? "ONLINE" : "OFFLINE";
  const dotColor =
    online === null ? "bg-[#f5d27a]" : online ? "bg-[#74AA63]" : "bg-[#E86A7A]";
  const labelColor =
    online === null
      ? "text-[#6b5a1a]"
      : online
      ? "text-[#1f4d18]"
      : "text-[#7a1c28]";

  const viewportTint = PHOSPHOR_TINTS[tintIdx];

  return (
    <div className="relative flex flex-col justify-between h-screen w-screen overflow-hidden bg-[#0d091d] font-terminal text-[#ebe6fc]">
      {/* Ambient pools */}
      <div
        className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-300"
        style={{
          opacity: candleOn ? 1 : 0,
          background:
            "radial-gradient(circle at 82% 74%, rgba(255, 196, 88, 0.16) 0%, rgba(255, 145, 58, 0.05) 26%, transparent 56%)",
        }}
      />
      <div
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(110, 168, 255, 0.06) 0%, transparent 48%)",
        }}
      />

      {/* Top string lights */}
      <header className="relative z-30 w-full flex items-center justify-between px-3 sm:px-6 pt-1.5">
        <div className="pointer-events-none fixed top-0 left-0 w-full h-5 z-20">
          <StringBulbs />
        </div>
      </header>

      {/* Sky */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <svg className="pixel-svg w-full h-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="dither-checker-plum" width="8" height="8" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="4" height="4" fill="#251947" />
              <rect x="4" y="4" width="4" height="4" fill="#251947" />
              <rect x="4" y="0" width="4" height="4" fill="#181030" />
              <rect x="0" y="4" width="4" height="4" fill="#181030" />
            </pattern>
            <pattern id="dither-desk-edge" width="8" height="8" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="4" height="4" fill="#46346e" />
              <rect x="4" y="4" width="4" height="4" fill="#46346e" />
              <rect x="4" y="0" width="4" height="4" fill="#312352" />
              <rect x="0" y="4" width="4" height="4" fill="#312352" />
            </pattern>
          </defs>

          <rect x="0" y="0" width="1440" height="240" fill="#0d081d" />
          <rect x="0" y="240" width="1440" height="220" fill="#150d2b" />
          <rect x="0" y="460" width="1440" height="64" fill="url(#dither-checker-plum)" />
          <rect x="0" y="524" width="1440" height="160" fill="#251947" />

          <SkyStars />
          <Moon />
          <Skyline />
        </svg>
      </div>

      {/* Main workspace */}
      <main className="relative z-20 flex-1 w-full flex flex-col items-center justify-end px-2 sm:px-4 pb-0">
        <div className="relative w-full max-w-[880px] flex flex-col items-center">
          {/* Cat on top */}
          <div
            id="prop-cat"
            onClick={interactCat}
            title="Click to pet Penny's cat!"
            className="prop-hit cat-breathe-4f relative z-30 -mb-[4px] mr-24 sm:mr-44"
          >
            <CatSprite />
          </div>

          {/* Monitor row */}
          <div className="relative w-full flex items-end justify-center gap-2 sm:gap-5">
            {/* Plant */}
            <div
              id="prop-plant"
              onClick={interactPlant}
              title="Click to mist succulent"
              className="prop-hit hidden sm:flex flex-col items-center mb-1 z-30"
            >
              <PlantSprite />
            </div>

            {/* CRT chassis */}
            <div className="dimetric-monitor-shell relative z-30 w-full max-w-[660px] p-2.5 sm:p-4 flex flex-col">
              <div className="dimetric-bezel-recess relative w-full p-1.5 sm:p-2">
                <div
                  id="crt-viewport"
                  className={`${
                    pwrOn ? "crt-anim-on" : "crt-anim-off"
                  } crt-inner-shadow relative w-full h-[305px] sm:h-[348px] bg-[#131026] border-2 border-[#0c0818] flex flex-col justify-between overflow-hidden`}
                  style={{ backgroundColor: viewportTint }}
                >
                  <div className="crt-scanlines pointer-events-none absolute inset-0 z-20" />

                  {/* Title bar */}
                  <div className="relative z-10 flex items-center justify-between bg-[#d4cee6] border-b-2 border-[#18122b] px-2 py-1 text-[#18122b]">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={clearTerminal}
                        title="Clear terminal log"
                        className="pixel-btn w-3.5 h-3.5 bg-[#eb8d9e] border border-[#18122b] text-[10px] leading-none font-bold flex items-center justify-center"
                      >
                        ×
                      </button>
                      <span className="w-3.5 h-3.5 bg-[#f5d27a] border border-[#18122b] inline-block" />
                    </div>

                    <div className="flex-1 mx-2 flex items-center gap-2 overflow-hidden">
                      <div className="flex-1 h-2.5 flex flex-col justify-between opacity-45">
                        <div className="h-[1px] bg-[#18122b]" />
                        <div className="h-[1px] bg-[#18122b]" />
                        <div className="h-[1px] bg-[#18122b]" />
                      </div>
                      <span className="font-pixel-mini text-[9px] sm:text-[10px] tracking-wider font-bold whitespace-nowrap">
                        PENNY.EXE
                      </span>
                      <div className="flex-1 h-2.5 flex flex-col justify-between opacity-45">
                        <div className="h-[1px] bg-[#18122b]" />
                        <div className="h-[1px] bg-[#18122b]" />
                        <div className="h-[1px] bg-[#18122b]" />
                      </div>
                    </div>

                    <button
                      onClick={recheckHealth}
                      title="Recheck backend health"
                      className="pixel-btn flex items-center gap-1.5 px-1.5 py-0.5 bg-[#18122b]/10 hover:bg-[#18122b]/20 border border-[#18122b]/40 font-pixel-mini text-[8px] sm:text-[9px]"
                    >
                      <span className={`inline-block w-2 h-2 ${dotColor}`} />
                      <span className={`${labelColor} font-bold`}>{statusLabel}</span>
                    </button>
                  </div>

                  {/* Feed */}
                  <div
                    id="terminal-feed"
                    ref={feedRef}
                    role="log"
                    aria-live="polite"
                    aria-label="Chat history"
                    className="crt-scroll relative z-10 flex-1 overflow-y-auto p-3 sm:p-4 space-y-3 text-base sm:text-lg leading-snug"
                  >
                    {messages.map((m) => (
                      <Message key={m.id} msg={m} />
                    ))}

                    {loading && (
                      <div className="flex items-start gap-2.5">
                        <div className="shrink-0 bg-[#1c1636] border-2 border-[#5c4f8f] p-1 shadow-[2px_2px_0px_#090614]">
                          <PennyAvatar />
                        </div>
                        <div className="bg-[#1b1536] border-2 border-[#5c4f8f] px-3.5 py-2 text-[#efeaff] shadow-[3px_3px_0px_#090614]">
                          <p className="font-pixel-mini text-[10px] flex items-center gap-1">
                            THINKING
                            <span className="inline-flex gap-1 ml-1">
                              <b className="w-1.5 h-2.5 bg-[#f2a7c3] inline-block" />
                              <b className="w-1.5 h-2.5 bg-[#f2a7c3] inline-block" />
                              <b className="w-1.5 h-2.5 bg-[#f2a7c3] inline-block" />
                            </span>
                          </p>
                        </div>
                      </div>
                    )}

                    {messages.length === 1 && !loading && (
                      <div className="flex flex-col items-start gap-2 pl-1">
                        {STARTERS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => send(q)}
                            className="pixel-btn text-left bg-[#1a1433] hover:bg-[#2b2254] border-2 border-[#50457d] hover:border-[#9485d9] px-3 py-1.5 text-[#e2dcf7] text-base sm:text-lg shadow-[2px_2px_0px_#090614]"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Composer */}
                  <form
                    onSubmit={handleSubmit}
                    className="relative z-10 bg-[#100c22] border-t-2 border-[#392f5e] px-2.5 py-2 flex items-center gap-2"
                  >
                    <span className="font-pixel-mini text-[10px] sm:text-xs text-[#a296d1]">
                      C:\&gt;
                    </span>
                    <input
                      id="cmd-input"
                      ref={inputRef}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleInputKeyDown}
                      type="text"
                      autoComplete="off"
                      placeholder="ask about purchases..."
                      disabled={loading}
                      className="flex-1 bg-[#16112b] border-2 border-[#4e437a] focus:border-[#a293e8] focus:outline-none px-2.5 py-1 text-base sm:text-lg text-[#f5f2ff] placeholder-[#6b6099]"
                    />
                    <button
                      type="submit"
                      disabled={loading || !input.trim()}
                      className="pixel-btn bg-[#564a70] hover:bg-[#6e5f8f] border-2 border-[#9c8ebd] px-3 py-1 font-pixel-mini text-[10px] text-white shadow-[2px_2px_0px_#090614] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      SEND
                    </button>
                  </form>

                  {/* Standby overlay */}
                  <div
                    id="crt-standby"
                    className={`${
                      showStandby ? "flex" : "hidden"
                    } absolute inset-0 z-30 bg-[#090612] flex-col items-center justify-center p-4 text-center`}
                  >
                    <p className="font-pixel-mini text-xs text-[#5d5380]">[ MONITOR STANDBY ]</p>
                    <p className="text-sm text-[#453d63] mt-2">
                      Press PWR on the lower right bezel to wake PENNY.EXE.
                    </p>
                  </div>
                </div>
              </div>

              {/* Lower bezel */}
              <div className="mt-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <div className="bg-[#edd1d8] border-2 border-[#1e1733] px-2 py-0.5 font-pixel-mini text-[9px] sm:text-[10px] text-[#1e1733] shadow-[inset_2px_2px_0px_#ffffff]">
                      PENNY
                    </div>
                    <button
                      onClick={cyclePhosphorTint}
                      title="Cycle CRT Tint"
                      className="pixel-btn w-4 h-4 bg-[#ebe7f2] border-2 border-[#1e1733] shadow-[inset_1px_1px_0px_#fff]"
                    />
                    <button
                      onClick={() => send("Show top California departments by spend, please!")}
                      title="Quick Agency Query"
                      className="pixel-btn w-4 h-4 bg-[#ebe7f2] border-2 border-[#1e1733] shadow-[inset_1px_1px_0px_#fff]"
                    />
                    <div className="hidden sm:flex items-center gap-1 ml-1">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#b8b1c9] border border-[#1e1733]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#b8b1c9] border border-[#1e1733]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[#b8b1c9] border border-[#1e1733]" />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="hidden sm:flex items-center gap-1">
                      <span className="w-[2px] h-3.5 bg-[#3b3354]" />
                      <span className="w-[2px] h-3.5 bg-[#3b3354]" />
                      <span className="w-[2px] h-3.5 bg-[#3b3354]" />
                      <span className="w-[2px] h-3.5 bg-[#3b3354]" />
                      <span className="w-[2px] h-3.5 bg-[#3b3354]" />
                      <span className="w-[2px] h-3.5 bg-[#3b3354]" />
                    </div>

                    <button
                      onClick={toggleMonitorPower}
                      title="Toggle Monitor Power"
                      className="pixel-btn flex items-center gap-1.5 bg-[#bdb7cf] hover:bg-[#cfc9e0] border-2 border-[#1e1733] px-1.5 py-0.5 shadow-[inset_1px_1px_0px_#fff]"
                    >
                      <span
                        className={`w-2 h-2 border border-[#182914] ${
                          pwrOn ? "bg-[#74AA63]" : "bg-[#E86A7A]"
                        }`}
                      />
                      <span className="font-pixel-mini text-[7px] text-[#1e1733]">PWR</span>
                    </button>
                  </div>
                </div>

                <div className="w-full h-[3px] bg-[#6e6685] border-b border-[#f4f1fa]" />

                <div className="flex items-center justify-between px-1 pt-0.5">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <div
                      title="Floppy A:"
                      className="w-24 sm:w-32 h-6 bg-[#ada6bf] border-2 border-[#1e1733] flex items-center justify-between px-2 shadow-[inset_2px_2px_0px_#7e7794]"
                    >
                      <div className="w-full h-1.5 bg-[#1e1733] flex items-center justify-center">
                        <div className="w-5 h-2.5 bg-[#756e8a] border border-[#1e1733]" />
                      </div>
                      <span className="ml-1.5 w-2 h-1.5 bg-[#4a435e]" />
                    </div>
                    <div className="hidden sm:flex w-32 h-6 bg-[#ada6bf] border-2 border-[#1e1733] items-center justify-between px-2 shadow-[inset_2px_2px_0px_#7e7794]">
                      <div className="w-full h-1.5 bg-[#1e1733] flex items-center justify-center">
                        <div className="w-5 h-2.5 bg-[#756e8a] border border-[#1e1733]" />
                      </div>
                      <span className="ml-1.5 w-2 h-1.5 bg-[#4a435e]" />
                    </div>
                  </div>

                  <button
                    id="sticky-note"
                    onClick={cycleStickyNote}
                    className="pixel-btn -rotate-2 bg-[#f5e6ea] hover:bg-[#fff2f6] border-2 border-[#1e1733] px-2.5 py-0.5 font-pixel-title text-[10px] sm:text-xs text-[#241c38] shadow-[3px_3px_0px_#140e24]"
                  >
                    {STICKY_NOTES[stickyIdx]}
                  </button>
                </div>
              </div>
            </div>

            {/* Candle */}
            <div
              id="prop-candle"
              onClick={interactCandle}
              title="Click to toggle candle flame"
              className="prop-hit hidden sm:flex flex-col items-center mb-1 z-30"
            >
              <CandleSprite candleOn={candleOn} />
            </div>
          </div>
        </div>

        {/* Desk */}
        <div className="relative z-20 w-full mt-1">
          <div
            className="w-full h-2"
            style={{
              background: "url(#dither-desk-edge), #362759",
              backgroundSize: "8px 8px",
            }}
          />
          <div className="w-full bg-gradient-to-b from-[#2f224f] via-[#22183d] to-[#150e29] border-t-2 border-[#5c488c] pt-2 pb-3 px-4 flex items-center justify-center">
            <div className="w-full max-w-[940px] flex items-center justify-between sm:justify-around gap-3">
              {/* Notepad */}
              <div
                id="prop-notepad"
                onClick={() => {
                  tone(523.25, "triangle", 0.06);
                  setScratchpadOpen(true);
                }}
                title="Click to open saved queries notepad"
                className="prop-hit flex flex-col items-center"
              >
                <NotepadSprite />
              </div>

              {/* Keyboard */}
              <div className="flex flex-col items-center">
                <svg
                  id="sprite-keyboard"
                  className="pixel-svg w-[300px] sm:w-[468px] md:w-[540px] h-[64px] sm:h-[82px]"
                  viewBox="0 0 540 84"
                >
                  <rect x="14" y="70" width="512" height="8" fill="#0d081c" opacity="0.85" />
                  <rect x="34" y="4" width="472" height="5" fill="#0c0818" />
                  <polygon points="34,7 506,7 528,60 12,60" fill="#f5f2fc" stroke="#18122b" strokeWidth="3" />
                  <polygon points="12,60 528,60 524,66 16,66" fill="#9c94b5" stroke="#18122b" strokeWidth="2" />
                  <polygon points="12,60 16,66 16,69 10,69" fill="#6b6385" />
                  <polygon points="528,60 524,66 524,69 530,69" fill="#524a6b" />
                  <Keyboard pressedKey={pressedKey} />
                </svg>
              </div>

              {/* Mug */}
              <div
                id="prop-mug"
                onClick={interactMug}
                title="Click to sip coffee"
                className="prop-hit flex flex-col items-center"
              >
                <MugSprite />
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Scratchpad modal */}
      <div
        id="scratchpad-modal"
        className={`${
          scratchpadOpen ? "flex" : "hidden"
        } fixed inset-0 z-50 bg-black/75 items-center justify-center p-4`}
      >
        <div className="w-full max-w-md bg-[#faf2f5] border-4 border-[#18122b] text-[#1f1736] shadow-[8px_8px_0px_#090614]">
          <div className="bg-[#e8b7c6] border-b-4 border-[#18122b] px-3 py-2 flex items-center justify-between">
            <span className="font-pixel-mini text-[10px]">SCRATCHPAD.TXT</span>
            <button
              onClick={() => setScratchpadOpen(false)}
              className="pixel-btn bg-[#18122b] text-white px-2 py-0.5 font-pixel-mini text-[10px]"
            >
              X
            </button>
          </div>
          <div className="p-4 space-y-2 text-lg">
            {STARTERS.map((q) => (
              <button
                key={q}
                onClick={() => pickScratchpadQuery(q)}
                className="w-full text-left bg-white hover:bg-[#fff0f5] border-2 border-[#8c7082] px-3 py-1.5"
              >
                ★ {q}
              </button>
            ))}
            <button
              onClick={() => pickScratchpadQuery("Show top California departments by spend, please!")}
              className="w-full text-left bg-white hover:bg-[#fff0f5] border-2 border-[#8c7082] px-3 py-1.5"
            >
              ★ Show top California departments by spend, please!
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}