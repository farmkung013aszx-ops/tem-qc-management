
import { useState } from 'react'
import { supabase } from '../../supabase'
import '../../styles/QC.css'

function QCDashboard({ profile }) {
  const [wireType, setWireType] = useState('')

  async function handleLogout() {
    await supabase.auth.signOut()
  }

  return (
    <main className="qc-dashboard">

      {/* Header */}
      <header className="qc-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>ระบบตรวจสอบคุณภาพลวด Wire Mesh</p>
        </div>

        <button
          className="qc-logout"
          onClick={handleLogout}
        >
          ออกจากระบบ
        </button>
      </header>

      {/* กรอบสีขาว */}
      <section
        className="qc-content"
        style={{
          background: '#ffffff',
          maxWidth: '900px',
          width: 'calc(100% - 40px)',
          margin: '30px auto',
          padding: '35px',
          borderRadius: '18px',
          boxShadow: '0 5px 20px rgba(0,0,0,0.12)',
          boxSizing: 'border-box'
        }}
      >

        {/* Welcome */}
        <div className="qc-welcome">
          <h2>
            ยินดีต้อนรับ {profile?.full_name || 'QC'}
          </h2>
          <p>เลือกประเภทลวดเพื่อเริ่มการทดสอบคุณภาพ</p>
        </div>

        {/* เลือกประเภทลวด */}
        <div className="wire-selection">

          <button
            className={`wire-card ${wireType === 'CDR' ? 'selected' : ''}`}
            onClick={() => setWireType('CDR')}
          >
            <span className="wire-code">CDR</span>
            <strong>ลวดชนิดผิวเรียบ</strong>
            <span>ขนาด 2.00 - 13.00 mm</span>
            <small>เลือกเพื่อตรวจสอบคุณภาพลวด CDR</small>
          </button>

          <button
            className={`wire-card ${wireType === 'CDD' ? 'selected' : ''}`}
            onClick={() => setWireType('CDD')}
          >
            <span className="wire-code">CDD</span>
            <strong>ลวดชนิดข้ออ้อย</strong>
            <span>ขนาด 3.00 - 14.00 mm</span>
            <small>เลือกเพื่อตรวจสอบคุณภาพลวด CDD</small>
          </button>

        </div>

        {/* ปุ่มดำเนินการต่อ */}
        {wireType && (
          <div className="qc-next">
            <p>
              ประเภทลวดที่เลือก: <strong>{wireType}</strong>
            </p>

            <button
              onClick={() =>
                alert('ขั้นตอนถัดไปจะเป็นหน้ากรอกข้อมูล Order')
              }
            >
              ดำเนินการต่อ
            </button>
          </div>
        )}

      </section>

    </main>
  )
}

export default QCDashboard
