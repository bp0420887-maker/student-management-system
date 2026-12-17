import { todayISO } from './format.js'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PHONE_RE = /^\+?[0-9][0-9 ()-]{5,18}[0-9]$/
export const STUDENT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9/_-]{2,29}$/
export const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,14}$/

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

export function validateStudent(v) {
  const e = {}
  const t = (x) => (x ?? '').toString().trim()
  if (!t(v.student_id)) e.student_id = 'Student ID is required.'
  else if (!STUDENT_ID_RE.test(t(v.student_id)))
    e.student_id = "Use 3-30 characters: letters, numbers, '-', '_' or '/'."
  if (t(v.full_name).length < 2) e.full_name = 'Full name is required (at least 2 characters).'
  if (!t(v.email)) e.email = 'Email address is required.'
  else if (!EMAIL_RE.test(t(v.email))) e.email = 'Enter a valid email address, e.g. name@college.edu.'
  if (!t(v.phone)) e.phone = 'Phone number is required.'
  else if (!PHONE_RE.test(t(v.phone))) e.phone = 'Enter a valid phone number, e.g. +91 98765 43210.'
  if (!v.gender) e.gender = 'Select a gender.'
  if (!t(v.date_of_birth)) e.date_of_birth = 'Date of birth is required.'
  else if (!isRealDate(v.date_of_birth)) e.date_of_birth = 'Enter a valid date.'
  else if (v.date_of_birth >= todayISO()) e.date_of_birth = 'Date of birth must be in the past.'
  if (t(v.address).length < 5) e.address = 'Address is required (at least 5 characters).'
  if (!v.department_id) e.department_id = 'Select a department.'
  if (!v.course_id) e.course_id = 'Select a course.'
  if (!v.academic_year) e.academic_year = 'Select an academic year.'
  if (!t(v.admission_date)) e.admission_date = 'Admission date is required.'
  else if (!isRealDate(v.admission_date)) e.admission_date = 'Enter a valid date.'
  else if (!e.date_of_birth && v.admission_date <= v.date_of_birth)
    e.admission_date = 'Admission date must be after the date of birth.'
  if (!v.status) e.status = 'Select a status.'
  return e
}

export function validateCourse(v) {
  const e = {}
  const t = (x) => (x ?? '').toString().trim()
  if (t(v.name).length < 2) e.name = 'Course name is required (at least 2 characters).'
  if (!t(v.code)) e.code = 'Course code is required.'
  else if (!CODE_RE.test(t(v.code))) e.code = 'Use 2-15 letters, numbers, hyphens or underscores.'
  if (!v.department_id) e.department_id = 'Select a department.'
  const years = Number(v.duration_years)
  if (!Number.isInteger(years) || years < 1 || years > 8) e.duration_years = 'Duration must be 1 to 8 years.'
  return e
}

export function validateDepartment(v) {
  const e = {}
  const t = (x) => (x ?? '').toString().trim()
  if (t(v.name).length < 2) e.name = 'Department name is required (at least 2 characters).'
  if (!t(v.code)) e.code = 'Department code is required.'
  else if (!/^[A-Za-z0-9][A-Za-z0-9_-]{1,9}$/.test(t(v.code))) e.code = 'Use 2-10 letters, numbers, hyphens or underscores.'
  return e
}

export function academicYearOptions(current) {
  const year = new Date().getFullYear()
  const opts = []
  for (let y = year + 1; y >= year - 8; y--) opts.push(`${y}-${y + 1}`)
  if (current && !opts.includes(current)) opts.push(current)
  return opts
}
