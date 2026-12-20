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

function getLocalDateKey(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function normalizeInspectionResult(value) {
  const result = String(value ?? '').trim().toUpperCase()

  if (result === 'PASS') return 'PASS'
  if (result === 'FAIL' || result === 'NG') return 'NG'

  return 'OTHER'
}

function Admin() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [selectedRoles, setSelectedRoles] = useState({})
  const [message, setMessage] = useState('')

  const [orders, setOrders] = useState([])
  const [inspections, setInspections] = useState([])
  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [dashboardMessage, setDashboardMessage] = useState('')

  // ตัวกรองวันที่สำหรับข้อมูลการตรวจ QC
  const [filterMode, setFilterMode] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [reportSearch, setReportSearch] = useState('')

  async function loadUsers() {
    setLoading(true)
    setMessage('')

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, is_admin, created_at')
      .order('created_at', { ascending: false })

    if (error) {
      setMessage('ไม่สามารถโหลดข้อมูลผู้ใช้ได้: ' + error.message)
      setUsers([])
    } else {
      setUsers(data || [])

      const roleMap = {}
      ;(data || []).forEach((user) => {
        roleMap[user.id] = user.role || ''
      })
      setSelectedRoles(roleMap)
    }

    setLoading(false)
  }

  async function loadDashboard() {
    setDashboardLoading(true)
    setDashboardMessage('')

    const { data: orderData, error: orderError } = await supabase
      .from('orders')
      .select('id, order_no, customer, wire_type, wire_size, wire_spacing_standard, width_standard, length_standard, created_at')
      .order('created_at', { ascending: false })

    const { data: inspectionData, error: inspectionError } = await supabase
      .from('qc_inspections')
      .select('id, order_id, wire_diameter, wire_spacing, width, length, inspection_result, created_at')
      .order('created_at', { ascending: false })

    if (orderError || inspectionError) {
      setDashboardMessage(
        orderError?.message || inspectionError?.message || 'โหลดข้อมูล Dashboard ไม่สำเร็จ'
      )
    }

    setOrders(orderData || [])
    setInspections(inspectionData || [])
    setDashboardLoading(false)
  }

  async function refreshAll() {
    await Promise.all([loadUsers(), loadDashboard()])
  }

  useEffect(() => {
    refreshAll()
  }, [])

  async function assignRole(userId) {
    const role = selectedRoles[userId]

    if (!role) {
      setMessage('กรุณาเลือกตำแหน่งก่อน')
      return
    }

    setSavingId(userId)
    setMessage('')

    const { error } = await supabase.rpc('assign_user_role', {
      p_user_id: userId,
      p_role: role,
    })

    if (error) {
      setMessage('บันทึกตำแหน่งไม่สำเร็จ: ' + error.message)
    } else {
      setMessage('บันทึกตำแหน่งเรียบร้อยแล้ว')
      await loadUsers()
    }

    setSavingId(null)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const todayKey = getLocalDateKey(new Date())
  const currentMonth = todayKey.slice(0, 7)

  const filteredInspections = inspections.filter((item) => {
    const inspectionDate = getLocalDateKey(item.created_at)

    if (!inspectionDate) return false
    if (filterMode === 'today') return inspectionDate === todayKey
    if (filterMode === 'month') return inspectionDate.startsWith(currentMonth)

    if (filterMode === 'custom') {
      if (dateFrom && inspectionDate < dateFrom) return false
      if (dateTo && inspectionDate > dateTo) return false
    }

    return true
  })

  const passCount = filteredInspections.filter(
    (item) => normalizeInspectionResult(item.inspection_result) === 'PASS'
  ).length

  const ngCount = filteredInspections.filter(
    (item) => normalizeInspectionResult(item.inspection_result) === 'NG'
  ).length

  // ใช้เฉพาะผลที่ระบุ PASS หรือ NG เป็นฐานในการคำนวณเปอร์เซ็นต์คุณภาพ
  const qualityResultCount = passCount + ngCount
  const inspectionCount = filteredInspections.length

  const getOrderStats = (orderId) => {
    const items = filteredInspections.filter((item) => item.order_id === orderId)

    return {
      pass: items.filter(
        (item) => normalizeInspectionResult(item.inspection_result) === 'PASS'
      ).length,
      ng: items.filter(
        (item) => normalizeInspectionResult(item.inspection_result) === 'NG'
      ).length,
      total: items.length,
    }
  }

  // สรุปผลตรวจเป็นรายวันตามตัวกรองวันที่ที่เลือก
  const dailyTrendMap = {}
  filteredInspections.forEach((item) => {
    const dayKey = getLocalDateKey(item.created_at)
    if (!dayKey) return

    if (!dailyTrendMap[dayKey]) {
      dailyTrendMap[dayKey] = { date: dayKey, pass: 0, ng: 0 }
    }

    const result = normalizeInspectionResult(item.inspection_result)
    if (result === 'PASS') {
      dailyTrendMap[dayKey].pass += 1
    } else if (result === 'NG') {
      dailyTrendMap[dayKey].ng += 1
    }
  })

  // จำกัดการแสดงผล 14 วันล่าสุด เพื่อให้กราฟอ่านง่าย
  const dailyTrend = Object.values(dailyTrendMap)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14)

  const trendMaxValue = Math.max(
    1,
    ...dailyTrend.map((item) => Math.max(item.pass, item.ng))
  )

  // พิกัดสำหรับกราฟเส้นแนวโน้มรายวัน (SVG) โดยไม่ต้องติดตั้งไลบรารีเพิ่ม
  const trendChartX = (index) =>
    dailyTrend.length === 1 ? 360 : 50 + (index * 620) / (dailyTrend.length - 1)
  const trendChartY = (value) => 202 - (value / trendMaxValue) * 160
  const passTrendPoints = dailyTrend
    .map((item, index) => `${trendChartX(index)},${trendChartY(item.pass)}`)
    .join(' ')
  const ngTrendPoints = dailyTrend
    .map((item, index) => `${trendChartX(index)},${trendChartY(item.ng)}`)
    .join(' ')

  const reportRows = filteredInspections
    .map((inspection) => {
      const order = orders.find((item) => item.id === inspection.order_id)
      return {
        id: inspection.id,
        date: getLocalDateKey(inspection.created_at),
        orderNo: order?.order_no || '-',
        customer: order?.customer || '-',
        wireType: order?.wire_type || '-',
        wireDiameter: inspection.wire_diameter,
        wireSpacing: inspection.wire_spacing,
        width: inspection.width,
        length: inspection.length,
        diameterCheck: (() => {
          const standard = Number(order?.wire_size)
          const measured = Number(inspection.wire_diameter)
          const tolerance =
            standard >= 2 && standard <= 7 ? 0.08 :
            standard >= 8 && standard <= 13 ? 0.10 : null

          if (
            tolerance === null ||
            inspection.wire_diameter == null ||
            !Number.isFinite(measured)
          ) return '-'

          return Math.abs(measured - standard) <= tolerance ? 'PASS' : 'NG'
        })(),
        spacingCheck: (() => {
          const standard = Number(order?.wire_spacing_standard)
          const measured = Number(inspection.wire_spacing)

          if (
            !(standard > 0) ||
            inspection.wire_spacing == null ||
            !Number.isFinite(measured)
          ) return '-'

          return Math.abs(measured - standard) <= 10 ? 'PASS' : 'NG'
        })(),
        widthCheck: (() => {
          const standard = Number(order?.width_standard)
          const measured = Number(inspection.width)

          if (
            !(standard > 0) ||
            inspection.width == null ||
            !Number.isFinite(measured)
          ) return '-'

          return Math.abs(measured - standard) <= 10 ? 'PASS' : 'NG'
        })(),
        lengthCheck: (() => {
          const standard = Number(order?.length_standard)
          const measured = Number(inspection.length)

          if (
            !(standard > 0) ||
            inspection.length == null ||
            !Number.isFinite(measured)
          ) return '-'

          return Math.abs(measured - standard) <= 10 ? 'PASS' : 'NG'
        })(),
        result: (() => {
          const result = normalizeInspectionResult(inspection.inspection_result)
          if (result === 'PASS') return 'PASS'
          if (result === 'NG') return 'NG'
          return inspection.inspection_result || '-'
        })(),
      }
    })
    .filter((row) => {
      const keyword = reportSearch.trim().toLowerCase()
      if (!keyword) return true
      return [row.orderNo, row.customer, row.wireType, row.result]
        .some((value) => String(value).toLowerCase().includes(keyword))
    })
    .sort((a, b) => b.date.localeCompare(a.date))

  const reportPassCount = reportRows.filter((row) => row.result === 'PASS').length
  const reportNgCount = reportRows.filter((row) => row.result === 'NG').length
  const reportResultCount = reportPassCount + reportNgCount
  const reportPassPercent = reportResultCount
    ? ((reportPassCount / reportResultCount) * 100).toFixed(1)
    : '0.0'

  function handleExportReport() {
    const header = [
      'วันที่ตรวจ',
      'เลขที่ Order',
      'ลูกค้า',
      'ประเภทลวด',
      'Wire Diameter (mm)',
      'ผล Diameter',
      'Wire Spacing (mm)',
      'ผล Spacing',
      'Width (mm)',
      'ผล Width',
      'Length (mm)',
      'ผล Length',
      'ผลตรวจรวม',
    ]
    const rows = reportRows.map((row) => [
      row.date,
      row.orderNo,
      row.customer,
      row.wireType,
      row.wireDiameter ?? '',
      row.diameterCheck,
      row.wireSpacing ?? '',
      row.spacingCheck,
      row.width ?? '',
      row.widthCheck,
      row.length ?? '',
      row.lengthCheck,
      row.result,
    ])
    const csv = [header, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\r\n')
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'TEM_QC_Report.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const passPercent = qualityResultCount
    ? (passCount / qualityResultCount) * 100
    : 0

  const qualityRingStyle = {
    background: qualityResultCount
      ? `conic-gradient(#16a34a 0% ${passPercent}%, #e2e8f0 ${passPercent}% 100%)`
      : '#e2e8f0',
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>ระบบจัดการผู้ใช้งานและ Dashboard ผู้บริหาร</p>
        </div>
        <button className="logout-btn" onClick={handleLogout}>
          ออกจากระบบ
        </button>
      </header>

      <main className="admin-content">
        <div className="admin-title-row">
          <h2>Admin Dashboard</h2>
          <button onClick={refreshAll} className="refresh-btn">
            รีเฟรชข้อมูล
          </button>
        </div>

        {dashboardMessage && (
          <div className="admin-message error">{dashboardMessage}</div>
        )}

        <section className="date-filter-card">
          <h3>ตัวกรองวันที่ตรวจสอบ QC</h3>

          <div className="date-filter-buttons">
            <button
              className={`date-filter-btn ${filterMode === 'all' ? 'active' : ''}`}
              onClick={() => setFilterMode('all')}
            >
              ทั้งหมด
            </button>
            <button
              className={`date-filter-btn ${filterMode === 'today' ? 'active' : ''}`}
              onClick={() => setFilterMode('today')}
            >
              วันนี้
            </button>
            <button
              className={`date-filter-btn ${filterMode === 'month' ? 'active' : ''}`}
              onClick={() => setFilterMode('month')}
            >
              เดือนนี้
            </button>
            <button
              className={`date-filter-btn ${filterMode === 'custom' ? 'active' : ''}`}
              onClick={() => setFilterMode('custom')}
            >
              กำหนดวันที่เอง
            </button>
          </div>

          {filterMode === 'custom' && (
            <div className="date-input-group">
              <div>
                <label htmlFor="date-from">ตั้งแต่วันที่</label>
                <input
                  id="date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                />
              </div>
              <div>
                <label htmlFor="date-to">ถึงวันที่</label>
                <input
                  id="date-to"
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                />
              </div>
              <button
                className="date-clear-btn"
                onClick={() => {
                  setDateFrom('')
                  setDateTo('')
                }}
              >
                ล้างวันที่
              </button>
            </div>
          )}

          {dateFrom && dateTo && dateFrom > dateTo && (
            <p className="admin-message error">
              วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด
            </p>
          )}

          <p className="date-filter-info">
            พบข้อมูลการตรวจสอบ {inspectionCount} รายการ
          </p>
        </section>

        <section className="admin-stats">
          <div className="stat-card">
            <span>จำนวน Order ทั้งหมด</span>
            <strong>{orders.length}</strong>
          </div>
          <div className="stat-card">
            <span>จำนวนตรวจสอบ</span>
            <strong>{inspectionCount}</strong>
          </div>
          <div className="stat-card">
            <span>PASS</span>
            <strong className="pass-text">{passCount}</strong>
          </div>
          <div className="stat-card">
            <span>NG</span>
            <strong className="ng-text">{ngCount}</strong>
          </div>
        </section>

        <section className="qc-charts">
          <div className="chart-card">
            <h3>กราฟเปรียบเทียบผลตรวจ PASS / NG</h3>
            {dashboardLoading ? (
              <p>กำลังโหลดข้อมูล...</p>
            ) : qualityResultCount === 0 ? (
              <p>ไม่มีข้อมูล PASS / NG ในช่วงวันที่เลือก</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '22px', padding: '14px 4px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
                    <strong className="pass-text">PASS</strong>
                    <strong>{passCount} รายการ ({passPercent.toFixed(1)}%)</strong>
                  </div>
                  <div style={{ height: '18px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${(passCount / qualityResultCount) * 100}%`, height: '100%', background: '#16a34a', borderRadius: '999px', transition: 'width 0.25s ease' }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
                    <strong className="ng-text">NG</strong>
                    <strong>{ngCount} รายการ ({((ngCount / qualityResultCount) * 100).toFixed(1)}%)</strong>
                  </div>
                  <div style={{ height: '18px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${(ngCount / qualityResultCount) * 100}%`, height: '100%', background: '#dc2626', borderRadius: '999px', transition: 'width 0.25s ease' }} />
                  </div>
                </div>
                <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>
                  รวมผลตรวจที่ระบุสถานะแล้ว {qualityResultCount} รายการ
                </p>
              </div>
            )}
          </div>

          <div className="chart-card">
            <h3>ผลตรวจแยกตาม Order</h3>
            {dashboardLoading ? (
              <p>กำลังโหลดข้อมูล...</p>
            ) : orders.length === 0 ? (
              <p>ยังไม่มีข้อมูล Order</p>
            ) : (
              <div className="bar-chart">
                {orders.map((order) => {
                  const stats = getOrderStats(order.id)
                  const maxValue = Math.max(stats.total, 1)

                  return (
                    <div className="bar-row" key={order.id}>
                      <div className="bar-label">
                        <strong>{order.order_no || '-'}</strong>
                        <span>PASS {stats.pass} / NG {stats.ng}</span>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-pass"
                          style={{ width: `${(stats.pass / maxValue) * 100}%` }}
                        />
                        <div
                          className="bar-ng"
                          style={{ width: `${(stats.ng / maxValue) * 100}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="chart-card">
            <h3>กราฟเปอร์เซ็นต์คุณภาพ QC</h3>
            {dashboardLoading ? (
              <p>กำลังโหลดข้อมูล...</p>
            ) : qualityResultCount === 0 ? (
              <p>ไม่มีข้อมูลสำหรับคำนวณอัตราการผ่าน QC</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px', padding: '8px 0' }}>
                <div
                  role="img"
                  aria-label={`อัตราการผ่าน QC ${passPercent.toFixed(1)} เปอร์เซ็นต์`}
                  style={{
                    ...qualityRingStyle,
                    width: '190px',
                    height: '190px',
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <div style={{
                    width: '142px',
                    height: '142px',
                    borderRadius: '50%',
                    background: '#fff',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    boxShadow: 'inset 0 0 0 1px #e2e8f0',
                  }}>
                    <strong style={{ fontSize: '30px', lineHeight: 1.2, color: '#166534' }}>
                      {passPercent.toFixed(1)}%
                    </strong>
                    <span style={{ fontSize: '13px', color: '#64748b' }}>อัตราผ่าน QC</span>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '18px', fontSize: '13px' }}>
                  <span className="pass-text">PASS: {passCount}</span>
                  <span className="ng-text">NG: {ngCount}</span>
                </div>
                <p style={{ margin: 0, color: '#64748b', fontSize: '13px', textAlign: 'center' }}>
                  คำนวณจาก PASS ÷ (PASS + NG) × 100
                </p>
              </div>
            )}
          </div>
        </section>

        <section
          className="admin-section"
          style={{ marginTop: '24px' }}
        >
          <h3>แนวโน้มผลตรวจ QC รายวัน (14 วันล่าสุด)</h3>
          <p style={{ color: '#64748b', marginTop: '-6px', marginBottom: '18px' }}>
            กราฟนี้ใช้ข้อมูลตามตัวกรองวันที่ด้านบน
          </p>

          {dashboardLoading ? (
            <p>กำลังโหลดข้อมูล...</p>
          ) : dailyTrend.length === 0 ? (
            <p>ไม่มีข้อมูลการตรวจสอบในช่วงวันที่เลือก</p>
          ) : (
            <>
              <div style={{ width: '100%', overflowX: 'auto', padding: '8px 0' }}>
                <svg
                  viewBox="0 0 720 250"
                  role="img"
                  aria-label="กราฟแนวโน้มจำนวนผลตรวจ PASS และ NG รายวัน"
                  style={{ width: '100%', minWidth: '620px', height: 'auto', display: 'block' }}
                >
                  {[0, 1, 2, 3].map((tick) => {
                    const y = 202 - (tick / 3) * 160
                    const value = Math.round((tick / 3) * trendMaxValue)
                    return (
                      <g key={tick}>
                        <line x1="48" y1={y} x2="678" y2={y} stroke="#e2e8f0" strokeWidth="1" />
                        <text x="36" y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">
                          {value}
                        </text>
                      </g>
                    )
                  })}

                  <polyline
                    points={passTrendPoints}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={ngTrendPoints}
                    fill="none"
                    stroke="#dc2626"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {dailyTrend.map((item, index) => {
                    const x = trendChartX(index)
                    return (
                      <g key={item.date}>
                        <circle cx={x} cy={trendChartY(item.pass)} r="4.5" fill="#16a34a">
                          <title>{`${item.date} - PASS ${item.pass}`}</title>
                        </circle>
                        <circle cx={x} cy={trendChartY(item.ng)} r="4.5" fill="#dc2626">
                          <title>{`${item.date} - NG ${item.ng}`}</title>
                        </circle>
                        <text x={x} y="228" textAnchor="middle" fontSize="10" fill="#475569">
                          {item.date.slice(8, 10)}/{item.date.slice(5, 7)}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', marginTop: '8px', fontSize: '13px', color: '#475569' }}>
                <span>
                  <i style={{ display: 'inline-block', width: '10px', height: '10px', background: '#16a34a', borderRadius: '50%', marginRight: '6px' }} />
                  PASS
                </span>
                <span>
                  <i style={{ display: 'inline-block', width: '10px', height: '10px', background: '#dc2626', borderRadius: '50%', marginRight: '6px' }} />
                  NG
                </span>
              </div>
            </>
          )}
        </section>

        <section className="admin-section">
          <h3>สรุปผลตรวจสอบตาม Order</h3>
          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order No.</th>
                  <th>Customer</th>
                  <th>ประเภทลวด</th>
                  <th>PASS</th>
                  <th>NG</th>
                  <th>รวมตรวจ</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const stats = getOrderStats(order.id)
                  return (
                    <tr key={order.id}>
                      <td>{order.order_no || '-'}</td>
                      <td>{order.customer || '-'}</td>
                      <td>{order.wire_type || '-'}</td>
                      <td className="pass-text">{stats.pass}</td>
                      <td className="ng-text">{stats.ng}</td>
                      <td>{stats.total}</td>
                    </tr>
                  )
                })}
                {orders.length === 0 && (
                  <tr><td colSpan="6">ไม่มีข้อมูล Order</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-section qc-report-section">
          <h3>รายงานผลตรวจ QC (QC Report)</h3>
          <p style={{ color: '#64748b', marginTop: '-6px' }}>
            รายงานนี้ใช้ช่วงวันที่จากตัวกรองด้านบน และค้นหาข้อมูลเพิ่มเติมได้
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', margin: '16px 0' }}>
            <input
              type="search"
              value={reportSearch}
              onChange={(event) => setReportSearch(event.target.value)}
              placeholder="ค้นหาเลข Order / ลูกค้า / ประเภทลวด / ผลตรวจ"
              aria-label="ค้นหารายงาน QC"
              style={{ flex: '1 1 280px', minWidth: '220px', padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '7px' }}
            />
            <button className="refresh-btn" onClick={handleExportReport} disabled={reportRows.length === 0}>
              ส่งออก Excel (CSV)
            </button>
            <button className="refresh-btn" onClick={() => window.print()}>
              พิมพ์ / บันทึก PDF
            </button>
          </div>

          <div className="admin-stats" style={{ marginBottom: '18px' }}>
            <div className="stat-card">
              <span>รายการในรายงาน</span>
              <strong>{reportRows.length}</strong>
            </div>
            <div className="stat-card">
              <span>PASS</span>
              <strong className="pass-text">{reportPassCount}</strong>
            </div>
            <div className="stat-card">
              <span>NG</span>
              <strong className="ng-text">{reportNgCount}</strong>
            </div>
            <div className="stat-card">
              <span>อัตราผ่าน</span>
              <strong>{reportPassPercent}%</strong>
            </div>
          </div>

          <div className="table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>วันที่ตรวจ</th>
                  <th>เลขที่ Order</th>
                  <th>ลูกค้า</th>
                  <th>ประเภทลวด</th>
                  <th>Wire Diameter (mm)</th>
                  <th>ผล Diameter</th>
                  <th>Wire Spacing (mm)</th>
                  <th>ผล Spacing</th>
                  <th>Width (mm)</th>
                  <th>ผล Width</th>
                  <th>Length (mm)</th>
                  <th>ผล Length</th>
                  <th>ผลตรวจรวม</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.date}</td>
                    <td>{row.orderNo}</td>
                    <td>{row.customer}</td>
                    <td>{row.wireType}</td>
                    <td>{row.wireDiameter ?? '-'}</td>
                    <td className={row.diameterCheck === 'PASS' ? 'pass-text' : row.diameterCheck === 'NG' ? 'ng-text' : ''}>
                      {row.diameterCheck}
                    </td>
                    <td>{row.wireSpacing ?? '-'}</td>
                    <td className={row.spacingCheck === 'PASS' ? 'pass-text' : row.spacingCheck === 'NG' ? 'ng-text' : ''}>
                      {row.spacingCheck}
                    </td>
                    <td>{row.width ?? '-'}</td>
                    <td className={row.widthCheck === 'PASS' ? 'pass-text' : row.widthCheck === 'NG' ? 'ng-text' : ''}>
                      {row.widthCheck}
                    </td>
                    <td>{row.length ?? '-'}</td>
                    <td className={row.lengthCheck === 'PASS' ? 'pass-text' : row.lengthCheck === 'NG' ? 'ng-text' : ''}>
                      {row.lengthCheck}
                    </td>
                    <td className={row.result === 'PASS' ? 'pass-text' : row.result === 'NG' ? 'ng-text' : ''}>
                      {row.result}
                    </td>
                  </tr>
                ))}
                {reportRows.length === 0 && (
                  <tr><td colSpan="13">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-section">
          <h3>จัดการผู้ใช้งาน</h3>
          {message && <div className="admin-message">{message}</div>}

          {loading ? (
            <p>กำลังโหลดข้อมูลผู้ใช้...</p>
          ) : (
            <div className="table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ชื่อผู้ใช้งาน</th>
                    <th>Email</th>
                    <th>ตำแหน่ง</th>
                    <th>สถานะ Admin</th>
                    <th>จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>{user.full_name || '-'}</td>
                      <td>{user.email || '-'}</td>
                      <td>
                        <select
                          value={selectedRoles[user.id] || ''}
                          onChange={(event) =>
                            setSelectedRoles((previous) => ({
                              ...previous,
                              [user.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">เลือกตำแหน่ง</option>
                          {roles.map((role) => (
                            <option key={role.value} value={role.value}>
                              {role.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>{user.is_admin ? 'Admin' : 'User'}</td>
                      <td>
                        <button
                          className="save-role-btn"
                          disabled={savingId === user.id}
                          onClick={() => assignRole(user.id)}
                        >
                          {savingId === user.id ? 'กำลังบันทึก...' : 'บันทึก'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && (
                    <tr><td colSpan="5">ไม่มีข้อมูลผู้ใช้งาน</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default Admin
