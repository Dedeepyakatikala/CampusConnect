import { FormEvent, useEffect, useState } from 'react'
import {
  BarChart3, Building2, CalendarDays, GraduationCap, LayoutDashboard,
  Menu, Users, ClipboardCheck, Upload, Search, UserCheck, X, Download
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
  const [starting, setStarting] = useState(!localStorage.getItem('campus_token'))
  const [page, setPage] = useState<Page>('dashboard')
  const [mobileOpen, setMobileOpen] = useState(false)
  useEffect(() => {
    if (token) return
    api('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'viewer@campusconnect.local', password: 'local-demo-session' }) })
      .then(result => { localStorage.setItem('campus_token', result.access_token); setToken(result.access_token) })
      .catch(() => setStarting(false))
  }, [token])
  if (!token) return <div className="login-page"><div className="login-card"><div className="login-brand"><div className="brand-mark">H</div><div><b>HYUNDAI</b><span>CampusConnect</span></div></div><h1>{starting ? 'Opening workspace…' : 'Unable to connect'}</h1><p>{starting ? 'Loading the recruitment dashboard' : 'Check that the API is running, then refresh.'}</p></div></div>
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

function PageHeader({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function useRealtime<T>(path: string, interval = 30000) {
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
  const [report, setReport] = useState<any>(null)
  useEffect(() => { api('/reports/summary').then(setReport).catch(()=>setReport(null)) }, [])
  const selected = students.filter(s => s.status === 'Selected').length
  const active = drives.filter(d => d.status === 'Active').length
  const cards = [
    { label: 'Total Students', value: students.length, icon: Users, tone: 'blue' },
    { label: 'Partner Colleges', value: colleges.length, icon: Building2, tone: 'cyan' },
    { label: 'Active Drives', value: active, icon: CalendarDays, tone: 'violet' },
    { label: 'Selected', value: selected, icon: UserCheck, tone: 'green' },
  ]
  return <>
    <PageHeader title="Recruitment Dashboard" description="Live overview of all campus recruitment activity" action={<a className="secondary-button" download="student-report.csv" href={`${API_URL}/reports/students.csv`}>Export report</a>}/>
    <div className="stat-grid">{cards.map(({ label, value, icon: Icon, tone }) => <div className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={22}/></div><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>
    <div className="grid-two">
      <div className="panel"><h2>Recruitment Pipeline</h2><Pipeline students={students}/></div>
      <div className="panel"><h2>Recent Applications</h2>{students.slice(0, 5).map(s => <div className="recent-row" key={s.id}><div className="initial">{s.name[0]}</div><div><b>{s.name}</b><span>{s.college}</span></div><Status status={s.status}/></div>)}</div>
    </div>
    <div className="panel report-panel"><div className="report-heading"><h2>Recruitment snapshot</h2><a className="secondary-button" download="recruitment-summary.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent('metric,value\nApplicants,'+students.length+'\nOnline test pass rate,'+(students.length?Math.round(students.filter(s=>(s.online_score??0)>=60).length/students.length*100):0)+'%\nTechnical round pass rate,'+(students.length?Math.round(students.filter(s=>s.technical_status==='Cleared'||s.technical_status==='Technical Cleared').length/students.length*100):0)+'%\nFinal selections,'+selected+'\nCollege participation,'+colleges.length)}`}>Export summary CSV</a></div><p>Online test pass rate: <b>{students.length?Math.round(students.filter(s=>(s.online_score??0)>=60).length/students.length*100):0}%</b> · Technical round pass rate: <b>{students.length?Math.round(students.filter(s=>s.technical_status==='Cleared'||s.technical_status==='Technical Cleared').length/students.length*100):0}%</b> · Participating colleges: <b>{new Set(students.map(s=>s.college)).size}</b></p></div>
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
  const [collegeFilter, setCollegeFilter] = useState('All')
  const [branchFilter, setBranchFilter] = useState('All')
  const [yearFilter, setYearFilter] = useState('All')
  const [stageFilter, setStageFilter] = useState('All')
  const [sortAsc, setSortAsc] = useState(true)
  const [pageIndex, setPageIndex] = useState(0)
  const [show, setShow] = useState(false)
  const [csvStatus, setCsvStatus] = useState('')
  const [importFile, setImportFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string[][]>([])
  const filtered = students.filter(s => `${s.name} ${s.email} ${s.college} ${s.department}`.toLowerCase().includes(search.toLowerCase()) && (collegeFilter==='All'||s.college===collegeFilter) && (branchFilter==='All'||s.department===branchFilter) && (yearFilter==='All'||String(s.graduation_year)===yearFilter) && (stageFilter==='All'||s.status===stageFilter)).sort((a,b)=>sortAsc?a.name.localeCompare(b.name):b.name.localeCompare(a.name))
  async function selectCsv(file: File) {
    setImportFile(file)
    const text = await file.text()
    setPreview(text.split(/\r?\n/).filter(Boolean).slice(0, 6).map(line => line.split(',').map(cell => cell.trim())))
    setCsvStatus('Preview the first rows, then confirm import. Invalid rows will be reported individually.')
  }
  async function uploadCsv() {
    if (!importFile) return
    const form = new FormData(); form.append('file', importFile)
    setCsvStatus('Importing...')
    try { const r = await api('/students/import-csv', { method: 'POST', body: form }); setCsvStatus(`Imported ${r.imported}; failed ${r.failed}. ${r.results.filter((x:any)=>!x.success).map((x:any)=>`Row ${x.row}: ${x.reason}`).join(' | ') || 'All rows saved.'}`); setImportFile(null); setPreview([]); reload() }
    catch (err) { setCsvStatus(err instanceof Error ? err.message : 'Import failed') }
  }
  return <>
    <PageHeader title="Students" description="Manage applicants and uploaded resumes" action={<div className="actions">
      <a className="secondary-button" download="students-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent('name,email,phone,college,department,graduation_year\n')}`}><Upload size={17}/> Template</a>
      <label className="secondary-button"><Upload size={17}/> Choose CSV<input type="file" accept=".csv,text/csv" onChange={e => e.target.files?.[0] && selectCsv(e.target.files[0])}/></label>
      <button className="primary-button compact" onClick={() => setShow(true)}>+ Add Student</button>
    </div>}/>
    {csvStatus && <div className="notice">{csvStatus}</div>}
    {preview.length > 0 && <div className="panel import-preview"><h2>CSV preview ({preview.length === 6 ? 'first 5 rows' : `${preview.length - 1} rows`})</h2><div className="table-wrap"><table><tbody>{preview.map((row,i)=><tr key={i}>{row.map((cell,j)=>i===0?<th key={j}>{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}</tbody></table></div><button className="primary-button compact" onClick={uploadCsv}>Confirm import</button><button className="secondary-button compact" onClick={()=>{setImportFile(null);setPreview([]);setCsvStatus('')}}>Cancel</button></div>}
    <div className="search-box"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search students..."/></div>
    <div className="filter-row"><label>College<select value={collegeFilter} onChange={e=>{setCollegeFilter(e.target.value);setPageIndex(0)}}><option>All</option>{Array.from(new Set(students.map(s=>s.college))).map(v=><option key={v}>{v}</option>)}</select></label><label>Stage<select value={stageFilter} onChange={e=>{setStageFilter(e.target.value);setPageIndex(0)}}><option>All</option>{Array.from(new Set(students.map(s=>s.status))).map(v=><option key={v}>{v}</option>)}</select></label><button className="secondary-button" onClick={()=>setSortAsc(!sortAsc)}>Sort name {sortAsc?'↑':'↓'}</button><a className="secondary-button" download="students-report.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent('name,email,college,department,graduation_year,stage,online_score\n'+filtered.map(s=>[s.name,s.email,s.college,s.department,s.graduation_year,s.status,s.online_score??''].map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n'))}`}>Export filtered CSV</a></div>
    <div className="table-wrap"><table><thead><tr><th>Student</th><th>College</th><th>Department</th><th>Grad year</th><th>Status</th><th>Resume</th></tr></thead>
      <tbody>{filtered.slice(pageIndex*10,pageIndex*10+10).map(s => <tr key={s.id}><td><b>{s.name}</b><span>{s.email}</span></td><td>{s.college}</td><td>{s.department}</td><td>{s.graduation_year}</td><td><Status status={s.status}/>{s.rejection_reason&&<span title={s.rejection_reason}>Reason: {s.rejection_reason}</span>}</td><td>{s.resume_url ? <a href={`${API_URL}${s.resume_url}`} target="_blank" rel="noreferrer">View</a> : '-'}</td></tr>)}</tbody>
    </table></div>
    <div className="pagination"><span>{filtered.length} students</span><button className="secondary-button" disabled={pageIndex===0} onClick={()=>setPageIndex(pageIndex-1)}>Previous</button><span>Page {pageIndex+1} of {Math.max(1,Math.ceil(filtered.length/10))}</span><button className="secondary-button" disabled={(pageIndex+1)*10>=filtered.length} onClick={()=>setPageIndex(pageIndex+1)}>Next</button></div>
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
    const payload = { name: form.get('name'), email: form.get('email'), phone: form.get('phone'), college: form.get('college'), department: form.get('department'), graduation_year: Number(form.get('graduation_year') || 2026) }
    try {
      const student = await api('/students', { method: 'POST', body: JSON.stringify(payload) })
      if (resume?.size) { const data = new FormData(); data.append('file', resume); await api(`/students/${student.id}/resume`, { method: 'POST', body: data }) }
      onSaved(); onClose()
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save') }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop"><form className="modal" onSubmit={submit}><div className="modal-head"><h2>Add Student</h2><button type="button" onClick={onClose}><X size={20}/></button></div>
    <div className="form-grid"><label>Name<input name="name" required/></label><label>Email<input name="email" type="email" required/></label><label>Phone<input name="phone" required/></label><label>College<input name="college" required/></label><label>Department<input name="department" required/></label><label>Graduation year<input name="graduation_year" type="number" min="2000" max="2100" defaultValue="2026" required/></label><label>Resume<input name="resume" type="file" accept=".pdf,.doc,.docx"/></label></div>
    {error && <div className="error">{error}</div>}<button className="primary-button" disabled={busy}>{busy ? 'Saving...' : 'Save Student'}</button>
  </form></div>
}

function Colleges() {
  const { data: colleges, reload } = useRealtime<College>('/colleges')
  const [show, setShow] = useState(false)
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string[][]>([])
  async function choose(file: File) { setFile(file); setPreview((await file.text()).split(/\r?\n/).filter(Boolean).slice(0,6).map(line=>line.split(',').map(v=>v.trim()))); setMessage('Preview rows, then confirm import. Invalid rows will be listed.') }
  async function importFile() { if (!file) return; const body=new FormData(); body.append('file',file); try { const result=await api('/colleges/import-csv',{method:'POST',body}); setMessage(`Imported ${result.imported}; failed ${result.failed}. ${result.results.filter((r:any)=>!r.success).map((r:any)=>`Row ${r.row}: ${r.reason}`).join(' | ') || 'All rows saved.'}`); setFile(null);setPreview([]);reload() } catch(e) { setMessage(e instanceof Error?e.message:'Import failed') } }
  const visible=colleges.filter(c=>`${c.name} ${c.location} ${c.contact}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <PageHeader title="Colleges" description="Partner institutions and placement contacts" action={<div className="actions"><a className="secondary-button" download="colleges-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent('name,location,tier,contact\n')}`}>Download template</a><label className="secondary-button">Choose CSV<input type="file" accept=".csv,text/csv" onChange={e=>e.target.files?.[0]&&choose(e.target.files[0])}/></label><button className="primary-button compact" onClick={() => setShow(true)}>+ Add College</button></div>}/>
    {message&&<div className="notice">{message}</div>}{preview.length>0&&<div className="panel import-preview"><h2>CSV preview</h2><div className="table-wrap"><table><tbody>{preview.map((row,i)=><tr key={i}>{row.map((v,j)=>i===0?<th key={j}>{v}</th>:<td key={j}>{v}</td>)}</tr>)}</tbody></table></div><button className="primary-button compact" onClick={importFile}>Confirm import</button><button className="secondary-button compact" onClick={()=>{setFile(null);setPreview([])}}>Cancel</button></div>}
    <div className="search-box"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search colleges..."/></div>
    <div className="card-grid">{visible.map(c => <div className="college-card" key={c.id}><div className="college-icon"><Building2/></div><h3>{c.name}</h3><p>{c.location}</p><div><span>{c.tier}</span><span>{c.contact}</span></div></div>)}</div>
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
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [bulkStatus, setBulkStatus] = useState(stage === 'technical' ? 'Technical Cleared' : 'Selected')
  const [rejectionReason, setRejectionReason] = useState('')
  async function advance(s: Student) {
    const eligible = stage === 'technical' ? (s.online_score ?? 0) >= 60 : ['Cleared', 'Technical Cleared'].includes(s.technical_status)
    if (!eligible) { alert(stage === 'technical' ? 'Online test score must be at least 60.' : 'Candidate must clear the technical round first.'); return }
    if (!window.confirm(`Confirm ${stage === 'technical' ? 'technical round pass' : 'final selection'} for ${s.name}?`)) return
    const next = stage === 'technical' ? 'Technical Cleared' : 'Selected'
    try { await api(`/students/${s.id}/interview`, {method:'POST',body:JSON.stringify({stage,status:next})}); reload() } catch(err){alert(err instanceof Error?err.message:'Update failed')}
  }
  async function reject(s: Student) {
    const reason = window.prompt('Enter rejection reason')
    if (!reason) return
    try { await api(`/students/${s.id}/interview`, {method:'POST',body:JSON.stringify({stage,status:'Rejected',rejection_reason:reason})}); reload() } catch(err){alert(err instanceof Error?err.message:'Update failed')}
  }
  async function bulkUpdate() {
    if (!selectedIds.length) return
    if (bulkStatus === 'Rejected' && !rejectionReason.trim()) { alert('Enter a rejection reason'); return }
    if (!window.confirm(`Update ${selectedIds.length} selected candidates?`)) return
    try { await api('/bulk/students/interview',{method:'POST',body:JSON.stringify({student_ids:selectedIds,stage,status:bulkStatus,rejection_reason:rejectionReason})}); setSelectedIds([]); reload() } catch(err){alert(err instanceof Error?err.message:'Bulk update failed')}
  }
  return <>
    <PageHeader title={title} description={`Progress candidates through the ${title.toLowerCase()} stage`} action={<div className="actions"><select className="range-select" value={bulkStatus} onChange={e=>setBulkStatus(e.target.value)}><option>{stage==='technical'?'Technical Cleared':'Selected'}</option><option>{stage==='technical'?'Technical Rejected':'Rejected'}</option></select>{bulkStatus.endsWith('Rejected')&&<input className="score-input" value={rejectionReason} onChange={e=>setRejectionReason(e.target.value)} placeholder="Rejection reason"/>}<button className="primary-button compact" disabled={!selectedIds.length} onClick={bulkUpdate}>Bulk update</button></div>}/>
    <div className="table-wrap"><table><thead><tr><th><input type="checkbox" checked={students.length>0&&selectedIds.length===students.length} onChange={e=>setSelectedIds(e.target.checked?students.map(s=>s.id):[])}/></th><th>Student</th><th>College</th><th>Current status</th><th>Action</th></tr></thead><tbody>{students.map(s => <tr key={s.id}><td><input type="checkbox" checked={selectedIds.includes(s.id)} onChange={e=>setSelectedIds(e.target.checked?[...selectedIds,s.id]:selectedIds.filter(id=>id!==s.id))}/></td><td><b>{s.name}</b><span>{s.email}</span></td><td>{s.college}</td><td><Status status={stage === 'technical' ? s.technical_status : s.hr_status}/>{s.rejection_reason&&<span>Reason: {s.rejection_reason}</span>}</td><td><button className="secondary-button" onClick={()=>advance(s)}>Advance</button>{stage==='hr'&&<button className="secondary-button" style={{marginLeft:6}} onClick={()=>reject(s)}>Reject</button>}</td></tr>)}</tbody></table></div>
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
