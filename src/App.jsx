
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import Login from './pages/Login.jsx'
import Admin from './pages/Admin.jsx'
import QCDashboard from './pages/QC/QCDashboard.jsx'
import QCOrder from './pages/QC/QCOrder.jsx'
import QCOrderList from './pages/QC/QCOrderList.jsx'
import QCInspection from './pages/QC/QCInspection.jsx'
import QCInspectionHistory from './pages/QC/QCInspectionHistory.jsx'
import SupervisorQCDashboard from './pages/SupervisorQC/SupervisorQCDashboard.jsx'
import SalesDashboard from './pages/SalesDashboard.jsx'

function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [currentPage, setCurrentPage] = useState('dashboard')
  const [selectedWireType, setSelectedWireType] = useState('')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [supervisorWorkspace, setSupervisorWorkspace] = useState('review')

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
        setCurrentPage('dashboard')
        setSelectedWireType('')
        setSelectedOrder(null)
        setSupervisorWorkspace('review')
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
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        กำลังตรวจสอบข้อมูล...
      </div>
    )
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
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        ไม่พบข้อมูลโปรไฟล์ผู้ใช้งาน
      </div>
    )
  }

  // Admin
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

  // ระบบฝ่ายขาย: ดูเฉพาะเอกสาร QC ที่ผ่านการอนุมัติแล้ว
  if (profile.role === 'Sales' || profile.role === 'ฝ่ายขาย') {
    return <SalesDashboard profile={profile} onLogout={() => supabase.auth.signOut()} />
  }

  // Supervisor QC: เลือกได้ทั้งระบบตรวจ QC และระบบตรวจสอบของ Supervisor
  if (
    profile.role === 'Supervisor QC' &&
    supervisorWorkspace === 'review'
  ) {
    return (
      <>
        <div style={{ padding: '18px 24px 12px' }}>
          <div style={{
            maxWidth: 1200,
            margin: '0 auto',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
          }}>
            <div style={{ minWidth: 220 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                เมนูการทำงาน
              </div>
              <div style={{ marginTop: 4, fontSize: 13, color: '#64748b' }}>
                เลือกเข้าสู่หน้าปฏิบัติงาน QC เพื่อสร้างใบงาน ตรวจวัด และดูประวัติ
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCurrentPage('dashboard')
                setSelectedWireType('')
                setSelectedOrder(null)
                setSupervisorWorkspace('qc')
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                minHeight: 44,
                padding: '10px 20px',
                border: 'none',
                borderRadius: 9,
                background: '#2563eb',
                color: '#ffffff',
                fontSize: 14,
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 2px 5px rgba(37, 99, 235, 0.2)',
              }}
            >
              <span aria-hidden="true">➜</span>
              เข้าสู่ระบบปฏิบัติงาน QC
            </button>
          </div>
        </div>
        <SupervisorQCDashboard
          profile={profile}
          onLogout={() => supabase.auth.signOut()}
        />
      </>
    )
  }

  // ใช้ workflow QC ชุดเดียวกันทั้งพนักงาน QC และ Supervisor QC
  if (
    profile.role === 'QC' ||
    (profile.role === 'Supervisor QC' && supervisorWorkspace === 'qc')
  ) {
    if (currentPage === 'order') {
      return (
        <QCOrder
          profile={profile}
          wireType={selectedWireType}
          onBack={() => setCurrentPage('dashboard')}
          onViewOrders={() => setCurrentPage('order-list')}
        />
      )
    }

    if (currentPage === 'order-list') {
      return (
        <QCOrderList
          profile={profile}
          onBack={() => setCurrentPage('order')}
          onSelectOrder={(order) => {
            setSelectedOrder(order)
            setCurrentPage('qc-check')
          }}
        />
      )
    }

    if (currentPage === 'qc-check') {
      return (
        <QCInspection
          profile={profile}
          order={selectedOrder}
          onBack={() => setCurrentPage('order-list')}
          onViewHistory={() => setCurrentPage('qc-history')}
        />
      )
    }

    if (currentPage === 'qc-history') {
      return (
        <QCInspectionHistory
          profile={profile}
          order={selectedOrder}
          onBack={() => setCurrentPage('qc-check')}
        />
      )
    }

    return (
      <>
        {profile.role === 'Supervisor QC' && (
          <div style={{ padding: '16px 24px 0' }}>
            <div style={{
              maxWidth: 1200,
              margin: '0 auto',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#334155' }}>
                พื้นที่ปฏิบัติงาน QC
              </div>
              <button
                type="button"
                onClick={() => {
                  setSupervisorWorkspace('review')
                  setCurrentPage('dashboard')
                  setSelectedWireType('')
                  setSelectedOrder(null)
                }}
                style={{
                  minHeight: 40,
                  padding: '9px 16px',
                  border: '1px solid #cbd5e1',
                  borderRadius: 8,
                  background: '#ffffff',
                  color: '#334155',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ← กลับหน้าตรวจสอบ Supervisor QC
              </button>
            </div>
          </div>
        )}
        <QCDashboard
          profile={profile}
          onContinue={(wireType) => {
            setSelectedWireType(wireType)
            setCurrentPage('order')
          }}
        />
      </>
    )
  }

  // บทบาทอื่นที่ยังไม่ได้พัฒนา Dashboard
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
