import { useState, useEffect, useCallback } from "react";

// ── Scoring ──────────────────────────────────────────────────────────────────
function calcPoints(pred, result) {
  if (!pred || pred.home === "" || pred.away === "" || !result) return null;
  const ph = parseInt(pred.home), pa = parseInt(pred.away);
  const rh = result.home, ra = result.away;
  if (isNaN(ph) || isNaN(pa)) return null;
  if (ph === rh && pa === ra) return 5;
  const pr = ph > pa ? "H" : ph < pa ? "A" : "D";
  const ar = rh > ra ? "H" : rh < ra ? "A" : "D";
  const correct = pr === ar;
  if (correct && pr === "D") return 4;
  if (correct && (ph === rh || pa === ra)) return 4;
  if (correct) return 3;
  if (ph === rh || pa === ra) return 1;
  return 0;
}

const PT_COLOR = { 5:"#00d4aa", 4:"#4da6ff", 3:"#ffd166", 1:"#ff9f43", 0:"#ff6b6b" };
const PT_LABEL = { 5:"Perfect! ⚽", 4:"Close! ✓", 3:"Result ✓", 1:"1 Goal ✓", 0:"Miss ✗" };
const DEFAULT_PLAYERS = ["Lloyd","Rachel","Dave","Ness","Haydn"];

function shortName(name) {
  const map = {
    "Arsenal FC":"Arsenal","Manchester City FC":"Man City","Liverpool FC":"Liverpool",
    "Chelsea FC":"Chelsea","Tottenham Hotspur FC":"Spurs","Everton FC":"Everton",
    "Manchester United FC":"Man Utd","Newcastle United FC":"Newcastle",
    "Aston Villa FC":"Aston Villa","Brighton & Hove Albion FC":"Brighton",
    "Wolverhampton Wanderers FC":"Wolves","West Ham United FC":"West Ham",
    "Fulham FC":"Fulham","Brentford FC":"Brentford","Crystal Palace FC":"Crystal Palace",
    "AFC Bournemouth":"Bournemouth","Nottingham Forest FC":"Nott'm Forest",
    "Burnley FC":"Burnley","Luton Town FC":"Luton","Sheffield United FC":"Sheff Utd",
    "Leicester City FC":"Leicester","Ipswich Town FC":"Ipswich",
    "Southampton FC":"Southampton","Sunderland AFC":"Sunderland","Leeds United FC":"Leeds",
    "Arsenal":"Arsenal","Manchester City":"Man City","Liverpool":"Liverpool",
    "Chelsea":"Chelsea","Tottenham Hotspur":"Spurs","Everton":"Everton",
    "Manchester United":"Man Utd","Newcastle United":"Newcastle",
    "Aston Villa":"Aston Villa","Brighton & Hove Albion":"Brighton",
    "Wolverhampton Wanderers":"Wolves","West Ham United":"West Ham",
    "Fulham":"Fulham","Brentford":"Brentford","Crystal Palace":"Crystal Palace",
    "Bournemouth":"Bournemouth","Nottingham Forest":"Nott'm Forest",
    "Burnley":"Burnley","Leeds United":"Leeds","Sunderland":"Sunderland",
  };
  return map[name] || name;
}

async function fetchLiveFixtures() {
  const today = new Date().toISOString().split("T")[0];
  const prompt = `Today is ${today}. Use web search to find the current Premier League 2025/26 season fixtures and results. Find the current gameweek number, the previous gameweek results, and the next 2 upcoming gameweeks of fixtures.

Return ONLY valid JSON (no markdown fences, no explanation) in this exact shape:
{
  "currentMatchday": <number>,
  "gameweeks": {
    "GW<N>": [
      {
        "id": <unique integer based on matchday*100+match_index>,
        "matchday": <number>,
        "home": "<full team name>",
        "away": "<full team name>",
        "status": "final" or "scheduled",
        "utcDate": "<ISO date string>",
        "result": null or { "home": <goals int>, "away": <goals int> }
      }
    ]
  }
}

Include 3-4 gameweeks: the most recently completed one (with results), current/in-progress one, and 1-2 upcoming ones.
For finished matches include the actual score. For future matches result is null.
Use these exact team name formats: Arsenal FC, Manchester City FC, Liverpool FC, Chelsea FC, Tottenham Hotspur FC, Everton FC, Manchester United FC, Newcastle United FC, Aston Villa FC, Brighton & Hove Albion FC, Wolverhampton Wanderers FC, West Ham United FC, Fulham FC, Brentford FC, Crystal Palace FC, AFC Bournemouth, Nottingham Forest FC, Burnley FC, Leicester City FC, Ipswich Town FC, Southampton FC, Sunderland AFC, Leeds United FC.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = await res.json();
  const text = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("");
  const clean = text.replace(/```json|```/g, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON");
  return JSON.parse(clean.slice(start, end + 1));
}

export default function App() {
  const [players, setPlayers] = useState(DEFAULT_PLAYERS);
  const [newPlayer, setNewPlayer] = useState("");
  const [predictions, setPredictions] = useState({});
  const [manualResults, setManualResults] = useState({});
  const [view, setView] = useState("predict");
  const [activePlayer, setActivePlayer] = useState("Lloyd");
  const [activeGW, setActiveGW] = useState(null);
  const [gameweeks, setGameweeks] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [editName, setEditName] = useState("");
  const [lastFetched, setLastFetched] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const p = localStorage.getItem("players_v2");
        if (p) setPlayers(JSON.parse(p));
        const pred = localStorage.getItem("predictions_v2");
        if (pred) setPredictions(JSON.parse(pred));
        const mr = localStorage.getItem("manualResults_v2");
        if (mr) setManualResults(JSON.parse(mr));
        const lf = localStorage.getItem("lastFetched_v2");
        const gw = localStorage.getItem("gameweeks_v2");
        if (gw && lf) {
          const fetched = new Date(JSON.parse(lf));
          const ageHours = (Date.now() - fetched) / 3600000;
          if (ageHours < 3) {
            const parsed = JSON.parse(gw);
            setGameweeks(parsed.gameweeks);
            setActiveGW(Object.keys(parsed.gameweeks)[0]);
            setLastFetched(fetched);
            setLoading(false);
            return;
          }
        }
      } catch {}
      loadFixtures();
    })();
  }, []);

  const loadFixtures = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchLiveFixtures();
      setGameweeks(data.gameweeks);
      const gws = Object.keys(data.gameweeks);
      setActiveGW(gws[Math.min(1, gws.length - 1)]);
      const now = new Date();
      setLastFetched(now);
      localStorage.setItem("gameweeks_v2", JSON.stringify(data));
      localStorage.setItem("lastFetched_v2", JSON.stringify(now.toISOString()));
    } catch (e) {
      setLoadError("Couldn't load live fixtures. Showing cached data.");
    }
    setLoading(false);
  }, []);

  const save = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} };

  const updatePred = (player, matchId, side, val) => {
    const next = { ...predictions, [player]: { ...(predictions[player]||{}), [matchId]: { ...(predictions[player]?.[matchId]||{}), [side]: val } } };
    setPredictions(next); save("predictions_v2", next);
  };

  const updateManualResult = (matchId, side, val) => {
    const next = { ...manualResults, [matchId]: { ...(manualResults[matchId]||{}), [side]: val } };
    setManualResults(next); save("manualResults_v2", next);
  };

  const addPlayer = () => {
    if (!newPlayer.trim() || players.includes(newPlayer.trim())) return;
    const next = [...players, newPlayer.trim()];
    setPlayers(next); save("players_v2", next); setNewPlayer("");
  };

  const removePlayer = (name) => {
    const next = players.filter(p => p !== name);
    setPlayers(next); save("players_v2", next);
    if (activePlayer === name) setActivePlayer(next[0] || "");
  };

  const saveEdit = () => {
    if (!editName.trim()) return;
    const next = players.map(p => p === editingPlayer ? editName.trim() : p);
    const nextPred = {};
    Object.keys(predictions).forEach(k => { nextPred[k===editingPlayer?editName.trim():k] = predictions[k]; });
    setPlayers(next); setPredictions(nextPred);
    save("players_v2", next); save("predictions_v2", nextPred);
    if (activePlayer === editingPlayer) setActivePlayer(editName.trim());
    setEditingPlayer(null);
  };

  const getResult = (match) => {
    if (match.result) return match.result;
    const m = manualResults[match.id];
    if (m?.home !== undefined && m?.away !== undefined && m.home !== "" && m.away !== "")
      return { home: parseInt(m.home), away: parseInt(m.away) };
    return null;
  };

  const gwPoints = (player, gw) => {
    if (!gameweeks[gw]) return 0;
    return gameweeks[gw].reduce((sum, m) => {
      const pts = calcPoints(predictions[player]?.[m.id], getResult(m));
      return sum + (pts ?? 0);
    }, 0);
  };

  const totalPoints = (player) => Object.keys(gameweeks).reduce((s, gw) => s + gwPoints(player, gw), 0);
  const leaderboard = players.map(p => ({ name: p, total: totalPoints(p) })).sort((a, b) => b.total - a.total);
  const matches = activeGW ? (gameweeks[activeGW] || []) : [];
  const gwKeys = Object.keys(gameweeks);

  return (
    <div style={{ minHeight:"100vh", background:"#080c18", color:"#e8eaf6", fontFamily:"'Barlow Condensed',sans-serif" }}>
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;600;700;800;900&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet" />
      <style>{`
        *{box-sizing:border-box;margin:0;padding:0}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#080c18}::-webkit-scrollbar-thumb{background:#2a2f4a;border-radius:2px}
        input[type=number]{-moz-appearance:textfield}input[type=number]::-webkit-outer-spin-button,input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none}
        .s-in{background:#131828;border:2px solid #252a42;border-radius:8px;color:#fff;font-size:22px;font-family:'Barlow Condensed',sans-serif;font-weight:800;width:50px;height:50px;text-align:center;outline:none;transition:border-color .2s}
        .s-in:focus{border-color:#4da6ff}
        .s-in:disabled{opacity:0.4;cursor:not-allowed}
        .r-in{background:#131828;border:2px solid #1e3a25;border-radius:8px;color:#00d4aa;font-size:22px;font-family:'Barlow Condensed',sans-serif;font-weight:800;width:50px;height:50px;text-align:center;outline:none}
        .r-in:focus{border-color:#00d4aa}
        .nav-btn{background:none;border:none;cursor:pointer;font-family:'Barlow Condensed',sans-serif;font-size:14px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:9px 16px;border-radius:8px;transition:all .2s}
        .gw-btn{background:none;border:2px solid #252a42;cursor:pointer;font-family:'Barlow Condensed',sans-serif;font-size:13px;font-weight:700;letter-spacing:1px;padding:7px 16px;border-radius:6px;transition:all .2s;color:#6870a0}
        .gw-btn.active{background:#4da6ff;border-color:#4da6ff;color:#fff}
        .ptab{background:none;border:none;cursor:pointer;font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;padding:8px 14px;border-radius:6px;color:#6870a0;white-space:nowrap;transition:all .2s}
        .ptab.active{background:#131828;color:#fff}
        .card{background:#0d1120;border:1px solid #1a1f36;border-radius:12px;padding:16px 18px;transition:border-color .2s}
        .card:hover{border-color:#252a42}
        .lb-row{background:#0d1120;border:1px solid #1a1f36;border-radius:10px;padding:12px 18px;display:flex;align-items:center;gap:14px;margin-bottom:8px;transition:transform .15s,border-color .2s}
        .lb-row:hover{transform:translateX(4px);border-color:#252a42}
        .txt-in{background:#131828;border:2px solid #252a42;border-radius:8px;color:#fff;font-size:14px;font-family:'Barlow',sans-serif;padding:8px 12px;outline:none}
        .txt-in:focus{border-color:#4da6ff}
        .badge{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;font-size:15px;font-weight:900;font-family:'Barlow Condensed',sans-serif}
        @keyframes spin{to{transform:rotate(360deg)}}
        .spin{animation:spin 1s linear infinite;display:inline-block}
        @keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        .fade{animation:fade .3s ease}
      `}</style>

      {/* Header */}
      <div style={{ background:"linear-gradient(135deg,#0c1428 0%,#160a28 100%)", borderBottom:"1px solid #1a1f36" }}>
        <div style={{ maxWidth:920, margin:"0 auto", padding:"0 16px" }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"16px 0 10px", flexWrap:"wrap", gap:10 }}>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              <div style={{ width:44, height:44, borderRadius:"50%", background:"linear-gradient(135deg,#38003c 0%,#00d4aa 100%)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0 }}>⚽</div>
              <div>
                <div style={{ fontSize:21, fontWeight:900, letterSpacing:1.5, textTransform:"uppercase", lineHeight:1 }}>Family Predictions</div>
                <div style={{ fontSize:11, color:"#6870a0", letterSpacing:2, textTransform:"uppercase", fontFamily:"Barlow", marginTop:2 }}>Premier League 2025/26</div>
              </div>
            </div>
            <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
              {[["predict","🎯 Predict"],["leaderboard","🏆 Table"],["results","📊 Results"]].map(([v,label]) => (
                <button key={v} className="nav-btn" onClick={() => setView(v)}
                  style={{ color:view===v?"#fff":"#6870a0", background:view===v?"#131828":"none" }}>{label}</button>
              ))}
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8, paddingBottom:8, overflowX:"auto" }}>
            {gwKeys.map(gw => (
              <button key={gw} className={`gw-btn ${activeGW===gw?"active":""}`} onClick={() => setActiveGW(gw)}>{gw}</button>
            ))}
            <button onClick={loadFixtures} disabled={loading}
              style={{ background:"none", border:"1px solid #252a42", borderRadius:6, color:"#6870a0", cursor:"pointer", padding:"7px 12px", fontSize:13, fontFamily:"Barlow Condensed", fontWeight:700, marginLeft:"auto", flexShrink:0, display:"flex", alignItems:"center", gap:6, opacity: loading?0.6:1 }}>
              <span className={loading?"spin":""}>↺</span>{loading?"Loading…":"Refresh"}
            </button>
          </div>
          {lastFetched && <div style={{ fontSize:11, color:"#2a3050", fontFamily:"Barlow", paddingBottom:8 }}>Updated: {lastFetched.toLocaleTimeString()}</div>}
        </div>
      </div>

      <div style={{ maxWidth:920, margin:"0 auto", padding:"20px 16px" }}>
        {loadError && (
          <div style={{ background:"#2a1010", border:"1px solid #ff6b6b44", borderRadius:8, padding:"10px 14px", color:"#ff9f9f", fontFamily:"Barlow", fontSize:14, marginBottom:16 }}>⚠️ {loadError}</div>
        )}

        {loading && !gwKeys.length ? (
          <div style={{ textAlign:"center", padding:"60px 20px", color:"#6870a0", fontFamily:"Barlow" }}>
            <div style={{ fontSize:42, marginBottom:16 }} className="spin">⚽</div>
            <div style={{ fontSize:18, fontWeight:600 }}>Fetching live Premier League fixtures…</div>
            <div style={{ fontSize:13, marginTop:6, color:"#3a4060" }}>This takes a few seconds</div>
          </div>
        ) : (
          <>
            {/* ── LEADERBOARD ── */}
            {view === "leaderboard" && (
              <div className="fade">
                <div style={{ fontSize:26, fontWeight:900, letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>🏆 Leaderboard</div>
                <div style={{ color:"#6870a0", fontFamily:"Barlow", fontSize:13, marginBottom:20 }}>Overall standings</div>
                {leaderboard.map((p,i) => (
                  <div key={p.name} className="lb-row">
                    <div style={{ fontSize:22, width:32, textAlign:"center", color:i===0?"#ffd700":i===1?"#c0c0c0":i===2?"#cd7f32":"#3a4060" }}>
                      {i===0?"🥇":i===1?"🥈":i===2?"🥉":i+1}
                    </div>
                    <div style={{ flex:1, fontSize:20, fontWeight:800, textTransform:"uppercase", letterSpacing:0.5 }}>{p.name}</div>
                    <div style={{ display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
                      {gwKeys.map(gw => (
                        <div key={gw} style={{ textAlign:"center", minWidth:38 }}>
                          <div style={{ fontSize:10, color:"#3a4060", letterSpacing:1, textTransform:"uppercase", fontFamily:"Barlow" }}>{gw}</div>
                          <div style={{ fontSize:17, fontWeight:800, color:"#4da6ff" }}>{gwPoints(p.name,gw)}</div>
                        </div>
                      ))}
                      <div style={{ background:"#131828", borderRadius:8, padding:"5px 12px", textAlign:"center", minWidth:54 }}>
                        <div style={{ fontSize:10, color:"#3a4060", textTransform:"uppercase", letterSpacing:1, fontFamily:"Barlow" }}>Total</div>
                        <div style={{ fontSize:24, fontWeight:900, color:i===0?"#ffd700":"#00d4aa" }}>{p.total}</div>
                      </div>
                    </div>
                  </div>
                ))}

                <div style={{ marginTop:32, background:"#0d1120", border:"1px solid #1a1f36", borderRadius:12, padding:18 }}>
                  <div style={{ fontSize:16, fontWeight:800, textTransform:"uppercase", letterSpacing:1, marginBottom:14 }}>👥 Players</div>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginBottom:14 }}>
                    {players.map(p => (
                      <div key={p} style={{ display:"flex", alignItems:"center", gap:6, background:"#131828", borderRadius:8, padding:"6px 10px" }}>
                        {editingPlayer===p ? (
                          <>
                            <input value={editName} onChange={e => setEditName(e.target.value)} onKeyDown={e => e.key==="Enter"&&saveEdit()}
                              style={{ background:"#0d1120", border:"1px solid #4da6ff", borderRadius:4, color:"#fff", fontFamily:"Barlow", fontSize:13, padding:"2px 6px", width:90, outline:"none" }} />
                            <button onClick={saveEdit} style={{ background:"#00d4aa", border:"none", borderRadius:4, color:"#000", fontSize:11, fontWeight:700, padding:"2px 7px", cursor:"pointer" }}>✓</button>
                            <button onClick={() => setEditingPlayer(null)} style={{ background:"none", border:"none", color:"#6870a0", cursor:"pointer", fontSize:13 }}>✕</button>
                          </>
                        ) : (
                          <>
                            <span style={{ fontWeight:700, fontSize:14 }}>{p}</span>
                            <button onClick={() => { setEditingPlayer(p); setEditName(p); }} style={{ background:"none", border:"none", color:"#4da6ff", cursor:"pointer", fontSize:12 }}>✏️</button>
                            <button onClick={() => removePlayer(p)} style={{ background:"none", border:"none", color:"#ff6b6b", cursor:"pointer", fontSize:12 }}>✕</button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  <div style={{ display:"flex", gap:8 }}>
                    <input className="txt-in" placeholder="Add player…" value={newPlayer} onChange={e => setNewPlayer(e.target.value)} onKeyDown={e => e.key==="Enter"&&addPlayer()} style={{ width:160 }} />
                    <button onClick={addPlayer} style={{ background:"#4da6ff", border:"none", borderRadius:8, color:"#fff", fontWeight:800, fontSize:14, padding:"8px 18px", cursor:"pointer", fontFamily:"Barlow Condensed", textTransform:"uppercase", letterSpacing:1 }}>Add</button>
                  </div>
                </div>

                <div style={{ marginTop:14, background:"#0d1120", border:"1px solid #1a1f36", borderRadius:12, padding:18 }}>
                  <div style={{ fontSize:16, fontWeight:800, textTransform:"uppercase", letterSpacing:1, marginBottom:12 }}>📋 Scoring</div>
                  <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:8 }}>
                    {[[5,"#00d4aa","Exact scoreline"],[4,"#4da6ff","Correct result + one score"],[4,"#4da6ff","Correct draw (wrong score)"],[3,"#ffd166","Correct result only"],[1,"#ff9f43","Wrong result, one team's goals right"],[0,"#ff6b6b","Completely wrong"]].map(([pts,col,label]) => (
                      <div key={label} style={{ display:"flex", alignItems:"center", gap:8, background:"#131828", borderRadius:8, padding:"8px 10px" }}>
                        <div style={{ width:30, height:30, borderRadius:6, background:col+"22", border:`2px solid ${col}`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, fontWeight:900, color:col, flexShrink:0 }}>{pts}</div>
                        <div style={{ fontSize:12, color:"#8890b8", fontFamily:"Barlow", lineHeight:1.3 }}>{label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── RESULTS ── */}
            {view === "results" && (
              <div className="fade">
                <div style={{ fontSize:26, fontWeight:900, letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>📊 {activeGW} Results</div>
                <div style={{ color:"#6870a0", fontFamily:"Barlow", fontSize:13, marginBottom:20 }}>Live results update automatically. Enter manually if a score isn't showing yet.</div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {matches.map(match => {
                    const apiResult = match.result;
                    const manEntry = manualResults[match.id] || {};
                    return (
                      <div key={match.id} className="card" style={{ display:"flex", alignItems:"center", gap:12 }}>
                        <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"flex-end" }}>
                          <span style={{ fontSize:15, fontWeight:800, textTransform:"uppercase", textAlign:"right", lineHeight:1.2 }}>{shortName(match.home)}</span>
                        </div>
                        {apiResult ? (
                          <div style={{ display:"flex", gap:6, alignItems:"center", background:"#00d4aa15", borderRadius:8, padding:"5px 12px", border:"1px solid #00d4aa33", flexShrink:0 }}>
                            <span style={{ fontSize:24, fontWeight:900, color:"#00d4aa" }}>{apiResult.home}</span>
                            <span style={{ color:"#2a3050" }}>–</span>
                            <span style={{ fontSize:24, fontWeight:900, color:"#00d4aa" }}>{apiResult.away}</span>
                            <span style={{ fontSize:10, color:"#00d4aa", letterSpacing:1, fontFamily:"Barlow" }}>✓</span>
                          </div>
                        ) : (
                          <div style={{ display:"flex", gap:6, alignItems:"center", flexShrink:0 }}>
                            <input type="number" min="0" max="20" className="r-in" value={manEntry.home??""} onChange={e => updateManualResult(match.id,"home",e.target.value)} placeholder="–" />
                            <span style={{ color:"#2a3050", fontWeight:700, fontSize:20 }}>–</span>
                            <input type="number" min="0" max="20" className="r-in" value={manEntry.away??""} onChange={e => updateManualResult(match.id,"away",e.target.value)} placeholder="–" />
                          </div>
                        )}
                        <div style={{ flex:1, display:"flex", alignItems:"center" }}>
                          <span style={{ fontSize:15, fontWeight:800, textTransform:"uppercase", lineHeight:1.2 }}>{shortName(match.away)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── PREDICT ── */}
            {view === "predict" && (
              <div className="fade">
                <div style={{ fontSize:26, fontWeight:900, letterSpacing:2, textTransform:"uppercase", marginBottom:10 }}>🎯 {activeGW} Predictions</div>
                <div style={{ display:"flex", gap:4, overflowX:"auto", marginBottom:14, paddingBottom:2 }}>
                  {players.map(p => (
                    <button key={p} className={`ptab ${activePlayer===p?"active":""}`} onClick={() => setActivePlayer(p)}>{p}</button>
                  ))}
                </div>
                <div style={{ display:"flex", gap:8, marginBottom:18, flexWrap:"wrap" }}>
                  {players.map(p => {
                    const gpts = gwPoints(p, activeGW);
                    const tpts = totalPoints(p);
                    return (
                      <div key={p} onClick={() => setActivePlayer(p)}
                        style={{ background:activePlayer===p?"#131828":"#0d1120", border:`1px solid ${activePlayer===p?"#4da6ff":"#1a1f36"}`, borderRadius:10, padding:"8px 12px", cursor:"pointer", transition:"all .2s", minWidth:78 }}>
                        <div style={{ fontSize:11, color:"#3a4060", textTransform:"uppercase", letterSpacing:1, fontFamily:"Barlow" }}>{p}</div>
                        <div style={{ display:"flex", gap:5, alignItems:"baseline" }}>
                          <span style={{ fontSize:20, fontWeight:900, color:activePlayer===p?"#4da6ff":"#fff" }}>{gpts}</span>
                          <span style={{ fontSize:10, color:"#3a4060", fontFamily:"Barlow" }}>pts</span>
                        </div>
                        <div style={{ fontSize:10, color:"#2a3050", fontFamily:"Barlow" }}>Tot: {tpts}</div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {matches.map(match => {
                    const result = getResult(match);
                    const pred = predictions[activePlayer]?.[match.id];
                    const pts = calcPoints(pred, result);
                    const col = pts !== null ? PT_COLOR[pts] : null;
                    const locked = match.status === "final" || !!match.result;
                    return (
                      <div key={match.id} className="card" style={{ borderColor:col?col+"55":"#1a1f36", position:"relative" }}>
                        {pts !== null && (
                          <div style={{ position:"absolute", top:10, right:12, display:"flex", alignItems:"center", gap:6 }}>
                            <span style={{ fontSize:11, color:col, fontFamily:"Barlow", letterSpacing:1 }}>{PT_LABEL[pts]}</span>
                            <div className="badge" style={{ background:col+"22", color:col, border:`2px solid ${col}` }}>{pts}</div>
                          </div>
                        )}
                        {locked && !pts && pts !== 0 && (
                          <div style={{ position:"absolute", top:12, right:12, fontSize:11, color:"#3a4060", fontFamily:"Barlow" }}>🔒 Locked</div>
                        )}
                        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                          <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"flex-end" }}>
                            <span style={{ fontSize:14, fontWeight:800, textTransform:"uppercase", textAlign:"right", lineHeight:1.2, paddingRight:6 }}>{shortName(match.home)}</span>
                          </div>
                          <div style={{ display:"flex", gap:5, alignItems:"center", flexShrink:0 }}>
                            <input type="number" min="0" max="20" className="s-in"
                              value={pred?.home??""} onChange={e => updatePred(activePlayer,match.id,"home",e.target.value)}
                              placeholder="–" disabled={locked}
                              style={{ borderColor:col?col+"99":undefined }} />
                            <span style={{ color:"#252a42", fontWeight:700, fontSize:18 }}>–</span>
                            <input type="number" min="0" max="20" className="s-in"
                              value={pred?.away??""} onChange={e => updatePred(activePlayer,match.id,"away",e.target.value)}
                              placeholder="–" disabled={locked}
                              style={{ borderColor:col?col+"99":undefined }} />
                          </div>
                          <div style={{ flex:1, display:"flex", alignItems:"center" }}>
                            <span style={{ fontSize:14, fontWeight:800, textTransform:"uppercase", lineHeight:1.2, paddingLeft:6 }}>{shortName(match.away)}</span>
                          </div>
                        </div>
                        {result ? (
                          <div style={{ marginTop:8, textAlign:"center" }}>
                            <span style={{ fontSize:11, color:"#3a4060", fontFamily:"Barlow", letterSpacing:1, textTransform:"uppercase", marginRight:6 }}>Result:</span>
                            <span style={{ fontSize:14, fontWeight:800, color:"#00d4aa" }}>{result.home} – {result.away}</span>
                          </div>
                        ) : (
                          <div style={{ marginTop:8, fontSize:11, color:"#2a3050", fontFamily:"Barlow", textAlign:"center" }}>
                            {new Date(match.utcDate).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
