
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './pages/Login.jsx'
import Admin from './pages/Admin.jsx'
import QCDashboard from './pages/QC/QCDashboard.jsx'

function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // ตรวจสอบสถานะ Login
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setError(error.message)
      setSession(data?.session || null)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  // ดึงข้อมูลโปรไฟล์หลัง Login
  useEffect(() => {
    let active = true

    async function loadProfile() {
      if (!session?.user) {
        setProfile(null)
        return
      }

      setLoading(true)
      setError('')

      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, is_admin')
        .eq('id', session.user.id)
        .single()

      if (!active) return

      if (error) {
        setError('ไม่สามารถตรวจสอบข้อมูลผู้ใช้ได้: ' + error.message)
        setProfile(null)
      } else {
        setProfile(data)
      }

      setLoading(false)
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [session])

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>
      กำลังตรวจสอบข้อมูล...
    </div>
  }

  if (!session) {
    return <Login />
  }

  if (error) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <h2>เกิดข้อผิดพลาด</h2>
        <p>{error}</p>
        <button onClick={() => supabase.auth.signOut()}>
          ออกจากระบบ
        </button>
      </div>
    )
  }

  if (!profile) {
    return <div style={{ padding: 40, textAlign: 'center' }}>
      ไม่พบข้อมูลโปรไฟล์ผู้ใช้งาน
    </div>
  }

  if (profile.is_admin) {
    return <Admin />
  }

  if (!profile.role) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <h2>รอการกำหนดตำแหน่ง</h2>
        <p>บัญชีของคุณยังไม่ได้รับการกำหนดสิทธิ์จากผู้ดูแลระบบ</p>
        <button onClick={() => supabase.auth.signOut()}>
          ออกจากระบบ
        </button>
      </div>
    )
  }

  if (profile.role === 'QC') {
  return <QCDashboard profile={profile} />
}

return (
  <div style={{ padding: 40, textAlign: 'center' }}>
    <h2>TEM QC Management System</h2>
    <p>ยินดีต้อนรับ {profile.full_name}</p>
    <p>ตำแหน่ง: {profile.role}</p>
    <p>Dashboard สำหรับบทบาทนี้จะพัฒนาในขั้นตอนถัดไป</p>
    <button onClick={() => supabase.auth.signOut()}>
      ออกจากระบบ
    </button>
  </div>
)
}

export default App
