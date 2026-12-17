import { describe, expect, it } from 'vitest'
import { validateCourse, validateDepartment, validateStudent } from '../validation.js'

const valid = {
  student_id: 'STU-001', full_name: 'Asha Rao', email: 'asha@example.com', phone: '+91 98765 43210',
  gender: 'Female', date_of_birth: '2004-05-14', address: '12 Sample Street', department_id: '1',
  course_id: '2', academic_year: '2025-2026', admission_date: '2025-06-20', status: 'active',
}

describe('validateStudent', () => {
  it('accepts a complete, valid record', () => {
    expect(validateStudent(valid)).toEqual({})
  })
  it('requires every field', () => {
    const errors = validateStudent({ status: '' })
    for (const f of ['student_id', 'full_name', 'email', 'phone', 'gender', 'date_of_birth', 'address',
      'department_id', 'course_id', 'academic_year', 'admission_date', 'status']) expect(errors).toHaveProperty(f)
  })
  it('rejects a badly formatted email and phone', () => {
    expect(validateStudent({ ...valid, email: 'nope' })).toHaveProperty('email')
    expect(validateStudent({ ...valid, email: 'a@b' })).toHaveProperty('email')
    expect(validateStudent({ ...valid, phone: 'abc123' })).toHaveProperty('phone')
  })
  it('rejects impossible and illogical dates', () => {
    expect(validateStudent({ ...valid, date_of_birth: '2004-02-30' })).toHaveProperty('date_of_birth')
    expect(validateStudent({ ...valid, date_of_birth: '2999-01-01' })).toHaveProperty('date_of_birth')
    expect(validateStudent({ ...valid, admission_date: '2003-01-01' })).toHaveProperty('admission_date')
  })
})

describe('validateCourse / validateDepartment', () => {
  it('validates courses', () => {
    expect(validateCourse({ name: 'B.Tech', code: 'BT', department_id: '1', duration_years: '4' })).toEqual({})
    expect(validateCourse({ name: '', code: '!', department_id: '', duration_years: '12' })).toEqual({
      name: expect.any(String), code: expect.any(String), department_id: expect.any(String), duration_years: expect.any(String),
    })
  })
  it('validates departments', () => {
    expect(validateDepartment({ name: 'Computer Science', code: 'CSE' })).toEqual({})
    expect(validateDepartment({ name: '', code: 'TOO-LONG-CODE' })).toHaveProperty('name')
    expect(validateDepartment({ name: 'X Y', code: 'TOO-LONG-CODE' })).toHaveProperty('code')
  })
})
