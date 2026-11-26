import { useEffect, useMemo, useState } from "react";
import {
  Activity, CalendarDays, Check, ChevronRight, CircleHelp, ClipboardList,
  Copy, Crown, Flag, LayoutDashboard, Link2, Menu, Plus, Settings2,
  Share2, Shield, Trophy, Users, X
} from "lucide-react";
import { supabaseConfigured, testSupabaseConnection } from "./supabase";

type Team = { id: number; name: string; p1: string; p2: string };
type Match = { id: number; round: number; a: number; b: number; court: number | null; status: "queued" | "live" | "completed"; scoreA?: number; scoreB?: number };

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1, name: `Team ${alphabet[i] ?? `T${i + 1}`}`, p1: "", p2: ""
  }));
}

// Circle-method round robin generator. A null opponent represents a bye.
function makeRoundRobin(teams: Team[]): Match[] {
  const list: (number | null)[] = teams.map(t => t.id);
  if (list.length % 2) list.push(null);
  const n = list.length;
  const rounds = n - 1;
  const result: Match[] = [];
  let id = 1;
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = list[i], b = list[n - 1 - i];
      if (a !== null && b !== null) result.push({ id: id++, round: r + 1, a, b, court: null, status: "queued" });
    }
    const fixed = list[0];
    const rest = list.slice(1);
    rest.unshift(rest.pop()!);
    list.splice(0, list.length, fixed!, ...rest);
  }
  return result;
}

function scheduleMatches(matches: Match[], courts: number): Match[] {
  const result: Match[] = matches.map(m => ({ ...m, court: null, status: "queued" as const }));
  const busy = new Set<number>();
  let court = 1;
  // Assign only the first simultaneous batch. Remaining fixtures stay queued.
  for (const match of result) {
    if (court > courts) break;
    if (!busy.has(match.a) && !busy.has(match.b)) {
      match.court = court;
      match.status = "live";
      busy.add(match.a);
      busy.add(match.b);
      court++;
    }
  }
  return result;
}

export default function App() {
  const [teamsCount, setTeamsCount] = useState(8);
  const [courtsCount, setCourtsCount] = useState(2);
  const [gamesToWin, setGamesToWin] = useState(4);
  const [tournamentName, setTournamentName] = useState("Friday Padel League");
  const [teams, setTeams] = useState<Team[]>(makeTeams(8));
  const [matches, setMatches] = useState<Match[]>(() => scheduleMatches(makeRoundRobin(makeTeams(8)), 2));
  const [created, setCreated] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<"checking" | "connected" | "error" | "missing">(supabaseConfigured ? "checking" : "missing");
  const [connectionMessage, setConnectionMessage] = useState("");

  useEffect(() => {
    if (!supabaseConfigured) return;
    let cancelled = false;
    testSupabaseConnection()
      .then(() => { if (!cancelled) { setConnectionStatus("connected"); setConnectionMessage("Supabase connection successful. The next step is enabling real data persistence."); } })
      .catch((error: unknown) => { if (!cancelled) { setConnectionStatus("error"); setConnectionMessage(error instanceof Error ? error.message : "Could not connect to Supabase."); } });
    return () => { cancelled = true; };
  }, []);

  const completed = matches.filter(m => m.status === "completed").length;
  const leaderboard = useMemo(() => teams.map(t => {
    const played = matches.filter(m => m.status === "completed" && (m.a === t.id || m.b === t.id));
    const wins = played.filter(m => (m.a === t.id ? m.scoreA! > m.scoreB! : m.scoreB! > m.scoreA!)).length;
    const gamesWon = played.reduce((sum, m) => sum + (m.a === t.id ? m.scoreA! : m.scoreB!), 0);
    const gamesLost = played.reduce((sum, m) => sum + (m.a === t.id ? m.scoreB! : m.scoreA!), 0);
    return { ...t, played: played.length, wins, losses: played.length - wins, points: wins, gamesWon, gamesLost, diff: gamesWon - gamesLost };
  }).sort((a, b) => b.points - a.points || b.diff - a.diff || b.gamesWon - a.gamesWon), [teams, matches]);

  function updateTeam(id: number, key: "name" | "p1" | "p2", value: string) {
    setTeams(old => old.map(t => t.id === id ? { ...t, [key]: value } : t));
  }

  function regenerate() {
    const nextTeams = makeTeams(teamsCount);
    const nextMatches = scheduleMatches(makeRoundRobin(nextTeams), courtsCount);
    setTeams(nextTeams);
    setMatches(nextMatches);
    setCreated(true);
    setActiveTab("overview");
  }

  function recordResult(matchId: number, scoreA: number, scoreB: number) {
    if (!Number.isInteger(scoreA) || !Number.isInteger(scoreB) || scoreA < 0 || scoreB < 0) return;
    if (Math.max(scoreA, scoreB) !== gamesToWin || scoreA === scoreB) {
      alert(`A valid result must have one team reach exactly ${gamesToWin} games.`);
      return;
    }
    setMatches(old => {
      const updated = old.map(m => m.id === matchId ? { ...m, status: "completed" as const, scoreA, scoreB, court: null } : m);
      const queued = updated.filter(m => m.status === "queued");
      const busyTeams = new Set(updated.filter(m => m.status === "live").flatMap(m => [m.a, m.b]));
      const freeCourts = Array.from({ length: courtsCount }, (_, i) => i + 1)
        .filter(c => !updated.some(m => m.status === "live" && m.court === c));
      let next = [...updated];
      for (const c of freeCourts) {
        const candidate = queued.find(m => !busyTeams.has(m.a) && !busyTeams.has(m.b));
        if (!candidate) break;
        next = next.map(m => m.id === candidate.id ? { ...m, status: "live" as const, court: c } : m);
        busyTeams.add(candidate.a); busyTeams.add(candidate.b);
        queued.splice(queued.findIndex(m => m.id === candidate.id), 1);
      }
      return next;
    });
  }

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const liveMatches = matches.filter(m => m.status === "live");
  const nextMatches = matches.filter(m => m.status === "queued").slice(0, 4);
  const progress = matches.length ? Math.round(completed / matches.length * 100) : 0;

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Activity size={20}/></span><span>PADEL<span className="brand-light">LEAGUE</span></span></a>
        <nav className={menuOpen ? "nav open" : "nav"}>
          <button className={activeTab === "overview" ? "nav-link active" : "nav-link"} onClick={() => {setActiveTab("overview");setMenuOpen(false)}}><LayoutDashboard size={16}/> Overview</button>
          <button className={activeTab === "teams" ? "nav-link active" : "nav-link"} onClick={() => {setActiveTab("teams");setMenuOpen(false)}}><Users size={16}/> Teams</button>
          <button className={activeTab === "matches" ? "nav-link active" : "nav-link"} onClick={() => {setActiveTab("matches");setMenuOpen(false)}}><CalendarDays size={16}/> Matches</button>
          <button className={activeTab === "standings" ? "nav-link active" : "nav-link"} onClick={() => {setActiveTab("standings");setMenuOpen(false)}}><Trophy size={16}/> Standings</button>
        </nav>
        <div className="top-actions"><span className="status-pill"><i/> {created ? "TOURNAMENT READY" : "SETUP MODE"}</span><button className="icon-button mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X/> : <Menu/>}</button><button className="share-button" onClick={copyLink}><Share2 size={15}/>{copied ? "Copied" : "Share"}</button></div>
      </header>

      <main>
        <section className="hero" style={{backgroundImage: `linear-gradient(90deg,rgba(8,20,29,.25),rgba(8,20,29,.03)), url("${import.meta.env.BASE_URL}images/padel-hero.png")`}}>
          <div className="hero-content">
            <div className="eyebrow"><span/> THE COURT IS YOURS</div>
            <h1>PLAY TOGETHER.<br/><em>RISE TOGETHER.</em></h1>
            <p>Bring your crew, build your league, and let every match count.</p>
            <div className="hero-buttons"><button className="primary-button" onClick={() => document.getElementById("setup")?.scrollIntoView({behavior:"smooth"})}><Plus size={17}/> Create tournament</button><button className="ghost-button" onClick={() => setActiveTab("standings")}>View leaderboard <ChevronRight size={16}/></button></div>
          </div>
          <div className="hero-foot"><span><Shield size={14}/> ROUND ROBIN FORMAT</span><span><Flag size={14}/> EVERY POINT COUNTS</span><span><Users size={14}/> DOUBLES LEAGUE</span></div>
        </section>

        <section className="content-wrap">
          <div className="section-heading"><div><div className="eyebrow dark">TOURNAMENT CONTROL</div><h2>{tournamentName}</h2><p>Everything you need to keep the competition moving.</p></div><div className="heading-actions"><span className="live-tag"><i/> {created ? "READY TO PLAY" : "NOT STARTED"}</span><button className="outline-button" onClick={copyLink}><Link2 size={15}/> Copy link</button></div></div>

          <div className="stats-grid">
            <Stat icon={<Users/>} label="TEAMS" value={String(teams.length).padStart(2,"0")} note="Doubles teams"/>
            <Stat icon={<Flag/>} label="COURTS" value={String(courtsCount).padStart(2,"0")} note="Available courts"/>
            <Stat icon={<ClipboardList/>} label="TOTAL MATCHES" value={String(matches.length).padStart(2,"0")} note="Round robin"/>
            <Stat icon={<Check/>} label="COMPLETED" value={`${completed}/${matches.length}`} note={`${progress}% tournament progress`}/>
          </div>

          {activeTab === "overview" && <div className="main-grid">
            <div className="panel courts-panel"><div className="panel-title"><div><span className="panel-kicker">ON THE COURT</span><h3>Live courts</h3></div><span className="count-badge">{liveMatches.length} ACTIVE</span></div>
              {liveMatches.length ? <div className="court-grid">{liveMatches.map(m => <MatchCard key={m.id} match={m} teams={teams} gamesToWin={gamesToWin} onResult={recordResult}/>)}</div> : <div className="empty-state"><div className="empty-icon"><Activity/></div><b>Courts are waiting</b><span>Create your tournament to start assigning matches.</span></div>}
              <div className="subsection-title"><span>NEXT UP</span><span>{nextMatches.length} QUEUED</span></div>
              {nextMatches.length ? nextMatches.map(m => <div className="next-row" key={m.id}><span className="match-number">#{String(m.id).padStart(2,"0")}</span><b>{teams.find(t=>t.id===m.a)?.name}</b><span className="vs">VS</span><b>{teams.find(t=>t.id===m.b)?.name}</b><span className="round-label">ROUND {m.round}</span></div>) : <div className="small-empty">No upcoming matches.</div>}
            </div>
            <div className="panel setup-panel" id="setup"><div className="panel-title"><div><span className="panel-kicker">QUICK SETUP</span><h3>Tournament settings</h3></div><Settings2 size={19}/></div>
              <label className="field-label">TOURNAMENT NAME</label><input className="text-input" value={tournamentName} onChange={e=>setTournamentName(e.target.value)} />
              <div className="field-grid"><div><label className="field-label">NUMBER OF TEAMS</label><input className="text-input" type="number" min="2" max="100" value={teamsCount} onChange={e=>setTeamsCount(Math.max(2,Math.min(100,Number(e.target.value)||2)))}/></div><div><label className="field-label">NUMBER OF COURTS</label><input className="text-input" type="number" min="1" max="12" value={courtsCount} onChange={e=>setCourtsCount(Math.max(1,Math.min(12,Number(e.target.value)||1)))}/></div></div>
              <label className="field-label">GAMES TO WIN</label><div className="stepper"><button onClick={()=>setGamesToWin(Math.max(1,gamesToWin-1))}>−</button><strong>{gamesToWin} <small>GAMES</small></strong><button onClick={()=>setGamesToWin(gamesToWin+1)}>+</button></div>
              <div className="setup-summary"><span>Round robin matches</span><b>{teamsCount*(teamsCount-1)/2}</b></div>
              <button className="primary-button full" onClick={regenerate}><Plus size={17}/>{created ? "Regenerate tournament" : "Generate tournament"}</button>
              <p className="hint"><CircleHelp size={13}/> Generating a new fixture replaces the current preview.</p>
              {connectionStatus === "checking" && <div className="connect-note"><span className="connect-dot"/> Checking Supabase connection…</div>}
              {connectionStatus === "connected" && <div className="connect-note"><span className="connect-dot"/> Connected to Supabase. {connectionMessage}</div>}
              {connectionStatus === "error" && <div className="connect-note"><span className="connect-dot"/> Supabase connection error: {connectionMessage}</div>}
              {connectionStatus === "missing" && <div className="connect-note"><span className="connect-dot"/> Supabase is not configured. This preview currently runs in your browser.</div>}
            </div>
          </div>}

          {activeTab === "teams" && <div className="panel"><div className="panel-title"><div><span className="panel-kicker">SQUAD ROSTER</span><h3>Manage teams</h3></div><span className="count-badge">{teams.length} TEAMS</span></div><div className="team-grid">{teams.map(t=><div className="team-card" key={t.id}><div className="team-card-head"><span className="team-avatar">{alphabet[t.id-1] ?? t.id}</span><b>{t.name}</b></div><label className="field-label">TEAM NAME</label><input className="text-input" value={t.name} onChange={e=>updateTeam(t.id,"name",e.target.value)}/><label className="field-label">PLAYER 1</label><input className="text-input" placeholder="Enter player name" value={t.p1} onChange={e=>updateTeam(t.id,"p1",e.target.value)}/><label className="field-label">PLAYER 2</label><input className="text-input" placeholder="Enter player name" value={t.p2} onChange={e=>updateTeam(t.id,"p2",e.target.value)}/></div>)}</div></div>}

          {activeTab === "matches" && <div className="panel"><div className="panel-title"><div><span className="panel-kicker">FULL FIXTURE</span><h3>Match schedule</h3></div><span className="count-badge">{matches.length} MATCHES</span></div><div className="table-wrap"><table><thead><tr><th>MATCH</th><th>ROUND</th><th>TEAM 1</th><th>VS</th><th>TEAM 2</th><th>COURT</th><th>STATUS</th><th>RESULT</th></tr></thead><tbody>{matches.map(m=><tr key={m.id}><td>#{String(m.id).padStart(2,"0")}</td><td>{m.round}</td><td>{teams.find(t=>t.id===m.a)?.name}</td><td className="vs">VS</td><td>{teams.find(t=>t.id===m.b)?.name}</td><td>{m.court ?? "—"}</td><td><span className={`match-status ${m.status}`}>{m.status}</span></td><td>{m.status==="completed" ? `${m.scoreA} - ${m.scoreB}` : "—"}</td></tr>)}</tbody></table></div></div>}

          {activeTab === "standings" && <div className="panel"><div className="panel-title"><div><span className="panel-kicker">THE RACE FOR FIRST</span><h3>League standings</h3></div><Trophy className="trophy-icon"/></div><div className="table-wrap"><table><thead><tr><th>POS</th><th>TEAM</th><th>PLAYED</th><th>W</th><th>L</th><th>POINTS</th><th>GAMES +/-</th></tr></thead><tbody>{leaderboard.map((t,i)=><tr key={t.id}><td>{i===0?<Crown className="rank-crown"/>:String(i+1).padStart(2,"0")}</td><td><b>{t.name}</b><small className="player-sub">{t.p1 || "Player 1"} & {t.p2 || "Player 2"}</small></td><td>{t.played}</td><td>{t.wins}</td><td>{t.losses}</td><td><b className="points">{t.points}</b></td><td>{t.diff>0?"+":""}{t.diff}</td></tr>)}</tbody></table></div></div>}
          <footer><span>PADEL<span className="brand-light">LEAGUE</span> <small>MAKE EVERY MATCH COUNT.</small></span><span>BUILT FOR THE LOVE OF THE GAME</span></footer>
        </section>
      </main>
    </div>
  );
}

function Stat({icon,label,value,note}:{icon:React.ReactNode;label:string;value:string;note:string}) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{note}</small></div>;
}

function MatchCard({match,teams,gamesToWin,onResult}:{match:Match;teams:Team[];gamesToWin:number;onResult:(id:number,a:number,b:number)=>void}) {
  const [a,setA]=useState(0),[b,setB]=useState(0);
  const teamA=teams.find(t=>t.id===match.a), teamB=teams.find(t=>t.id===match.b);
  return <div className="court-card"><div className="court-card-top"><span>COURT {match.court}</span><span className="live-tag"><i/> LIVE</span></div><div className="court-team"><div><b>{teamA?.name}</b><small>{teamA?.p1 || "Player 1"} & {teamA?.p2 || "Player 2"}</small></div><strong>{a}</strong></div><div className="court-divider">VS</div><div className="court-team"><div><b>{teamB?.name}</b><small>{teamB?.p1 || "Player 1"} & {teamB?.p2 || "Player 2"}</small></div><strong>{b}</strong></div><div className="score-entry"><span>ENTER FINAL SCORE</span><div className="score-controls"><input aria-label="Team one score" type="number" min="0" max={gamesToWin} value={a} onChange={e=>setA(Number(e.target.value))}/><span>:</span><input aria-label="Team two score" type="number" min="0" max={gamesToWin} value={b} onChange={e=>setB(Number(e.target.value))}/><button onClick={()=>onResult(match.id,a,b)} title="Confirm result"><Check size={16}/></button></div></div></div>;
}
