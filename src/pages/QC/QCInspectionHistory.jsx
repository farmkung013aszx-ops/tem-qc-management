
import { useEffect, useState } from 'react'
import { supabase } from '../../supabase'
import '../../styles/QC.css'

function QCInspectionHistory({ profile, order, onBack }) {
  const [inspections, setInspections] = useState([])
  const [inspectorNames, setInspectorNames] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // ตัวกรองข้อมูล
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [resultFilter, setResultFilter] = useState('ALL')

  useEffect(() => {
    if (order?.id) {
      fetchHistory()
    } else {
      setLoading(false)
      setError('ไม่พบข้อมูล Order')
    }
  }, [order?.id])

  async function fetchHistory() {
    if (!order?.id) return

    setLoading(true)
    setError('')

    try {
      const { data, error } = await supabase
        .from('qc_inspections')
        .select(`
          id,
          wire_diameter,
          wire_spacing,
          width,
          length,
          inspection_result,
          inspected_by,
          created_at
        `)
        .eq('order_id', order.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      const records = data || []
      setInspections(records)

      const userIds = [
        ...new Set(
          records
            .map(item => item.inspected_by)
            .filter(Boolean)
        )
      ]

      if (userIds.length > 0) {
        const { data: users, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds)

        if (!profileError) {
          const nameMap = {}

          ;(users || []).forEach(user => {
            nameMap[user.id] = user.full_name
          })

          setInspectorNames(nameMap)
        }
      } else {
        setInspectorNames({})
      }

    } catch (error) {
      setError('โหลดประวัติไม่สำเร็จ: ' + error.message)
      setInspections([])
    } finally {
      setLoading(false)
    }
  }

  function formatDate(date) {
    if (!date) return '-'

    return new Date(date).toLocaleString('th-TH', {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
  }

  // แปลงวันที่เป็น YYYY-MM-DD ตามเวลาท้องถิ่น
  function getLocalDate(date) {
    const value = new Date(date)

    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, '0')
    const day = String(value.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
  }

  // คำนวณ Tolerance ของ Wire Diameter
  function getDiameterTolerance(size) {
    const value = Number(size)

    if (!Number.isFinite(value)) return null
    if (value >= 2 && value <= 7) return 0.08
    if (value >= 8 && value <= 13) return 0.10

    return null
  }

  // คำนวณผลตรวจแต่ละรายการ
  function calculateResult(measured, standard, tolerance) {
    if (
      measured === null ||
      measured === undefined ||
      standard === null ||
      standard === undefined ||
      measured === '' ||
      standard === '' ||
      tolerance === null ||
      tolerance === undefined ||
      !Number.isFinite(Number(measured)) ||
      !Number.isFinite(Number(standard))
    ) {
      return '-'
    }

    return Math.abs(Number(measured) - Number(standard)) <= tolerance
      ? 'PASS'
      : 'NG'
  }

  function ResultText({ result }) {
    return (
      <strong
        style={{
          color:
            result === 'PASS'
              ? '#16a34a'
              : result === 'NG'
                ? '#dc2626'
                : '#64748b'
        }}
      >
        {result}
      </strong>
    )
  }

  const diameterTolerance = getDiameterTolerance(order?.wire_size)

  // กรองข้อมูลตามวันที่และผลตรวจ
  const filteredInspections = inspections.filter(item => {
    const inspectionDate = getLocalDate(item.created_at)

    const matchStartDate =
      !startDate || inspectionDate >= startDate

    const matchEndDate =
      !endDate || inspectionDate <= endDate

    const matchResult =
      resultFilter === 'ALL' ||
      (resultFilter === 'PASS' && item.inspection_result === 'PASS') ||
      (resultFilter === 'NG' && item.inspection_result === 'FAIL')

    return matchStartDate && matchEndDate && matchResult
  })

  // สรุปผลตามข้อมูลที่ผ่านตัวกรอง
  const totalCount = filteredInspections.length

  const passCount = filteredInspections.filter(
    item => item.inspection_result === 'PASS'
  ).length

  const ngCount = filteredInspections.filter(
    item => item.inspection_result === 'FAIL'
  ).length

  function clearFilters() {
    setStartDate('')
    setEndDate('')
    setResultFilter('ALL')
  }

  return (
    <main className="qc-dashboard">
      <header className="qc-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>QC Inspection History - ประวัติผลตรวจ</p>
        </div>

        <button
          className="qc-logout"
          onClick={onBack}
        >
          กลับหน้าบันทึกผลตรวจ
        </button>
      </header>

      <section className="qc-content">
        <div className="qc-welcome">
          <h2>ประวัติผลตรวจ QC</h2>
          <p>ผู้ใช้งาน: {profile?.full_name || '-'}</p>
        </div>

        {/* ข้อมูล Order */}
        <div className="qc-order-form">
          <h3>ข้อมูล Order</h3>

          <p>Order No.: {order?.order_no || '-'}</p>
          <p>Customer: {order?.customer || '-'}</p>
          <p>Wire Type: {order?.wire_type || '-'}</p>
          <p>Wire Size: {order?.wire_size ?? '-'} mm</p>
          <p>Lot No.: {order?.lot_no || '-'}</p>
          <p>Quantity: {order?.quantity ?? '-'}</p>

          <hr />

          <h3>ค่า Standard และเกณฑ์ตรวจ</h3>

          <p>
            Wire Diameter: ±{diameterTolerance ?? '-'} mm
          </p>

          <p>
            Wire Spacing: {order?.wire_spacing_standard ?? '-'} mm (±10 mm)
          </p>

          <p>
            Width: {order?.width_standard ?? '-'} mm (±10 mm)
          </p>

          <p>
            Length: {order?.length_standard ?? '-'} mm (±10 mm)
          </p>
        </div>

        {/* สรุปผลตรวจ */}
        <div className="qc-order-form">
          <h3>สรุปผลการตรวจสอบ</h3>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '15px',
              marginTop: '15px'
            }}
          >
            <div style={{
              padding: '20px',
              background: '#eff6ff',
              borderRadius: '10px',
              textAlign: 'center'
            }}>
              <h2 style={{ color: '#2563eb' }}>
                {totalCount}
              </h2>
              <p>จำนวนครั้งที่ตรวจ</p>
            </div>

            <div style={{
              padding: '20px',
              background: '#f0fdf4',
              borderRadius: '10px',
              textAlign: 'center'
            }}>
              <h2 style={{ color: '#16a34a' }}>
                {passCount}
              </h2>
              <p>PASS</p>
            </div>

            <div style={{
              padding: '20px',
              background: '#fef2f2',
              borderRadius: '10px',
              textAlign: 'center'
            }}>
              <h2 style={{ color: '#dc2626' }}>
                {ngCount}
              </h2>
              <p>NG</p>
            </div>
          </div>
        </div>

        {/* ตัวกรองประวัติ */}
        <div className="qc-order-form">
          <h3>ค้นหาและกรองประวัติการตรวจ</h3>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '15px',
            marginTop: '15px'
          }}>
            <div>
              <label>วันที่เริ่มต้น</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  marginTop: '5px'
                }}
              />
            </div>

            <div>
              <label>วันที่สิ้นสุด</label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={e => setEndDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  marginTop: '5px'
                }}
              />
            </div>

            <div>
              <label>ผลการตรวจ</label>
              <select
                value={resultFilter}
                onChange={e => setResultFilter(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  marginTop: '5px'
                }}
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="PASS">PASS</option>
                <option value="NG">NG</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={clearFilters}
            style={{ marginTop: '15px' }}
          >
            ล้างตัวกรอง
          </button>
        </div>

        {/* ตารางประวัติ */}
        <div className="qc-order-form">
          <h3>รายการประวัติการตรวจ</h3>

          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading}
          >
            {loading ? 'กำลังโหลด...' : 'รีเฟรชประวัติ'}
          </button>

          {loading && (
            <p>กำลังโหลดประวัติผลตรวจ...</p>
          )}

          {error && (
            <p style={{ color: 'red' }}>{error}</p>
          )}

          {!loading && !error && inspections.length === 0 && (
            <p>ยังไม่มีประวัติผลตรวจสำหรับ Order นี้</p>
          )}

          {!loading && !error && inspections.length > 0 && (
            <>
              <p style={{ marginTop: '15px' }}>
                พบข้อมูล {filteredInspections.length} รายการ
                จากทั้งหมด {inspections.length} รายการ
              </p>

              {filteredInspections.length === 0 ? (
                <p>ไม่พบข้อมูลตามเงื่อนไขที่เลือก</p>
              ) : (
                <div style={{
                  overflowX: 'auto',
                  marginTop: '16px'
                }}>
                  <table style={{
                    width: '100%',
                    minWidth: '1000px',
                    borderCollapse: 'collapse'
                  }}>
                    <thead>
                      <tr>
                        <th>วันที่ตรวจ</th>
                        <th>Wire Diameter</th>
                        <th>ผล</th>
                        <th>Wire Spacing</th>
                        <th>ผล</th>
                        <th>Width</th>
                        <th>ผล</th>
                        <th>Length</th>
                        <th>ผล</th>
                        <th>ผลรวม</th>
                        <th>ผู้ตรวจ</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredInspections.map(item => {
                        const diameterResult = calculateResult(
                          item.wire_diameter,
                          order?.wire_size,
                          diameterTolerance
                        )

                        const spacingResult = calculateResult(
                          item.wire_spacing,
                          order?.wire_spacing_standard,
                          10
                        )

                        const widthResult = calculateResult(
                          item.width,
                          order?.width_standard,
                          10
                        )

                        const lengthResult = calculateResult(
                          item.length,
                          order?.length_standard,
                          10
                        )

                        return (
                          <tr key={item.id}>
                            <td>{formatDate(item.created_at)}</td>

                            <td>{item.wire_diameter ?? '-'} mm</td>
                            <td>
                              <ResultText result={diameterResult} />
                            </td>

                            <td>{item.wire_spacing ?? '-'} mm</td>
                            <td>
                              <ResultText result={spacingResult} />
                            </td>

                            <td>{item.width ?? '-'} mm</td>
                            <td>
                              <ResultText result={widthResult} />
                            </td>

                            <td>{item.length ?? '-'} mm</td>
                            <td>
                              <ResultText result={lengthResult} />
                            </td>

                            <td>
                              <ResultText
                                result={
                                  item.inspection_result === 'PASS'
                                    ? 'PASS'
                                    : item.inspection_result === 'FAIL'
                                      ? 'NG'
                                      : '-'
                                }
                              />
                            </td>

                            <td>
                              {inspectorNames[item.inspected_by] ||
                                (item.inspected_by === profile?.id
                                  ? profile?.full_name
                                  : item.inspected_by || '-')}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <p>
            จำนวนครั้งที่ตรวจทั้งหมด: {inspections.length} ครั้ง
          </p>
        </div>
      </section>
    </main>
  )
}

export default QCInspectionHistory
