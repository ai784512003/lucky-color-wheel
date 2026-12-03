
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
  Users, RotateCw, Trophy, RefreshCw,
  ShieldCheck, Trash2, LogIn, LogOut
} from "lucide-react";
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
const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey)
  : null;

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

  const gradient = useMemo(
    () => `conic-gradient(${COLORS.map(
      (c, i) => `${c.hex} ${i * 45}deg ${(i + 1) * 45}deg`
    ).join(",")})`,
    []
  );

  return (
    <div className="wheel-wrap">
      <div className="pointer" />
      <div
        className="wheel"
        style={{
          background: gradient,
          transform: `rotate(${rotation}deg)`,
          transition: spinning
            ? "transform 4.8s cubic-bezier(.12,.72,.12,1)"
            : "none"
        }}
      >
        {COLORS.map((c, i) => (
          <span
            key={c.name}
            className="wheel-label"
            style={{
              transform: `rotate(${i * 45 + 22.5}deg) translateY(-108px) rotate(-${i * 45 + 22.5}deg)`,
              color: c.text
            }}
          >
            {c.name}
          </span>
        ))}
        <div className="wheel-center"><span>LUCKY</span></div>
      </div>
      <button className="spin-button" onClick={onSpin} disabled={disabled}>
        <RotateCw size={18} />
        {spinning ? "旋轉中..." : "開始旋轉"}
      </button>
    </div>
  );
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

  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminMessage, setAdminMessage] = useState("");

  const pendingId = useRef(null);
  const timerRef = useRef(null);

  async function loadDraws() {
    if (!supabase) return;

    const { data, error: err } = await supabase
      .from("draws")
      .select("*")
      .order("created_at", { ascending: true });

    if (err) {
      setError("讀取資料失敗：" + err.message);
    } else {
      setDraws(data || []);
    }
  }

  async function checkAdmin(user) {
    if (!user) {
      setIsAdmin(false);
      return;
    }

    const { data, error: err } = await supabase.rpc("is_draw_admin");

    if (err) {
      setIsAdmin(false);
      setAdminMessage("管理員權限確認失敗：" + err.message);
      return;
    }

    setIsAdmin(data === true);
  }

  useEffect(() => {
    if (!supabase) return;

    loadDraws();

    supabase.auth.getSession().then(async ({ data }) => {
      const currentSession = data.session;
      setSession(currentSession);
      if (currentSession) await checkAdmin(currentSession.user);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, currentSession) => {
        setSession(currentSession);
        if (currentSession) {
          await checkAdmin(currentSession.user);
        } else {
          setIsAdmin(false);
        }
      }
    );

    const channel = supabase
      .channel("public-draws")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "draws" },
        () => loadDraws()
      )
      .subscribe(status => setConnected(status === "SUBSCRIBED"));

    return () => {
      authListener.subscription.unsubscribe();
      supabase.removeChannel(channel);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const ownDraw = draws.find(
    d => d.name_key === name.trim().toLowerCase()
      || d.name.trim().toLowerCase() === name.trim().toLowerCase()
  );

  const colorCounts = COLORS.map(c => ({
    ...c,
    count: draws.filter(d => d.color === c.name).length
  }));

  const canSpin =
    !!name.trim() && !ownDraw && !busy && !rolling;

  async function spin() {
    if (!supabase || !canSpin) return;

    setBusy(true);
    setError("");
    setResult(null);
    setWheelColor(null);

    const { data, error: err } = await supabase.rpc(
      "start_color_draw_v2",
      { p_name: name.trim() }
    );

    setBusy(false);

    if (err) {
      setError(
        err.message.includes("參加抽籤")
          ? "這個名字已經參加抽籤，不能重複抽籤。"
          : err.message
      );
      await loadDraws();
      return;
    }

    pendingId.current = data.id;
    setWheelColor(data.color);

    // 抽籤顏色只存在目前參加者的記憶體中
    // 不從公開 draws 資料表讀取
    // 由資料庫在公布時才回傳顏色
    setRolling(true);

    // 4.8 秒動畫 + 緩衝時間
    timerRef.current = window.setTimeout(async () => {
      setRolling(false);

      const { data: revealed, error: revealError } =
        await supabase.rpc("reveal_color_draw", {
          p_id: pendingId.current
        });

      if (revealError) {
        setError("公布結果失敗：" + revealError.message);
        pendingId.current = null;
        return;
      }

      const finalResult = Array.isArray(revealed)
        ? revealed[0]
        : revealed;

      if (!finalResult) {
        setError("沒有取得抽籤結果，請重新整理。");
        pendingId.current = null;
        return;
      }

      setWheelColor(finalResult.color);
      setResult(finalResult);
      pendingId.current = null;
      await loadDraws();
    }, 5300);
  }

  async function adminLogin(e) {
    e.preventDefault();
    setAdminMessage("");

    const { error: loginError } =
      await supabase.auth.signInWithPassword({
        email: adminEmail.trim(),
        password: adminPassword
      });

    if (loginError) {
      setAdminMessage("登入失敗：" + loginError.message);
      return;
    }

    const { data, error: checkError } =
      await supabase.rpc("is_draw_admin");

    if (checkError || data !== true) {
      await supabase.auth.signOut();
      setAdminMessage("這個帳號沒有管理員權限。");
      return;
    }

    setIsAdmin(true);
    setAdminPassword("");
    setAdminMessage("管理員登入成功！");
  }

  async function adminLogout() {
    await supabase.auth.signOut();
    setIsAdmin(false);
    setAdminMessage("已登出管理員帳號。");
  }

  async function deleteDraw(draw) {
    if (!isAdmin) return;

    const confirmed = window.confirm(
      `確定刪除 ${draw.name} 的抽籤紀錄嗎？刪除後可以重新抽籤。`
    );

    if (!confirmed) return;

    const { data, error: deleteError } =
      await supabase.rpc("admin_delete_draw", {
        p_id: draw.id
      });

    if (deleteError) {
      setAdminMessage("刪除失敗：" + deleteError.message);
      return;
    }

    if (data) {
      setAdminMessage(`已刪除 ${draw.name} 的紀錄。`);
      if (result?.id === draw.id) setResult(null);
      await loadDraws();
    }
  }

  if (!supabase) {
    return (
      <main className="page">
        <section className="panel setup">
          <h1>幸運色彩大轉盤</h1>
          <p>請確認 Supabase 環境變數設定。</p>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="top">
        <div className="eyebrow">LUCKY COLOR DRAW</div>
        <h1>幸運色彩大轉盤</h1>
        <p>每個名字一次機會，抽出你的專屬顏色</p>
        <div className="live">
          <i className={connected ? "online" : ""} />
          {connected ? "多人同步連線中" : "正在連線..."}
        </div>
      </header>

      <section className="layout">
        <div className="panel play">
          <div className="section-title">
            <span>01</span>
            <div>
              <h2>輸入你的名字</h2>
              <p>每個名字只能登記一次</p>
            </div>
          </div>

          <input
            value={name}
            maxLength={24}
            onChange={e => {
              setName(e.target.value);
              setError("");
              setResult(null);
            }}
            placeholder="請輸入名字，例如 Jacky"
            disabled={busy || rolling}
          />

          {ownDraw && (
            <div className="notice">
              這個名字已經參加抽籤，不能重複抽籤。
            </div>
          )}

          {error && <div className="error">{error}</div>}

          <div className="section-title wheel-heading">
            <span>02</span>
            <div>
              <h2>旋轉幸運轉盤</h2>
              <p>指針停在哪個顏色，就是你的結果</p>
            </div>
          </div>

          <Wheel
            spinning={rolling}
            selected={wheelColor}
            onSpin={spin}
            disabled={!canSpin}
          />

          {rolling && (
            <div className="notice">
              轉盤旋轉中，請稍候公布結果...
            </div>
          )}

          {result && (
            <div
              className="result"
              style={{
                borderColor:
                  COLORS.find(c => c.name === result.color)?.hex
              }}
            >
              <div className="result-label">
                <Trophy size={17} /> 你的抽籤結果
              </div>
              <strong>{result.name}</strong>
              <span>抽中</span>
              <b style={{
                color: COLORS.find(c => c.name === result.color)?.hex
              }}>
                {result.color}色
              </b>
            </div>
          )}
        </div>

        <aside className="panel board">
          <div className="board-title">
            <div>
              <h2><Users size={20} /> 即時抽籤名單</h2>
              <p>只顯示已公布的結果</p>
            </div>
            <button className="refresh" onClick={loadDraws}>
              <RefreshCw size={17} />
            </button>
          </div>

          <div className="total">
            <strong>{draws.length}</strong>
            <span>人已完成抽籤</span>
          </div>

          <div className="color-counts">
            {colorCounts.map(c => (
              <div className="count" key={c.name}>
                <i style={{ background: c.hex }} />
                <span>{c.name}</span>
                <b>{c.count}</b>
              </div>
            ))}
          </div>

          <div className="list-heading">已公布抽籤紀錄</div>

          <div className="draw-list">
            {draws.length === 0
              ? <div className="empty">還沒有人抽籤，成為第一位吧！</div>
              : draws.map((d, i) => {
                const c = COLORS.find(x => x.name === d.color);
                return (
                  <div className="draw-row" key={d.id}>
                    <span className="number">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <strong>{d.name}</strong>
                    <span
                      className="color-pill"
                      style={{ background: c?.hex, color: c?.text }}
                    >
                      {d.color}
                    </span>
                    {isAdmin && (
                      <button
                        className="refresh"
                        title="刪除紀錄"
                        onClick={() => deleteDraw(d)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </aside>
      </section>

      <section className="panel admin-panel">
        <button
          className="refresh"
          onClick={() => setShowAdmin(!showAdmin)}
        >
          <ShieldCheck size={18} />
          {showAdmin ? "收起管理員功能" : "管理員登入"}
        </button>

        {showAdmin && (
          <div className="admin-content">
            {isAdmin ? (
              <>
                <p><ShieldCheck size={17} /> 管理員已登入</p>
                <p>你可以使用抽籤紀錄旁的垃圾桶按鈕刪除紀錄。</p>
                <button className="spin-button" onClick={adminLogout}>
                  <LogOut size={17} /> 管理員登出
                </button>
              </>
            ) : (
              <form onSubmit={adminLogin}>
                <h2>管理員登入</h2>
                <input
                  type="email"
                  value={adminEmail}
                  onChange={e => setAdminEmail(e.target.value)}
                  placeholder="管理員 Email"
                  required
                />
                <input
                  type="password"
                  value={adminPassword}
                  onChange={e => setAdminPassword(e.target.value)}
                  placeholder="管理員密碼"
                  required
                />
                <button className="spin-button" type="submit">
                  <LogIn size={17} /> 登入
                </button>
              </form>
            )}
            {adminMessage && (
              <div className="notice">{adminMessage}</div>
            )}
          </div>
        )}
      </section>

      <footer>每個名字限抽一次 · 抽籤結果即時同步</footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
