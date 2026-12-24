import { FormEvent, useEffect, useState } from 'react'
import {
  BarChart3, Building2, CalendarDays, GraduationCap, LayoutDashboard,
  LogOut, Menu, Users, ClipboardCheck, Upload, Search, UserCheck, X
} from 'lucide-react'
import { api, API_URL } from './api'
import type { College, Drive, Student } from './types'

type Page = 'dashboard' | 'students' | 'colleges' | 'drives' | 'online' | 'technical' | 'hr' | 'selected'

const pages: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'colleges', label: 'Colleges', icon: Building2 },
  { id: 'drives', label: 'Recruitment Drives', icon: CalendarDays },
  { id: 'online', label: 'Online Test', icon: ClipboardCheck },
  { id: 'technical', label: 'Technical Interview', icon: GraduationCap },
  { id: 'hr', label: 'HR Interview', icon: UserCheck },
  { id: 'selected', label: 'Selected Candidates', icon: BarChart3 },
]

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('campus_token'))
  const [page, setPage] = useState<Page>('dashboard')
  const [mobileOpen, setMobileOpen] = useState(false)

  if (!token) return <Login onLogin={setToken} />
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand"><div className="brand-mark">H</div><div><b>Hyundai</b><span>CampusConnect</span></div></div>
        <button className="sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={20}/></button>
        <nav>
          {pages.map(({ id, label, icon: Icon }) => (
            <button key={id} className={page === id ? 'nav-active' : ''} onClick={() => { setPage(id); setMobileOpen(false) }}>
              <Icon size={19}/><span>{label}</span>
            </button>
          ))}
        </nav>
        <button className="logout" onClick={() => { localStorage.removeItem('campus_token'); setToken(null) }}>
          <LogOut size={18}/>Logout
        </button>
      </aside>
      {mobileOpen && <button className="overlay" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}
      <main>
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={22}/></button>
          <div><span className="live-dot"></span> Live recruitment system</div>
          <div className="avatar">A</div>
        </header>
        <div className="content">
          {page === 'dashboard' && <Dashboard />}
          {page === 'students' && <Students />}
          {page === 'colleges' && <Colleges />}
          {page === 'drives' && <Drives />}
          {page === 'online' && <OnlineTest />}
          {page === 'technical' && <Interviews stage="technical" title="Technical Interview" />}
          {page === 'hr' && <Interviews stage="hr" title="HR Interview" />}
          {page === 'selected' && <Selected />}
        </div>
      </main>
    </div>
  )
}

function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setLoading(true); setError('')
    try {
      const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
      localStorage.setItem('campus_token', result.access_token)
      onLogin(result.access_token)
    } catch (err) { setError(err instanceof Error ? err.message : 'Login failed') }
    finally { setLoading(false) }
  }
  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand"><div className="brand-mark">H</div><div><b>HYUNDAI</b><span>CampusConnect</span></div></div>
        <h1>Welcome back</h1><p>Sign in to manage campus recruitment</p>
        <form onSubmit={submit}>
          <label>Email address<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com"/></label>
          <label>Password<input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password"/></label>
          {error && <div className="error">{error}</div>}
          <button className="primary-button" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'}</button>
        </form>
        <div className="login-help">Demo access: use any email and password</div>
      </div>
    </div>
  )
}

function PageHeader({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function useRealtime<T>(path: string, interval = 5000) {
  const [data, setData] = useState<T[]>([])
  const [error, setError] = useState('')
  async function load() { try { setData(await api(path)); setError('') } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load') } }
  useEffect(() => { load(); const id = window.setInterval(load, interval); return () => window.clearInterval(id) }, [path])
  return { data, error, reload: load }
}

function Dashboard() {
  const { data: students } = useRealtime<Student>('/students')
  const { data: colleges } = useRealtime<College>('/colleges')
  const { data: drives } = useRealtime<Drive>('/drives')
  const selected = students.filter(s => s.status === 'Selected').length
  const active = drives.filter(d => d.status === 'Active').length
  const cards = [
    { label: 'Total Students', value: students.length, icon: Users, tone: 'blue' },
    { label: 'Partner Colleges', value: colleges.length, icon: Building2, tone: 'cyan' },
    { label: 'Active Drives', value: active, icon: CalendarDays, tone: 'violet' },
    { label: 'Selected', value: selected, icon: UserCheck, tone: 'green' },
  ]
  return <>
    <PageHeader title="Recruitment Dashboard" description="Live overview of all campus recruitment activity"/>
    <div className="stat-grid">{cards.map(({ label, value, icon: Icon, tone }) => <div className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={22}/></div><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>
    <div className="grid-two">
      <div className="panel"><h2>Recruitment Pipeline</h2><Pipeline students={students}/></div>
      <div className="panel"><h2>Recent Applications</h2>{students.slice(0, 5).map(s => <div className="recent-row" key={s.id}><div className="initial">{s.name[0]}</div><div><b>{s.name}</b><span>{s.college}</span></div><Status status={s.status}/></div>)}</div>
    </div>
  </>
}

function Pipeline({ students }: { students: Student[] }) {
  const stages = [
    ['Registered', students.length],
    ['Online Test', students.filter(s => s.status === 'Online Test').length],
    ['Technical', students.filter(s => s.status === 'Technical Interview').length],
    ['HR', students.filter(s => s.status === 'HR Interview').length],
    ['Selected', students.filter(s => s.status === 'Selected').length],
  ] as [string, number][]
  const max = Math.max(...stages.map(([, n]) => n), 1)
  return <div className="bars">{stages.map(([name, count]) => <div className="bar-row" key={name}><span>{name}</span><div><i style={{ width: `${Math.max(count / max * 100, 3)}%` }}/></div><b>{count}</b></div>)}</div>
}

function Status({ status }: { status: string }) {
  return <span className={`status ${status.toLowerCase().replace(/ /g, '-')}`}>{status}</span>
}

function Students() {
  const { data: students, reload } = useRealtime<Student>('/students')
  const [search, setSearch] = useState('')
  const [show, setShow] = useState(false)
  const [csvStatus, setCsvStatus] = useState('')
  const filtered = students.filter(s => `${s.name} ${s.email} ${s.college}`.toLowerCase().includes(search.toLowerCase()))
  async function uploadCsv(file: File) {
    const form = new FormData(); form.append('file', file)
    setCsvStatus('Importing...')
    try { const r = await api('/students/import-csv', { method: 'POST', body: form }); setCsvStatus(`Imported ${r.imported} students`); reload() }
    catch (err) { setCsvStatus(err instanceof Error ? err.message : 'Import failed') }
  }
  return <>
    <PageHeader title="Students" description="Manage applicants and uploaded resumes" action={<div className="actions">
      <label className="secondary-button"><Upload size={17}/> Upload CSV<input type="file" accept=".csv,text/csv" onChange={e => e.target.files?.[0] && uploadCsv(e.target.files[0])}/></label>
      <button className="primary-button compact" onClick={() => setShow(true)}>+ Add Student</button>
    </div>}/>
    {csvStatus && <div className="notice">{csvStatus}</div>}
    <div className="search-box"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search students..."/></div>
    <div className="table-wrap"><table><thead><tr><th>Student</th><th>College</th><th>Department</th><th>Status</th><th>Resume</th></tr></thead>
      <tbody>{filtered.map(s => <tr key={s.id}><td><b>{s.name}</b><span>{s.email}</span></td><td>{s.college}</td><td>{s.department}</td><td><Status status={s.status}/></td><td>{s.resume_url ? <a href={`${API_URL}${s.resume_url}`} target="_blank" rel="noreferrer">View</a> : '-'}</td></tr>)}</tbody>
    </table></div>
    {show && <StudentModal onClose={() => setShow(false)} onSaved={reload}/>}
  </>
}

function StudentModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true); setError('')
    const form = new FormData(e.currentTarget)
    const resume = form.get('resume') as File
    const payload = { name: form.get('name'), email: form.get('email'), phone: form.get('phone'), college: form.get('college'), department: form.get('department') }
    try {
      const student = await api('/students', { method: 'POST', body: JSON.stringify(payload) })
      if (resume?.size) { const data = new FormData(); data.append('file', resume); await api(`/students/${student.id}/resume`, { method: 'POST', body: data }) }
      onSaved(); onClose()
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save') }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop"><form className="modal" onSubmit={submit}><div className="modal-head"><h2>Add Student</h2><button type="button" onClick={onClose}><X size={20}/></button></div>
    <div className="form-grid"><label>Name<input name="name" required/></label><label>Email<input name="email" type="email" required/></label><label>Phone<input name="phone" required/></label><label>College<input name="college" required/></label><label>Department<input name="department" required/></label><label>Resume<input name="resume" type="file" accept=".pdf,.doc,.docx"/></label></div>
    {error && <div className="error">{error}</div>}<button className="primary-button" disabled={busy}>{busy ? 'Saving...' : 'Save Student'}</button>
  </form></div>
}

function Colleges() {
  const { data: colleges, reload } = useRealtime<College>('/colleges')
  const [show, setShow] = useState(false)
  return <>
    <PageHeader title="Colleges" description="Partner institutions and placement contacts" action={<button className="primary-button compact" onClick={() => setShow(true)}>+ Add College</button>}/>
    <div className="card-grid">{colleges.map(c => <div className="college-card" key={c.id}><div className="college-icon"><Building2/></div><h3>{c.name}</h3><p>{c.location}</p><div><span>{c.tier}</span><span>{c.contact}</span></div></div>)}</div>
    {show && <SimpleModal title="Add College" fields={[['name','College name'],['location','Location'],['tier','Tier'],['contact','Contact']]} endpoint="/colleges" onClose={() => setShow(false)} onSaved={reload}/>}
  </>
}

function Drives() {
  const { data: drives, reload } = useRealtime<Drive>('/drives')
  const [show, setShow] = useState(false)
  return <>
    <PageHeader title="Recruitment Drives" description="Schedule and track company hiring events" action={<button className="primary-button compact" onClick={() => setShow(true)}>+ Create Drive</button>}/>
    <div className="table-wrap"><table><thead><tr><th>Drive</th><th>College</th><th>Date</th><th>Positions</th><th>Status</th></tr></thead><tbody>{drives.map(d => <tr key={d.id}><td><b>{d.title}</b></td><td>{d.college}</td><td>{d.date}</td><td>{d.positions}</td><td><Status status={d.status}/></td></tr>)}</tbody></table></div>
    {show && <SimpleModal title="Create Drive" fields={[['title','Drive title'],['college','College'],['date','Date'],['positions','Open positions']]} endpoint="/drives" onClose={() => setShow(false)} onSaved={reload} />}
  </>
}

function SimpleModal({ title, fields, endpoint, onClose, onSaved }: { title: string; fields: [string,string][]; endpoint: string; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); const form = new FormData(e.currentTarget); const body = Object.fromEntries(fields.map(([key]) => [key, key === 'positions' ? Number(form.get(key)) : String(form.get(key))])); try { await api(endpoint,{method:'POST',body:JSON.stringify(body)}); onSaved(); onClose() } catch(err){setError(err instanceof Error?err.message:'Unable to save')} finally{setBusy(false)} }
  return <div className="modal-backdrop"><form className="modal" onSubmit={submit}><div className="modal-head"><h2>{title}</h2><button type="button" onClick={onClose}><X size={20}/></button></div><div className="form-grid">{fields.map(([key,label]) => <label key={key}>{label}<input name={key} type={key === 'date' ? 'date' : key === 'positions' ? 'number' : 'text'} required/></label>)}</div>{error && <div className="error">{error}</div>}<button className="primary-button" disabled={busy}>{busy?'Saving...':'Save'}</button></form></div>
}

function OnlineTest() {
  const { data: students, reload } = useRealtime<Student>('/students')
  const [range, setRange] = useState('All')
  const filtered = students.filter(s => range === 'All' || (range === '0-20' ? (s.online_score ?? -1) <= 20 : range === '21-40' ? (s.online_score ?? 0) >= 21 && (s.online_score ?? 0) <= 40 : range === '41-60' ? (s.online_score ?? 0) >= 41 && (s.online_score ?? 0) <= 60 : range === '61-80' ? (s.online_score ?? 0) >= 61 && (s.online_score ?? 0) <= 80 : (s.online_score ?? 0) >= 81))
  async function update(id: number, score: number) { try { await api(`/students/${id}/online-test`, {method:'POST', body:JSON.stringify({score})}); reload() } catch(err){alert(err instanceof Error?err.message:'Update failed')} }
  return <>
    <PageHeader title="Online Test" description="Enter test scores and filter score ranges" action={<label className="range-select">Mark range<select value={range} onChange={e=>setRange(e.target.value)}><option>All</option><option>0-20</option><option>21-40</option><option>41-60</option><option>61-80</option><option>81-100</option></select></label>}/>
    <div className="table-wrap"><table><thead><tr><th>Student</th><th>College</th><th>Score</th><th>Update</th></tr></thead><tbody>{filtered.map(s => <tr key={s.id}><td><b>{s.name}</b><span>{s.email}</span></td><td>{s.college}</td><td><b>{s.online_score ?? '-'}</b> / 100</td><td><input className="score-input" type="number" min="0" max="100" defaultValue={s.online_score ?? ''} onBlur={e=>update(s.id,Number(e.target.value))}/></td></tr>)}</tbody></table></div>
  </>
}

function Interviews({ stage, title }: { stage:'technical'|'hr'; title:string }) {
  const { data: students, reload } = useRealtime<Student>('/students')
  async function advance(s: Student) {
    const next = stage === 'technical' ? 'Technical Cleared' : 'Selected'
    try { await api(`/students/${s.id}/interview`, {method:'POST',body:JSON.stringify({stage,status:next})}); reload() } catch(err){alert(err instanceof Error?err.message:'Update failed')}
  }
  return <>
    <PageHeader title={title} description={`Progress candidates through the ${title.toLowerCase()} stage`}/>
    <div className="table-wrap"><table><thead><tr><th>Student</th><th>College</th><th>Current status</th><th>Action</th></tr></thead><tbody>{students.map(s => <tr key={s.id}><td><b>{s.name}</b><span>{s.email}</span></td><td>{s.college}</td><td><Status status={stage === 'technical' ? s.technical_status : s.hr_status}/></td><td><button className="secondary-button" onClick={()=>advance(s)}>Advance candidate</button></td></tr>)}</tbody></table></div>
  </>
}

function Selected() {
  const { data: students } = useRealtime<Student>('/students')
  const selected = students.filter(s => s.status === 'Selected')
  return <>
    <PageHeader title="Selected Candidates" description="Confirmed final selections"/>
    <div className="table-wrap"><table><thead><tr><th>Candidate</th><th>College</th><th>Department</th><th>Online score</th><th>Status</th></tr></thead><tbody>{selected.map(s => <tr key={s.id}><td><b>{s.name}</b><span>{s.email}</span></td><td>{s.college}</td><td>{s.department}</td><td>{s.online_score ?? '-'}</td><td><Status status={s.status}/></td></tr>)}</tbody></table></div>
  </>
}
