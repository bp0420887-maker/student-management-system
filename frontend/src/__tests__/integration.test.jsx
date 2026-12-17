/**
 * Browser-level integration test: renders the real React app (jsdom) and talks to a REAL running
 * backend over HTTP. It needs the backend to be started against the *test* database:
 *
 *   VITE_API_URL=http://localhost:8001/api npm test
 *
 * It refuses to run if that database already contains data and removes everything it creates.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import App from '../App.jsx'
import { api } from '../api.js'
import { ToastProvider } from '../components/Toasts.jsx'

const enabled = Boolean(import.meta.env.VITE_API_URL)

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <App />
      </ToastProvider>
    </MemoryRouter>,
  )
}

const nav = (name) => userEvent.click(screen.getByRole('link', { name }))

describe.skipIf(!enabled)('full UI <-> API <-> PostgreSQL flow', () => {
  beforeAll(async () => {
    const [s, c, d] = await Promise.all([api.students.list(), api.courses.list(), api.departments.list()])
    if (s.total || c.length || d.length)
      throw new Error('The API under test is not empty. Point VITE_API_URL at a backend using the TEST database.')
  })
  afterAll(async () => {
    const s = await api.students.list({ page_size: 100 })
    for (const x of s.items) await api.students.remove(x.id)
    for (const x of await api.courses.list()) await api.courses.remove(x.id)
    for (const x of await api.departments.list()) await api.departments.remove(x.id)
  })

  it('shows an empty dashboard with real zero counts', async () => {
    renderApp('/')
    expect(await screen.findByText('Get started')).toBeInTheDocument()
    const strip = screen.getByLabelText('Summary statistics')
    expect(within(strip).getByText('Total students').previousSibling).toHaveTextContent('0')
  })

  it('creates a department, a course and a student, then edits, searches and deletes', async () => {
    const user = userEvent.setup()
    renderApp('/departments')

    // ---- department
    await user.click(await screen.findByRole('button', { name: 'Add the first department' }))
    const deptDialog = screen.getByRole('dialog')
    await user.type(within(deptDialog).getByLabelText(/department name/i), 'Computer Science')
    await user.type(within(deptDialog).getByLabelText(/department code/i), 'cse')
    await user.click(within(deptDialog).getByRole('button', { name: 'Add department' }))
    expect(await screen.findByText('Computer Science was added.')).toBeInTheDocument()
    expect(await screen.findByRole('cell', { name: 'CSE' })).toBeInTheDocument()

    // ---- course
    await nav('Courses')
    await user.click(await screen.findByRole('button', { name: 'Add the first course' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/course name/i), 'B.Tech Computer Science')
    await user.type(within(dialog).getByLabelText(/course code/i), 'btcs')
    await user.selectOptions(within(dialog).getByLabelText(/^Department/), 'Computer Science')
    await user.click(within(dialog).getByRole('button', { name: 'Add course' }))
    expect(await screen.findByText('B.Tech Computer Science was added.')).toBeInTheDocument()

    // ---- student: invalid email is blocked in the browser and never saved
    await nav('Students')
    await user.click(await screen.findByRole('link', { name: 'Add the first student' }))
    await user.type(await screen.findByLabelText(/student id/i), 'stu-001')
    await user.type(screen.getByLabelText(/full name/i), 'Asha Rao')
    await user.type(screen.getByLabelText(/email address/i), 'not-an-email')
    await user.type(screen.getByLabelText(/phone number/i), '+91 98765 43210')
    await user.selectOptions(screen.getByLabelText(/gender/i), 'Female')
    fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: '2004-05-14' } })
    await user.type(screen.getByLabelText(/^Address/), '12 Sample Street, Bengaluru')
    await user.selectOptions(screen.getByLabelText(/^Department/), 'Computer Science')
    await user.selectOptions(screen.getByLabelText(/^Course/), 'B.Tech Computer Science')
    await user.selectOptions(screen.getByLabelText(/academic year/i), '2025-2026')
    fireEvent.change(screen.getByLabelText(/admission date/i), { target: { value: '2025-06-20' } })
    await user.click(screen.getByRole('button', { name: 'Add student' }))
    expect(await screen.findByText(/Enter a valid email address/)).toBeInTheDocument()
    expect((await api.students.list()).total).toBe(0)

    // ---- fix and save: the record really lands in the database
    await user.clear(screen.getByLabelText(/email address/i))
    await user.type(screen.getByLabelText(/email address/i), 'asha@example.com')
    await user.click(screen.getByRole('button', { name: 'Add student' }))
    expect(await screen.findByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument()
    const saved = (await api.students.list()).items[0]
    expect(saved).toMatchObject({ student_id: 'STU-001', email: 'asha@example.com', status: 'active' })

    // ---- duplicate student ID: server error is shown against the field
    await nav('Students')
    await screen.findByText('Asha Rao')
    await user.click(screen.getAllByRole('link', { name: 'Add student' })[0])
    await user.type(await screen.findByLabelText(/student id/i), 'STU-001')
    await user.type(screen.getByLabelText(/full name/i), 'Another Person')
    await user.type(screen.getByLabelText(/email address/i), 'another@example.com')
    await user.type(screen.getByLabelText(/phone number/i), '9876543210')
    await user.selectOptions(screen.getByLabelText(/gender/i), 'Male')
    fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: '2003-01-10' } })
    await user.type(screen.getByLabelText(/^Address/), '99 Another Road, Mysuru')
    await user.selectOptions(screen.getByLabelText(/^Department/), 'Computer Science')
    await user.selectOptions(screen.getByLabelText(/^Course/), 'B.Tech Computer Science')
    await user.selectOptions(screen.getByLabelText(/academic year/i), '2025-2026')
    fireEvent.change(screen.getByLabelText(/admission date/i), { target: { value: '2025-06-21' } })
    await user.click(screen.getByRole('button', { name: 'Add student' }))
    expect(await screen.findByText('A student with this student ID already exists.')).toBeInTheDocument()
    expect((await api.students.list()).total).toBe(1)

    // ---- edit loads the saved values and persists changes
    await nav('Students')
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    const nameInput = await screen.findByLabelText(/full name/i)
    expect(nameInput).toHaveValue('Asha Rao')
    await user.clear(nameInput)
    await user.type(nameInput, 'Asha R. Rao')
    await user.selectOptions(screen.getByLabelText(/status/i), 'inactive')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('heading', { name: 'Asha R. Rao' })).toBeInTheDocument()
    expect((await api.students.get(saved.id)).status).toBe('inactive')

    // ---- list: search + filter work against the backend
    await nav('Students')
    await user.type(await screen.findByLabelText('Search students', { selector: 'input.form-control[placeholder^="Search by"]' }), 'zzz-no-match')
    expect(await screen.findByText('No students match your search', {}, { timeout: 5000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('Asha R. Rao')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'active')
    expect(await screen.findByText('No students match your search')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Filter by status'), 'inactive')
    expect(await screen.findByText('Asha R. Rao')).toBeInTheDocument()

    // ---- dashboard numbers come from the database
    await nav('Dashboard')
    const strip = await screen.findByLabelText('Summary statistics')
    await waitFor(() => expect(within(strip).getByText('Total students').previousSibling).toHaveTextContent('1'))
    expect(within(strip).getByText('Inactive students').previousSibling).toHaveTextContent('1')
    expect(within(strip).getByText('Total courses').previousSibling).toHaveTextContent('1')

    // ---- delete asks for confirmation first
    await nav('Students')
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    const confirm = screen.getByRole('dialog')
    expect(within(confirm).getByText(/permanently deletes Asha R\. Rao/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    expect((await api.students.list()).total).toBe(1)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete student' }))
    expect(await screen.findByText('No students yet')).toBeInTheDocument()
    expect((await api.students.list()).total).toBe(0)
  })
})
