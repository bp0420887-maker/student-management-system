import { Link, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Students from './pages/Students.jsx'
import StudentForm from './pages/StudentForm.jsx'
import StudentProfile from './pages/StudentProfile.jsx'
import Courses from './pages/Courses.jsx'
import Departments from './pages/Departments.jsx'
import { EmptyState } from './components/ui.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="students" element={<Students />} />
        <Route path="students/new" element={<StudentForm />} />
        <Route path="students/:id" element={<StudentProfile />} />
        <Route path="students/:id/edit" element={<StudentForm />} />
        <Route path="courses" element={<Courses />} />
        <Route path="departments" element={<Departments />} />
        <Route
          path="*"
          element={
            <EmptyState
              title="Page not found"
              action={<Link to="/" className="btn btn-primary">Go to dashboard</Link>}
            >
              The page you are looking for does not exist.
            </EmptyState>
          }
        />
      </Route>
    </Routes>
  )
}
