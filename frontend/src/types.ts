export type Student = {
  id: number
  name: string
  email: string
  phone: string
  college: string
  department: string
  status: string
  online_score: number | null
  technical_status: string
  hr_status: string
  resume_url: string | null
}
export type College = { id: number; name: string; location: string; tier: string; contact: string }
export type Drive = { id: number; title: string; college: string; date: string; positions: number; status: string }
