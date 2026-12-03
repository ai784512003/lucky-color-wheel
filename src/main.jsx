import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { Users, RotateCw, Trophy, RefreshCw } from "lucide-react";
import "./style.css";

const COLORS = [
  { name: "紅", hex: "#ef4444", text: "#fff" },
  { name: "橙", hex: "#f97316", text: "#fff" },
  { name: "黃", hex: "#facc15", text: "#382600" },
  { name: "綠", hex: "#22c55e", text: "#073b1c" },
  { name: "藍", hex: "#3b82f6", text: "#fff" },
  { name: "紫", hex: "#8b5cf6", text: "#fff" },
  { name: "咖啡", hex: "#8b5a3c", text: "#fff" },
  { name: "粉紅", hex: "#ec4899", text: "#fff" }
];

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

function Wheel({ spinning, selected, onSpin, disabled }) {
  const [rotation, setRotation] = useState(0);
  const rotationRef = useRef(0);
  const slice = 360 / COLORS.length;

  useEffect(() => {
    if (!spinning || !selected) return;
    const index = COLORS.findIndex(c => c.name === selected);
    const centerAngle = index * slice + slice / 2;
    const current = rotationRef.current % 360;
    const targetMod = (360 - centerAngle + 360) % 360;
    const delta = (targetMod - current + 360) % 360;
    const next = rotationRef.current + 360 * 6 + delta;
    rotationRef.current = next;
    setRotation(next);
  }, [spinning, selected]);

  const gradient = useMemo(() => {
    return `conic-gradient(${COLORS.map((c, i) => `${c.hex} ${i * 45}deg ${(i + 1) * 45}deg`).join(",")})`;
  }, []);

  return <div className="wheel-wrap">
    <div className="pointer" />
    <div className="wheel" style={{ background: gradient, transform: `rotate(${rotation}deg)`, transition: spinning ? "transform 4.8s cubic-bezier(.12,.72,.12,1)" : "none" }}>
      {COLORS.map((c, i) => <span key={c.name} className="wheel-label" style={{ transform: `rotate(${i * 45 + 22.5}deg) translateY(-108px) rotate(-${i * 45 + 22.5}deg)`, color: c.text }}>{c.name}</span>)}
      <div className="wheel-center"><span>LUCKY</span></div>
    </div>
    <button className="spin-button" onClick={onSpin} disabled={disabled}>
      <RotateCw size={18} /> {spinning ? "旋轉中..." : "開始旋轉"}
    </button>
  </div>;
}

function App() {
  const [draws, setDraws] = useState([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [result, setResult] = useState(null);
  const [wheelColor, setWheelColor] = useState(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const pendingResult = useRef(null);

  async function loadDraws() {
    if (!supabase) return;
    const { data, error: err } = await supabase.from("draws").select("*").order("created_at", { ascending: true });
    if (err) setError("讀取資料失敗：" + err.message);
    else setDraws(data || []);
  }

  useEffect(() => {
    if (!supabase) return;
    loadDraws();
    const channel = supabase.channel("public-draws")
      .on("postgres_changes", { event: "*", schema: "public", table: "draws" }, payload => {
        if (payload.eventType === "INSERT") {
          setDraws(prev => prev.some(x => x.id === payload.new.id) ? prev : [...prev, payload.new]);
        } else loadDraws();
      })
      .subscribe(status => setConnected(status === "SUBSCRIBED"));
    return () => { supabase.removeChannel(channel); };
  }, []);

  const ownDraw = draws.find(d => d.name.trim().toLowerCase() === name.trim().toLowerCase());
  const colorCounts = COLORS.map(c => ({ ...c, count: draws.filter(d => d.color === c.name).length }));
  const canSpin = !!name.trim() && !ownDraw && !busy && !rolling;

  async function spin() {
    if (!supabase) return;
    if (!name.trim()) { setError("請先輸入名字"); return; }
    if (ownDraw) { setResult(ownDraw); setError("這個名字已經抽過了"); return; }
    setBusy(true); setError("");
    const { data, error: err } = await supabase.rpc("draw_color", { p_name: name.trim() });
    setBusy(false);
    if (err) { setError(err.message.includes("已經抽過") ? "這個名字已經抽過了，不能重複抽籤。" : err.message); await loadDraws(); return; }
    pendingResult.current = data;
setResult(null);
setWheelColor(data.color);
setRolling(true);
window.setTimeout(() => {
  setRolling(false);
  setResult(data);
  pendingResult.current = null;
}, 5300);
await loadDraws();
  }

  if (!supabase) return <main className="page"><section className="panel setup"><h1>幸運色彩大轉盤</h1><p>網站程式已準備好，還需要連接免費 Supabase 資料庫才能啟用多人同步。</p><p>請先依照專案內的 README.md 完成設定，並填入 .env.local。</p></section></main>;

  return <main className="page">
    <header className="top"><div className="eyebrow">LUCKY COLOR DRAW</div><h1>幸運色彩大轉盤</h1><p>每個名字一次機會，抽出你的專屬顏色</p><div className="live"><i className={connected ? "online" : ""}/>{connected ? "多人同步連線中" : "正在連線..."}</div></header>
    <section className="layout">
      <div className="panel play">
        <div className="section-title"><span>01</span><div><h2>輸入你的名字</h2><p>每個名字只能登記一次</p></div></div>
        <input value={name} maxLength={24} onChange={e => { setName(e.target.value); setError(""); setResult(null); }} placeholder="請輸入名字，例如 Jacky" disabled={busy || rolling} />
        {ownDraw && <div className="notice">這個名字已經抽過：{ownDraw.color}色</div>}
        {error && <div className="error">{error}</div>}
        <div className="section-title wheel-heading"><span>02</span><div><h2>旋轉幸運轉盤</h2><p>指針停在哪個顏色，就是你的結果</p></div></div>
        <Wheel spinning={rolling} selected={wheelColor} onSpin={spin} disabled={!canSpin} />
        {result && <div className="result" style={{ borderColor: COLORS.find(c => c.name === result.color)?.hex }}>
          <div className="result-label"><Trophy size={17}/> 你的抽籤結果</div>
          <strong>{result.name}</strong><span>抽中</span><b style={{ color: COLORS.find(c => c.name === result.color)?.hex }}>{result.color}色</b>
        </div>}
      </div>
      <aside className="panel board">
        <div className="board-title"><div><h2><Users size={20}/> 即時抽籤名單</h2><p>所有人都能看到最新結果</p></div><button className="refresh" onClick={loadDraws} aria-label="重新整理"><RefreshCw size={17}/></button></div>
        <div className="total"><strong>{draws.length}</strong><span>人已完成抽籤</span></div>
        <div className="color-counts">{colorCounts.map(c => <div className="count" key={c.name}><i style={{background:c.hex}}/><span>{c.name}</span><b>{c.count}</b></div>)}</div>
        <div className="list-heading">已抽籤紀錄</div>
        <div className="draw-list">{draws.length === 0 ? <div className="empty">還沒有人抽籤，成為第一位吧！</div> : draws.map((d, i) => {
          const c = COLORS.find(x => x.name === d.color);
          return <div className="draw-row" key={d.id}><span className="number">{String(i+1).padStart(2,"0")}</span><strong>{d.name}</strong><span className="color-pill" style={{background:c.hex,color:c.text}}>{d.color}</span></div>;
        })}</div>
      </aside>
    </section>
    <footer>每個名字限抽一次 · 抽籤結果即時同步</footer>
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
