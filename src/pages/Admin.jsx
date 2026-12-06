
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import '../styles/Admin.css'

const roles = [
  { value: 'Supplier', label: 'Supplier (ฝ่ายตรวจรับวัตถุดิบ)' },
  { value: 'Production', label: 'ฝ่ายผลิต' },
  { value: 'QC', label: 'พนักงานตรวจสอบคุณภาพ (QC)' },
  { value: 'Supervisor QC', label: 'หัวหน้าแผนก QC' },
  { value: 'Sales', label: 'ฝ่ายขาย' },
  { value: 'Customer', label: 'ลูกค้า' },
  { value: 'Executive', label: 'ผู้บริหาร' },
]

function Admin() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [selectedRoles, setSelectedRoles] = useState({})
  const [message, setMessage] = useState('')

  async function loadUsers() {
    setLoading(true)
    setMessage('')

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, is_admin, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      setMessage('ไม่สามารถโหลดข้อมูลได้: ' + error.message)
    } else {
      setUsers(data || [])
      const selections = {}

      ;(data || []).forEach(user => {
        selections[user.id] = user.role || ''
      })

      setSelectedRoles(selections)
    }

    setLoading(false)
  }

  useEffect(() => {
    loadUsers()
  }, [])

  async function assignRole(userId) {
    const role = selectedRoles[userId]

    if (!role) {
      setMessage('กรุณาเลือกตำแหน่งก่อนบันทึก')
      return
    }

    setSavingId(userId)
    setMessage('')

    const { error } = await supabase.rpc('assign_user_role', {
      p_user_id: userId,
      p_role: role,
    })

    if (error) {
      setMessage('บันทึกไม่สำเร็จ: ' + error.message)
    } else {
      setMessage('กำหนดตำแหน่งสำเร็จ')
      await loadUsers()
    }

    setSavingId(null)
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setMessage('ออกจากระบบไม่สำเร็จ: ' + error.message)
    }
  }

  const adminCount = users.filter(user => user.is_admin).length
  const assignedCount = users.filter(user => user.role).length
  const pendingCount = users.length - assignedCount

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>ระบบจัดการผู้ใช้งานและกำหนดสิทธิ์</p>
        </div>

        <button onClick={handleLogout} className="logout-btn">
          ออกจากระบบ
        </button>
      </header>

      <section className="admin-content">
        <div className="admin-title">
          <div>
            <h2>จัดการผู้ใช้งาน</h2>
            <p>กำหนดตำแหน่งและตรวจสอบบัญชีผู้ใช้งาน</p>
          </div>

          <button onClick={loadUsers} className="refresh-btn">
            รีเฟรชข้อมูล
          </button>
        </div>

        <div className="admin-stats">
          <div className="stat-card">
            <span>ผู้ใช้งานทั้งหมด</span>
            <strong>{users.length}</strong>
          </div>

          <div className="stat-card">
            <span>กำหนดตำแหน่งแล้ว</span>
            <strong>{assignedCount}</strong>
          </div>

          <div className="stat-card">
            <span>รอกำหนดตำแหน่ง</span>
            <strong>{pendingCount}</strong>
          </div>

          <div className="stat-card">
            <span>ผู้ดูแลระบบ</span>
            <strong>{adminCount}</strong>
          </div>
        </div>

        {message && (
          <div className="admin-message" role="status">
            {message}
          </div>
        )}

        <section className="users-card">
          <h3>รายชื่อผู้ใช้งาน</h3>

          {loading ? (
            <p className="empty-message">กำลังโหลดข้อมูล...</p>
          ) : users.length === 0 ? (
            <p className="empty-message">ยังไม่มีข้อมูลผู้ใช้งาน</p>
          ) : (
            <div className="table-wrapper">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>ชื่อ-นามสกุล</th>
                    <th>อีเมล</th>
                    <th>สถานะ</th>
                    <th>กำหนดตำแหน่ง</th>
                    <th>จัดการ</th>
                  </tr>
                </thead>

                <tbody>
                  {users.map(user => (
                    <tr key={user.id}>
                      <td>{user.full_name || '-'}</td>

                      <td>{user.email || '-'}</td>

                      <td>
                        {user.is_admin ? (
                          <span className="status-admin">
                            ผู้ดูแลระบบ
                          </span>
                        ) : user.role ? (
                          <span className="status-active">
                            กำหนดตำแหน่งแล้ว
                          </span>
                        ) : (
                          <span className="status-pending">
                            รอการกำหนดตำแหน่ง
                          </span>
                        )}
                      </td>

                      <td>
                        {user.is_admin ? (
                          <span className="admin-label">
                            Admin
                          </span>
                        ) : (
                          <select
                            value={selectedRoles[user.id] || ''}
                            onChange={e =>
                              setSelectedRoles(prev => ({
                                ...prev,
                                [user.id]: e.target.value,
                              }))
                            }
                          >
                            <option value="">
                              -- เลือกตำแหน่ง --
                            </option>

                            {roles.map(role => (
                              <option
                                key={role.value}
                                value={role.value}
                              >
                                {role.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>

                      <td>
                        {!user.is_admin && (
                          <button
                            className="save-btn"
                            disabled={
                              savingId === user.id ||
                              !selectedRoles[user.id]
                            }
                            onClick={() => assignRole(user.id)}
                          >
                            {savingId === user.id
                              ? 'กำลังบันทึก...'
                              : 'บันทึก'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  )
}

export default Admin
