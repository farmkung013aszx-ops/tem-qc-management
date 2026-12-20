import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../supabase'
import '../../styles/QC.css'

function SupervisorQCDashboard({ profile, onLogout }) {
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState(null)
  const [filter, setFilter] = useState('PENDING')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadData = useCallback(async () => {
    if (profile?.role !== 'Supervisor QC') {
      setError('บัญชีนี้ไม่มีสิทธิ์เข้าถึงหน้า Supervisor QC')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      // โหลดข้อมูลผลตรวจหลักก่อน ข้อมูลส่วนนี้จำเป็นต่อการแสดงคำขออนุมัติ
      const { data: inspections, error: inspectionError } = await supabase
        .from('qc_inspections')
        .select(
          'id, order_id, wire_diameter, wire_spacing, width, length, weight, appearance, inspection_result, inspected_by, approval_status, reviewed_by, reviewed_at, revision_reason, created_at'
        )
        .order('created_at', { ascending: false })

      if (inspectionError) throw inspectionError

      const rows = inspections || []
      const orderIds = [...new Set(rows.map(item => item.order_id).filter(Boolean))]
      const userIds = [
        ...new Set(
          rows.flatMap(item => [item.inspected_by, item.reviewed_by]).filter(Boolean)
        ),
      ]

      let orderMap = {}
      let nameMap = {}

      // ข้อมูล Order เป็นข้อมูลเสริม หากอ่านไม่ได้ก็ยังต้องแสดงรายการ QC
      if (orderIds.length > 0) {
        const { data, error: orderError } = await supabase
          .from('orders')
          .select('id, order_no, customer, wire_type, wire_size, lot_no, quantity')
          .in('id', orderIds)

        if (orderError) {
          console.error('Supervisor QC: โหลดข้อมูล orders ไม่สำเร็จ:', orderError)
        } else {
          orderMap = Object.fromEntries((data || []).map(item => [item.id, item]))
        }
      }

      // ชื่อผู้ตรวจ/ผู้อนุมัติเป็นข้อมูลเสริม ไม่ควรทำให้รายการอนุมัติหายไป
      if (userIds.length > 0) {
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds)

        if (profileError) {
          console.error('Supervisor QC: โหลดข้อมูล profiles ไม่สำเร็จ:', profileError)
        } else {
          nameMap = Object.fromEntries((data || []).map(item => [item.id, item.full_name]))
        }
      }

      const enriched = rows.map(item => ({
        ...item,
        order: orderMap[item.order_id] || null,
        inspectorName: nameMap[item.inspected_by] || '-',
        reviewerName: nameMap[item.reviewed_by] || '-',
      }))

      setItems(enriched)
      setSelected(current =>
        current ? enriched.find(item => item.id === current.id) || null : null
      )
    } catch (loadError) {
      console.error('Supervisor QC load error:', loadError)
      setError('โหลดข้อมูลผลตรวจ QC ไม่สำเร็จ: ' + loadError.message)
      setItems([])
      setSelected(null)
    } finally {
      setLoading(false)
    }
  }, [profile?.role])

  useEffect(() => {
    loadData()
  }, [loadData])

  const counts = useMemo(
    () => ({
      pending: items.filter(item => item.approval_status === 'PENDING').length,
      approved: items.filter(item => item.approval_status === 'APPROVED').length,
      revision: items.filter(item => item.approval_status === 'REVISION_REQUIRED').length,
    }),
    [items]
  )

  const visibleItems = useMemo(
    () =>
      filter === 'ALL'
        ? items
        : items.filter(item => item.approval_status === filter),
    [items, filter]
  )

  const dateText = value =>
    value
      ? new Date(value).toLocaleString('th-TH', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : '-'

  const resultText = value => (value === 'FAIL' ? 'NG' : value || '-')

  async function review(action) {
    if (!selected || saving) return

    if (profile?.role !== 'Supervisor QC') {
      setError('ไม่มีสิทธิ์ดำเนินการ')
      return
    }

    if (action === 'REVISION_REQUIRED' && !reason.trim()) {
      setError('กรุณาระบุเหตุผลที่ส่งกลับแก้ไข')
      return
    }

    const confirmMessage =
      action === 'APPROVED'
        ? 'ยืนยันอนุมัติผลตรวจรายการนี้หรือไม่?'
        : 'ยืนยันส่งผลตรวจกลับแก้ไขหรือไม่?'

    if (!window.confirm(confirmMessage)) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const { error: reviewError } = await supabase.rpc('review_qc_inspection', {
        p_inspection_id: selected.id,
        p_action: action,
        p_reason: action === 'REVISION_REQUIRED' ? reason.trim() : null,
      })

      if (reviewError) throw reviewError

      setMessage(
        action === 'APPROVED'
          ? 'อนุมัติผลตรวจเรียบร้อยแล้ว'
          : 'ส่งผลตรวจกลับแก้ไขเรียบร้อยแล้ว'
      )
      setReason('')
      await loadData()
    } catch (reviewError) {
      console.error('Supervisor QC review error:', reviewError)
      setError('ดำเนินการไม่สำเร็จ: ' + reviewError.message)
    } finally {
      setSaving(false)
    }
  }

  if (profile?.role !== 'Supervisor QC') {
    return (
      <main className="qc-dashboard">
        <section className="qc-content">
          <h2>ไม่มีสิทธิ์เข้าถึง</h2>
        </section>
      </main>
    )
  }

  return (
    <main className="qc-dashboard">
      <header className="qc-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>Supervisor QC - ตรวจสอบและอนุมัติผลตรวจ</p>
        </div>
        <button
          type="button"
          className="qc-logout"
          onClick={onLogout}
          disabled={saving}
        >
          ออกจากระบบ
        </button>
      </header>

      <section className="qc-content">
        <div className="qc-welcome">
          <h2>Supervisor QC Dashboard</h2>
          <p>หัวหน้า QC: {profile?.full_name || '-'}</p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 15,
          }}
        >
          <div className="qc-order-form">
            <h2 style={{ color: '#d97706' }}>{counts.pending}</h2>
            <p>รออนุมัติ</p>
          </div>
          <div className="qc-order-form">
            <h2 style={{ color: '#16a34a' }}>{counts.approved}</h2>
            <p>อนุมัติแล้ว</p>
          </div>
          <div className="qc-order-form">
            <h2 style={{ color: '#dc2626' }}>{counts.revision}</h2>
            <p>ส่งกลับแก้ไข</p>
          </div>
        </div>

        <div className="qc-order-form">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <h3>รายการตรวจสอบ QC</h3>
            <button type="button" onClick={loadData} disabled={loading || saving}>
              {loading ? 'กำลังโหลด...' : 'รีเฟรชข้อมูล'}
            </button>
          </div>

          <label htmlFor="supervisor-filter">กรองตามสถานะ</label>
          <select
            id="supervisor-filter"
            value={filter}
            onChange={event => setFilter(event.target.value)}
            style={{
              display: 'block',
              width: '100%',
              maxWidth: 320,
              padding: 10,
              margin: '8px 0 16px',
            }}
          >
            <option value="PENDING">รออนุมัติ</option>
            <option value="APPROVED">อนุมัติแล้ว</option>
            <option value="REVISION_REQUIRED">ส่งกลับแก้ไข</option>
            <option value="ALL">ทั้งหมด</option>
          </select>

          {error && <p style={{ color: '#dc2626' }}>{error}</p>}
          {message && <p style={{ color: '#16a34a' }}>{message}</p>}
          {loading && <p>กำลังโหลดรายการตรวจ...</p>}

          {!loading && !error && visibleItems.length === 0 && (
            <p>ไม่พบรายการตรวจในสถานะนี้</p>
          )}

          {!loading && visibleItems.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  minWidth: 850,
                  borderCollapse: 'collapse',
                }}
              >
                <thead>
                  <tr>
                    <th>วันที่ตรวจ</th>
                    <th>Order No.</th>
                    <th>Customer</th>
                    <th>Lot No.</th>
                    <th>ผลตรวจ</th>
                    <th>สถานะ</th>
                    <th>ผู้ตรวจ</th>
                    <th>รายละเอียด</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.map(item => (
                    <tr key={item.id}>
                      <td>{dateText(item.created_at)}</td>
                      <td>{item.order?.order_no || '-'}</td>
                      <td>{item.order?.customer || '-'}</td>
                      <td>{item.order?.lot_no || '-'}</td>
                      <td>{resultText(item.inspection_result)}</td>
                      <td>{item.approval_status || '-'}</td>
                      <td>{item.inspectorName}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(item)
                            setReason('')
                            setError('')
                            setMessage('')
                          }}
                        >
                          ตรวจสอบ
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selected && (
          <div className="qc-order-form">
            <h3>รายละเอียดผลตรวจ QC</h3>
            <p><strong>Order No.:</strong> {selected.order?.order_no || '-'}</p>
            <p><strong>Customer:</strong> {selected.order?.customer || '-'}</p>
            <p><strong>Wire Type:</strong> {selected.order?.wire_type || '-'}</p>
            <p><strong>Wire Size:</strong> {selected.order?.wire_size ?? '-'} mm</p>
            <p><strong>Lot No.:</strong> {selected.order?.lot_no || '-'}</p>
            <p><strong>Quantity:</strong> {selected.order?.quantity ?? '-'}</p>
            <hr />
            <p><strong>Wire Diameter:</strong> {selected.wire_diameter ?? '-'} mm</p>
            <p><strong>Wire Spacing:</strong> {selected.wire_spacing ?? '-'} mm</p>
            <p><strong>Width:</strong> {selected.width ?? '-'} mm</p>
            <p><strong>Length:</strong> {selected.length ?? '-'} mm</p>
            <p><strong>Weight:</strong> {selected.weight ?? '-'}</p>
            <p><strong>Appearance:</strong> {selected.appearance || '-'}</p>
            <p><strong>ผลตรวจรวม:</strong> {resultText(selected.inspection_result)}</p>
            <p><strong>ผู้ตรวจ:</strong> {selected.inspectorName}</p>
            <p><strong>วันที่ตรวจ:</strong> {dateText(selected.created_at)}</p>
            <p><strong>สถานะอนุมัติ:</strong> {selected.approval_status || '-'}</p>
            {selected.revision_reason && (
              <p><strong>เหตุผลที่ส่งกลับ:</strong> {selected.revision_reason}</p>
            )}
            {selected.reviewed_at && (
              <p>
                <strong>ผู้อนุมัติ:</strong> {selected.reviewerName} |{' '}
                {dateText(selected.reviewed_at)}
              </p>
            )}

            {selected.approval_status === 'PENDING' ? (
              <div style={{ marginTop: 16 }}>
                <label htmlFor="revision-reason">
                  เหตุผลที่ส่งกลับแก้ไข (กรอกเมื่อเลือกส่งกลับ)
                </label>
                <textarea
                  id="revision-reason"
                  rows={3}
                  value={reason}
                  onChange={event => setReason(event.target.value)}
                  disabled={saving}
                  placeholder="ระบุเหตุผลที่ต้องแก้ไข..."
                  style={{ width: '100%', padding: 10, marginTop: 8 }}
                />
                <div
                  style={{
                    display: 'flex',
                    gap: 10,
                    flexWrap: 'wrap',
                    marginTop: 12,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => review('APPROVED')}
                    disabled={saving}
                  >
                    {saving ? 'กำลังดำเนินการ...' : 'อนุมัติผลตรวจ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => review('REVISION_REQUIRED')}
                    disabled={saving}
                    style={{ backgroundColor: '#b45309', color: '#fff' }}
                  >
                    ส่งกลับแก้ไข
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    disabled={saving}
                  >
                    ปิดรายละเอียด
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setSelected(null)}>
                ปิดรายละเอียด
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  )
}

export default SupervisorQCDashboard
