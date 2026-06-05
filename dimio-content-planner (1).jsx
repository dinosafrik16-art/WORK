import { useState, useCallback, useEffect, useRef } from "react";

const API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-sonnet-4-20250514";

const CATEGORY_META = {
  tip:        { label: "ПОРАДА",       color: "#3B82F6", bg: "#0B1E4A", emoji: "💡" },
  news:       { label: "НОВИНИ",       color: "#EF4444", bg: "#1A0808", emoji: "📰" },
  feature:    { label: "ФУНКЦІОНАЛ",   color: "#10B981", bg: "#062313", emoji: "⚡" },
  case_study: { label: "КЕЙС",         color: "#F59E0B", bg: "#1C1200", emoji: "🏆" },
  comparison: { label: "ПОРІВНЯННЯ",   color: "#8B5CF6", bg: "#120B2A", emoji: "⚖️" },
  education:  { label: "КОРИСНО",      color: "#06B6D4", bg: "#011C24", emoji: "📚" },
};

const PLATFORMS = {
  instagram: { name: "Instagram", icon: "📸" },
  telegram:  { name: "Telegram",  icon: "✈️" },
  x:         { name: "X/Threads", icon: "𝕏"  },
  blog:      { name: "Блог",      icon: "📝" },
};

const WEEK_DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];
const POST_TIMES = { instagram: "10:00", telegram: "12:00", x: "15:00", blog: "09:00" };

async function callClaude(system, userMessage, useWebSearch = false) {
  const body = {
    model: MODEL, max_tokens: 1000, system,
    messages: [{ role: "user", content: userMessage }],
  };
  if (useWebSearch) body.tools = [{ type: "web_search_20250305", name: "web_search" }];
  const resp = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await resp.json();
  if (data.error) throw new Error(data.error.message);
  return (data.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");
}

function parseJSON(raw) {
  const clean = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
  const m = clean.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  return JSON.parse(m ? m[0] : clean);
}

// ── Малює одну Instagram-картинку на canvas і повертає dataURL ──
function drawInstagramCard(topic) {
  const SIZE = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const meta = CATEGORY_META[topic.category] || CATEGORY_META.tip;

  // Фон
  ctx.fillStyle = meta.bg;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Великий коло-акцент (правий верх)
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = meta.color;
  ctx.beginPath();
  ctx.arc(SIZE - 80, 80, 340, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Малий коло-акцент (лівий низ)
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = meta.color;
  ctx.beginPath();
  ctx.arc(60, SIZE - 60, 200, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Лінія-акцент вгорі
  ctx.fillStyle = meta.color;
  ctx.fillRect(60, 60, 120, 5);

  // Бейдж категорії
  const badgePad = 28;
  const badgeH = 52;
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = meta.color;
  roundRect(ctx, 60, 90, 260, badgeH, 26);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = meta.color;
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.letterSpacing = "3px";
  ctx.fillText(meta.label, 60 + badgePad, 90 + badgeH / 2 + 8);

  // Emoji
  ctx.font = "160px serif";
  ctx.textAlign = "center";
  ctx.fillText(topic.emoji || meta.emoji, SIZE / 2, 440);

  // Заголовок
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 68px system-ui, sans-serif";
  ctx.textAlign = "center";
  wrapText(ctx, topic.title, SIZE / 2, 560, SIZE - 120, 84);

  // Хук
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = "36px system-ui, sans-serif";
  ctx.textAlign = "center";
  wrapText(ctx, topic.hook || "", SIZE / 2, 760, SIZE - 160, 46);

  // Роздільник
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(60, SIZE - 120, SIZE - 120, 1);

  // Логотип DIMIO (квадрат D + текст)
  const logoX = SIZE / 2 - 90;
  const logoY = SIZE - 100;
  ctx.fillStyle = meta.color;
  roundRect(ctx, logoX, logoY, 52, 52, 10);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("D", logoX + 26, logoY + 37);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.letterSpacing = "4px";
  ctx.textAlign = "left";
  ctx.fillText("DIMIO.SPACE", logoX + 66, logoY + 37);

  return canvas.toDataURL("image/png");
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(" ");
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const test = line + words[i] + " ";
    if (ctx.measureText(test).width > maxW && i > 0) {
      ctx.fillText(line, x, y);
      line = words[i] + " ";
      y += lineH;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y);
}

// ── Мініатюра картинки з кнопкою скачати ──
function ImageCard({ topic, imgUrl, loading }) {
  const meta = CATEGORY_META[topic.category] || CATEGORY_META.tip;

  const download = () => {
    const a = document.createElement("a");
    a.href = imgUrl;
    a.download = `dimio-${topic.id}.png`;
    a.click();
  };

  return (
    <div style={{ position: "relative", borderRadius: 12, overflow: "hidden",
      border: `1.5px solid ${meta.color}55`, background: meta.bg }}>
      {loading ? (
        <div style={{ aspectRatio: "1/1", display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", gap: 8,
          color: "rgba(255,255,255,0.5)", fontSize: 12 }}>
          <div style={{ fontSize: 28, animation: "spin 1s linear infinite" }}>⏳</div>
          Малюю...
        </div>
      ) : imgUrl ? (
        <>
          <img src={imgUrl} alt={topic.title}
            style={{ width: "100%", aspectRatio: "1/1", display: "block", objectFit: "cover" }} />
          <div style={{ position: "absolute", inset: 0, opacity: 0,
            background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center",
            justifyContent: "center", transition: "opacity .18s", cursor: "pointer" }}
            onMouseEnter={e => e.currentTarget.style.opacity = 1}
            onMouseLeave={e => e.currentTarget.style.opacity = 0}
            onClick={download}>
            <div style={{ background: meta.color, color: "#fff", fontWeight: 600,
              fontSize: 12, padding: "8px 16px", borderRadius: 20 }}>⬇ Скачати PNG</div>
          </div>
        </>
      ) : null}
      <div style={{ padding: "6px 8px", background: meta.bg }}>
        <div style={{ fontSize: 10, color: meta.color, fontWeight: 700, letterSpacing: 1 }}>{meta.label}</div>
        <div style={{ fontSize: 11, color: "#fff", fontWeight: 500, lineHeight: 1.3, marginTop: 2 }}>
          {topic.title.slice(0, 40)}{topic.title.length > 40 ? "…" : ""}
        </div>
      </div>
    </div>
  );
}

// ── Картка теми зі списку ──
function TopicCard({ topic, approved, onToggle }) {
  const meta = CATEGORY_META[topic.category] || CATEGORY_META.tip;
  return (
    <div onClick={() => onToggle(topic.id)} style={{
      background: approved ? `${meta.color}15` : "var(--color-background-secondary)",
      border: `1.5px solid ${approved ? meta.color : "var(--color-border-tertiary)"}`,
      borderRadius: 12, padding: "12px 14px", cursor: "pointer", transition: "all .15s",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
            <span style={{ fontSize: 20 }}>{topic.emoji || meta.emoji}</span>
            <span style={{ background: `${meta.color}22`, color: meta.color,
              fontSize: 9, fontWeight: 700, letterSpacing: 1.2,
              padding: "2px 8px", borderRadius: 10 }}>{meta.label}</span>
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, marginBottom: 3 }}>
            {topic.title}
          </div>
          <div style={{ fontSize: 11, color: "var(--color-text-secondary)", lineHeight: 1.4 }}>
            {topic.description}
          </div>
          <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
            {(topic.platforms || []).map(p => (
              <span key={p} style={{ fontSize: 9, color: "var(--color-text-tertiary)",
                background: "var(--color-background-primary)",
                border: "0.5px solid var(--color-border-tertiary)",
                borderRadius: 5, padding: "1px 5px" }}>
                {PLATFORMS[p]?.icon} {PLATFORMS[p]?.name}
              </span>
            ))}
          </div>
        </div>
        <div style={{ width: 20, height: 20, borderRadius: "50%", flexShrink: 0, marginTop: 2,
          background: approved ? meta.color : "transparent",
          border: `2px solid ${approved ? meta.color : "var(--color-border-secondary)"}`,
          display: "flex", alignItems: "center", justifyContent: "center" }}>
          {approved && <span style={{ color: "#fff", fontSize: 11, fontWeight: 700 }}>✓</span>}
        </div>
      </div>
    </div>
  );
}

// ── Контент платформи ──
function PlatformContent({ content, platform }) {
  if (!content) return (
    <div style={{ color: "var(--color-text-secondary)", fontSize: 12,
      textAlign: "center", padding: "30px 0" }}>Контент ще не згенеровано</div>
  );
  if (platform === "instagram") return (
    <div>
      <div style={{ fontSize: 11, color: "var(--color-text-secondary)", marginBottom: 8 }}>
        Формат: <b>{content.instagram?.format}</b> · CTA: {content.instagram?.cta}
      </div>
      {content.instagram?.slides && (
        <div style={{ marginBottom: 10 }}>
          {content.instagram.slides.map((s, i) => (
            <div key={i} style={{ background: "var(--color-background-secondary)",
              borderRadius: 6, padding: "6px 10px", marginBottom: 5, fontSize: 11 }}>
              <b>Слайд {i+1}:</b> {s}
            </div>
          ))}
        </div>
      )}
      <div style={{ background: "var(--color-background-secondary)", borderRadius: 8,
        padding: 10, fontSize: 11, lineHeight: 1.7, whiteSpace: "pre-wrap",
        maxHeight: 180, overflow: "auto", fontFamily: "var(--font-mono)" }}>
        {content.instagram?.caption}
      </div>
    </div>
  );
  if (platform === "telegram") return (
    <div style={{ background: "#0B2240", borderRadius: 10, padding: 12,
      fontSize: 12, color: "#fff", lineHeight: 1.7, maxHeight: 220, overflow: "auto" }}
      dangerouslySetInnerHTML={{ __html: (content.telegram?.text || "")
        .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>").replace(/\*(.*?)\*/g, "<i>$1</i>") }} />
  );
  if (platform === "x") return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {(content.x?.thread || []).map((tweet, i) => (
        <div key={i} style={{ background: "var(--color-background-secondary)",
          border: "0.5px solid var(--color-border-tertiary)", borderRadius: 10,
          padding: "8px 12px", fontSize: 12, lineHeight: 1.6 }}>
          <div style={{ fontSize: 9, color: "var(--color-text-tertiary)", marginBottom: 3 }}>
            {i === 0 ? "🧵 Початок треду" : `↳ ${i+1}/${content.x.thread.length}`}
          </div>
          {tweet}
          <div style={{ fontSize: 9, color: tweet.length > 260 ? "#EF4444" : "var(--color-text-tertiary)",
            marginTop: 3, textAlign: "right" }}>{tweet.length}/280</div>
        </div>
      ))}
    </div>
  );
  if (platform === "blog") return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{content.blog?.title}</div>
      <div style={{ fontSize: 10, color: "var(--color-text-tertiary)", marginBottom: 10 }}>
        ⏱ ~{content.blog?.readTime} хв читання
      </div>
      {(content.blog?.outline || []).map((sec, i) => (
        <div key={i} style={{ display: "flex", gap: 6, marginBottom: 5 }}>
          <span style={{ fontSize: 10, color: "#3B82F6", fontWeight: 700, minWidth: 16 }}>{i+1}.</span>
          <span style={{ fontSize: 12 }}>{sec}</span>
        </div>
      ))}
      <div style={{ background: "var(--color-background-secondary)", borderRadius: 8,
        padding: 10, fontSize: 11, lineHeight: 1.75, borderLeft: "3px solid #3B82F6", marginTop: 8 }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: "#3B82F6", marginBottom: 5 }}>ВСТУП</div>
        {content.blog?.intro}
      </div>
    </div>
  );
  return null;
}

// ══════════════════════════════════════════════════
export default function DimioContentPlanner() {
  const [step, setStep]                 = useState(0);
  const [topics, setTopics]             = useState([]);
  const [approved, setApproved]         = useState(new Set());
  const [content, setContent]           = useState({});
  const [images, setImages]             = useState({});      // id → dataURL
  const [imgLoading, setImgLoading]     = useState(new Set());
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState(null);
  const [selectedId, setSelectedId]     = useState(null);
  const [platform, setPlatform]         = useState("instagram");
  const [generatingIds, setGeneratingIds] = useState(new Set());

  // Генерує PNG для одної теми
  const generateImage = useCallback((topic) => {
    setImgLoading(prev => new Set([...prev, topic.id]));
    // Запускаємо у наступному тіку щоб canvas встиг
    setTimeout(() => {
      try {
        const url = drawInstagramCard(topic);
        setImages(prev => ({ ...prev, [topic.id]: url }));
      } catch(e) { console.error(e); }
      finally {
        setImgLoading(prev => { const n = new Set(prev); n.delete(topic.id); return n; });
      }
    }, 30);
  }, []);

  const toggleApprove = useCallback((id) => {
    setApproved(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  // Коли тема стає approved — одразу малюємо картинку
  useEffect(() => {
    topics.forEach(t => {
      if (approved.has(t.id) && !images[t.id] && !imgLoading.has(t.id)) {
        generateImage(t);
      }
    });
  }, [approved, topics]);

  const generateTopics = async () => {
    setLoading(true);
    setError(null);
    setImages({});
    setContent({});
    try {
      const system = `Ти контент-стратег для Dimio — SaaS управління орендою нерухомості в Україні.
Аудиторія: орендодавці 1-10+ обʼєктів, орендарі, управляючі нерухомістю.
Тон: Практичний, конкретний, без кліше та води.
Знайди актуальні новини: ринок оренди України, PropTech тренди, конкуренти (OLX нерухомість, DIM.RIA).
Відповідай ВИКЛЮЧНО валідним JSON без markdown:
{"topics":[{"id":"t1","title":"до 50 символів","hook":"зупиняє скрол до 80 симв","description":"суть до 110 симв","category":"tip|news|feature|case_study|comparison|education","visualType":"card|carousel","platforms":["instagram","telegram","x","blog"],"emoji":"1 емодзі"}]}`;

      const text = await callClaude(system,
        "Згенеруй 7 контент-тем для Dimio на цей тиждень. Різноманітний мікс категорій, актуальні новини ринку.",
        true
      );
      const parsed = parseJSON(text);
      const list = (parsed.topics || parsed).slice(0, 7);
      setTopics(list);
      setApproved(new Set(list.map(t => t.id)));
      setSelectedId(list[0]?.id || null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const generateContent = async (topic) => {
    setGeneratingIds(prev => new Set([...prev, topic.id]));
    try {
      const system = `Контент-стратег Dimio. Тон: практичний, без кліше.
Відповідай ВИКЛЮЧНО валідним JSON без markdown:
{"instagram":{"caption":"текст до 2200 симв","format":"card|carousel|reels","slides":["слайд 1"] або null,"cta":"заклик"},"telegram":{"text":"текст **жирний** *курсив* до 800 симв","hasImage":true},"x":{"thread":["твіт 1","твіт 2","твіт 3"]},"blog":{"title":"SEO заголовок","outline":["Розділ 1","Розділ 2","Розділ 3"],"intro":"абзац 100-150 слів","readTime":5}}`;
      const text = await callClaude(system,
        `Тема: "${topic.title}"\nКатегорія: ${topic.category}\nХук: ${topic.hook}\nОпис: ${topic.description}\nФормат Instagram: ${topic.visualType}`
      );
      const parsed = parseJSON(text);
      setContent(prev => ({ ...prev, [topic.id]: parsed }));
    } catch (e) {
      setError(e.message);
    } finally {
      setGeneratingIds(prev => { const n = new Set(prev); n.delete(topic.id); return n; });
    }
  };

  const approvedTopics = topics.filter(t => approved.has(t.id));
  const selectedTopic  = topics.find(t => t.id === selectedId);
  const allImagesReady = approvedTopics.length > 0 &&
    approvedTopics.every(t => images[t.id] && !imgLoading.has(t.id));

  const downloadAll = () => {
    approvedTopics.forEach((t, i) => {
      if (!images[t.id]) return;
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = images[t.id];
        a.download = `dimio-${t.id}-${t.title.slice(0,20).replace(/\s+/g,"-")}.png`;
        a.click();
      }, i * 300);
    });
  };

  // ── Перехід до кроку 1: auto-generate контент ──
  const goToContent = () => {
    setStep(1);
    approvedTopics.forEach(t => {
      if (!content[t.id] && !generatingIds.has(t.id)) generateContent(t);
    });
  };

  return (
    <div style={{ fontFamily: "system-ui,sans-serif", maxWidth: 880, margin: "0 auto", padding: "20px 16px" }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 20, paddingBottom: 14, borderBottom: ".5px solid var(--color-border-tertiary)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ background: "#1D4ED8", borderRadius: 8, width: 36, height: 36,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 18, fontWeight: 900, color: "#fff" }}>D</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>Dimio Content Planner</div>
            <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
              AI • Instagram · Telegram · X · Blog
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 5 }}>
          {["Теми + зображення", "Контент", "Календар"].map((lbl, i) => (
            <div key={i} onClick={() => (topics.length || i === 0) && setStep(i)}
              style={{ fontSize: 11, fontWeight: 500, padding: "4px 10px", borderRadius: 20, cursor: "pointer",
                background: step === i ? "#1D4ED8" : "var(--color-background-secondary)",
                color: step === i ? "#fff" : "var(--color-text-secondary)",
                border: `.5px solid ${step === i ? "#1D4ED8" : "var(--color-border-tertiary)"}` }}>
              {i + 1}. {lbl}
            </div>
          ))}
        </div>
      </div>

      {/* ── КРОК 0: Теми + автоматичні зображення ── */}
      {step === 0 && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Теми на тиждень</div>
              <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
                Claude аналізує ринок → 7 тем → Instagram-картинки генеруються автоматично
              </div>
            </div>
            <button onClick={generateTopics} disabled={loading}
              style={{ padding: "8px 16px", fontSize: 12, fontWeight: 600, border: "none", borderRadius: 8,
                background: loading ? "var(--color-background-secondary)" : "#1D4ED8",
                color: loading ? "var(--color-text-secondary)" : "#fff",
                cursor: loading ? "default" : "pointer" }}>
              {loading ? "Генерую..." : topics.length ? "↺ Новий тиждень" : "Згенерувати теми ↗"}
            </button>
          </div>

          {error && <div style={{ background:"var(--color-background-danger)",
            color:"var(--color-text-danger)", padding:"8px 12px",
            borderRadius:8, fontSize:11, marginBottom:10 }}>{error}</div>}

          {loading && (
            <div style={{ textAlign:"center", padding:"50px 0", color:"var(--color-text-secondary)", fontSize:13 }}>
              <div style={{ fontSize:32, marginBottom:10 }}>🔍</div>
              Аналізую ринок нерухомості та генерую теми...
            </div>
          )}

          {!loading && topics.length === 0 && (
            <div style={{ textAlign:"center", padding:"60px 0", color:"var(--color-text-secondary)", fontSize:13 }}>
              <div style={{ fontSize:42, marginBottom:12 }}>📅</div>
              <div style={{ fontSize:14, fontWeight:500, marginBottom:6 }}>Готові до старту</div>
              Натисніть «Згенерувати теми» — Claude проаналізує ринок<br/>
              і запропонує 7 тем. Зображення зʼявляться автоматично.
            </div>
          )}

          {topics.length > 0 && (
            <>
              {/* Ліворуч — список тем, праворуч — Instagram-грід */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 16 }}>

                {/* Список тем */}
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-text-secondary)",
                    marginBottom: 8, letterSpacing: 0.5 }}>
                    ТЕМИ • вибрано {approved.size}/{topics.length}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                    {topics.map(t => (
                      <TopicCard key={t.id} topic={t}
                        approved={approved.has(t.id)} onToggle={toggleApprove} />
                    ))}
                  </div>
                </div>

                {/* Instagram-картинки */}
                <div>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-text-secondary)",
                    marginBottom: 8, letterSpacing: 0.5, display: "flex",
                    justifyContent: "space-between", alignItems: "center" }}>
                    <span>INSTAGRAM • {approved.size} зображень</span>
                    {allImagesReady && (
                      <button onClick={downloadAll}
                        style={{ fontSize: 10, fontWeight: 600, padding: "3px 10px",
                          background: "#1D4ED8", color: "#fff", border: "none",
                          borderRadius: 10, cursor: "pointer" }}>
                        ⬇ Всі PNG
                      </button>
                    )}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                    {topics.filter(t => approved.has(t.id)).map(t => (
                      <ImageCard key={t.id} topic={t}
                        imgUrl={images[t.id]}
                        loading={imgLoading.has(t.id) || (!images[t.id])} />
                    ))}
                    {approved.size === 0 && (
                      <div style={{ gridColumn: "1/-1", padding: "30px 0",
                        textAlign: "center", color: "var(--color-text-secondary)", fontSize: 11 }}>
                        Вибери теми — картинки зʼявляться тут
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button onClick={goToContent} disabled={approved.size === 0}
                  style={{ padding: "10px 22px", fontSize: 13, fontWeight: 600, border: "none", borderRadius: 8,
                    background: approved.size ? "#1D4ED8" : "var(--color-background-secondary)",
                    color: approved.size ? "#fff" : "var(--color-text-secondary)",
                    cursor: approved.size ? "pointer" : "default" }}>
                  Далі: Генерувати контент →
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── КРОК 1: Контент ── */}
      {step === 1 && (
        <div>
          <div style={{ display: "flex", gap: 14 }}>
            {/* Сайдбар */}
            <div style={{ width: 190, flexShrink: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-text-secondary)",
                marginBottom: 8, letterSpacing: 0.5 }}>ТЕМИ ({approvedTopics.length})</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                {approvedTopics.map(t => {
                  const meta = CATEGORY_META[t.category] || CATEGORY_META.tip;
                  const isGen = generatingIds.has(t.id);
                  const has   = !!content[t.id];
                  return (
                    <div key={t.id} onClick={() => setSelectedId(t.id)}
                      style={{ padding: "7px 9px", borderRadius: 8, cursor: "pointer",
                        background: selectedId === t.id ? `${meta.color}18` : "var(--color-background-secondary)",
                        border: `.5px solid ${selectedId === t.id ? meta.color : "var(--color-border-tertiary)"}` }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontSize: 15 }}>{t.emoji || meta.emoji}</span>
                        <span style={{ fontSize: 9, color: has ? "#10B981" : isGen ? meta.color : "var(--color-text-tertiary)" }}>
                          {isGen ? "⏳" : has ? "✓" : "—"}
                        </span>
                      </div>
                      <div style={{ fontSize: 10, fontWeight: 500, lineHeight: 1.3, marginTop: 3 }}>
                        {t.title.slice(0, 42)}{t.title.length > 42 ? "…" : ""}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Головна зона */}
            <div style={{ flex: 1, minWidth: 0 }}>
              {selectedTopic ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between",
                    alignItems: "flex-start", marginBottom: 12 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>
                        {selectedTopic.emoji} {selectedTopic.title}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>
                        {selectedTopic.hook}
                      </div>
                    </div>
                    <button onClick={() => generateContent(selectedTopic)}
                      disabled={generatingIds.has(selectedTopic.id)}
                      style={{ padding: "5px 12px", fontSize: 10, fontWeight: 600,
                        background: "var(--color-background-secondary)",
                        border: ".5px solid var(--color-border-secondary)",
                        borderRadius: 6, cursor: "pointer", flexShrink: 0 }}>
                      {generatingIds.has(selectedTopic.id) ? "Генерую..." : content[selectedTopic.id] ? "↺ Ре-генерувати" : "Згенерувати ↗"}
                    </button>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 12 }}>
                    {/* Мініатюра */}
                    <div>
                      <div style={{ fontSize: 9, fontWeight: 600, color: "var(--color-text-secondary)",
                        marginBottom: 6, letterSpacing: 0.5 }}>INSTAGRAM</div>
                      <ImageCard topic={selectedTopic}
                        imgUrl={images[selectedTopic.id]}
                        loading={imgLoading.has(selectedTopic.id) || !images[selectedTopic.id]} />
                    </div>

                    {/* Тексти */}
                    <div>
                      <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}>
                        {Object.entries(PLATFORMS).map(([key, p]) => (
                          <button key={key} onClick={() => setPlatform(key)}
                            style={{ padding: "3px 9px", fontSize: 10, fontWeight: 500,
                              background: platform === key ? "#1D4ED8" : "var(--color-background-secondary)",
                              color: platform === key ? "#fff" : "var(--color-text-secondary)",
                              border: `.5px solid ${platform === key ? "#1D4ED8" : "var(--color-border-tertiary)"}`,
                              borderRadius: 5, cursor: "pointer" }}>
                            {p.icon} {p.name}
                          </button>
                        ))}
                      </div>
                      <div style={{ maxHeight: 280, overflow: "auto" }}>
                        {generatingIds.has(selectedTopic.id) ? (
                          <div style={{ textAlign: "center", padding: "30px 0",
                            color: "var(--color-text-secondary)", fontSize: 12 }}>
                            Генерую контент для всіх платформ...
                          </div>
                        ) : (
                          <PlatformContent content={content[selectedTopic.id]} platform={platform} />
                        )}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ textAlign: "center", padding: "50px 0",
                  color: "var(--color-text-secondary)", fontSize: 12 }}>
                  Оберіть тему зліва
                </div>
              )}
            </div>
          </div>

          {error && <div style={{ background:"var(--color-background-danger)",
            color:"var(--color-text-danger)", padding:"8px 12px",
            borderRadius:8, fontSize:11, marginTop:10 }}>{error}</div>}

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
            <button onClick={() => setStep(2)}
              style={{ padding: "9px 22px", fontSize: 13, fontWeight: 600,
                background: "#1D4ED8", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer" }}>
              Далі: Календар →
            </button>
          </div>
        </div>
      )}

      {/* ── КРОК 2: Календар ── */}
      {step === 2 && (
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Контент-план тижня</div>
          <div style={{ fontSize: 11, color: "var(--color-text-secondary)", marginBottom: 14 }}>
            {approvedTopics.length} тем · {approvedTopics.reduce((s,t) => s + (t.platforms||[]).length, 0)} публікацій
          </div>

          {/* Instagram-грід у календарі */}
          {approvedTopics.some(t => images[t.id]) && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-text-secondary)",
                marginBottom: 8, letterSpacing: 0.5, display: "flex",
                justifyContent: "space-between", alignItems: "center" }}>
                <span>INSTAGRAM — {approvedTopics.filter(t=>images[t.id]).length} зображень</span>
                <button onClick={downloadAll}
                  style={{ fontSize: 10, fontWeight: 600, padding: "3px 12px",
                    background: "#1D4ED8", color: "#fff", border: "none",
                    borderRadius: 10, cursor: "pointer" }}>⬇ Скачати всі PNG</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
                {approvedTopics.map(t => (
                  <ImageCard key={t.id} topic={t}
                    imgUrl={images[t.id]}
                    loading={imgLoading.has(t.id)} />
                ))}
              </div>
            </div>
          )}

          {/* Тижневий розклад */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6, marginBottom: 16 }}>
            {WEEK_DAYS.map((day, di) => {
              const topicForDay = approvedTopics[di];
              const meta = topicForDay ? (CATEGORY_META[topicForDay.category] || CATEGORY_META.tip) : null;
              return (
                <div key={day}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-text-secondary)",
                    textAlign: "center", marginBottom: 5 }}>{day}</div>
                  {topicForDay ? (
                    <div style={{ background: `${meta.color}15`,
                      border: `.5px solid ${meta.color}55`,
                      borderRadius: 8, padding: "6px 7px", fontSize: 9 }}>
                      <div style={{ color: meta.color, fontWeight: 700, marginBottom: 3 }}>
                        {topicForDay.emoji}
                      </div>
                      <div style={{ color: "var(--color-text-primary)", lineHeight: 1.3, marginBottom: 5 }}>
                        {topicForDay.title.slice(0,28)}…
                      </div>
                      {(topicForDay.platforms||[]).map(p => (
                        <div key={p} style={{ color: "var(--color-text-secondary)", marginBottom: 1 }}>
                          {PLATFORMS[p]?.icon} {POST_TIMES[p]}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ minHeight: 60, background: "var(--color-background-secondary)",
                      borderRadius: 8, border: ".5px dashed var(--color-border-tertiary)" }} />
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <button onClick={() => setStep(0)}
              style={{ padding: "8px 14px", fontSize: 12,
                background: "var(--color-background-secondary)",
                border: ".5px solid var(--color-border-secondary)",
                borderRadius: 8, cursor: "pointer" }}>← Новий тиждень</button>
            <button onClick={() => {
              const json = JSON.stringify(
                approvedTopics.map(t => ({
                  title: t.title, category: t.category,
                  platforms: t.platforms, hook: t.hook,
                  content: content[t.id] || null
                })), null, 2);
              navigator.clipboard?.writeText(json);
              alert("JSON скопійовано для Make / Notion!");
            }}
              style={{ padding: "8px 16px", fontSize: 12, fontWeight: 600,
                background: "#1D4ED8", color: "#fff", border: "none",
                borderRadius: 8, cursor: "pointer" }}>
              Копіювати JSON для Make ↗
            </button>
          </div>
        </div>
      )}

      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
