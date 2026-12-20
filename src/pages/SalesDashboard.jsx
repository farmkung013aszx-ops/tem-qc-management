import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import '../styles/QC.css'

function SalesDashboard({ profile, onLogout }) {
  const [documents, setDocuments] = useState([])
  const [dispatches, setDispatches] = useState([])
  const [deliveries, setDeliveries] = useState([])
  const [deliveryRef, setDeliveryRef] = useState('')
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  })
  const [deliveryQuantity, setDeliveryQuantity] = useState('')
  const [deliveryStatus, setDeliveryStatus] = useState('PLANNED')
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [selected, setSelected] = useState(null)
  const [search, setSearch] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [emailOpened, setEmailOpened] = useState(false)

  const dateText = value => value
    ? new Date(value).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })
    : '-'

  const loadData = useCallback(async () => {
    if (!(profile?.role === 'Sales' || profile?.role === 'ฝ่ายขาย')) {
      setError('บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบฝ่ายขาย')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    try {
      const { data: inspections, error: inspectionError } = await supabase
        .from('qc_inspections')
        .select('id, order_id, wire_diameter, wire_spacing, width, length, weight, appearance, inspection_result, inspected_by, approval_status, reviewed_by, reviewed_at, created_at')
        .eq('approval_status', 'APPROVED')
        .order('reviewed_at', { ascending: false })

      if (inspectionError) throw inspectionError

      const rows = inspections || []
      const orderIds = [...new Set(rows.map(row => row.order_id).filter(Boolean))]
      const userIds = [...new Set(rows.flatMap(row => [row.inspected_by, row.reviewed_by]).filter(Boolean))]

      let orderMap = {}
      let nameMap = {}

      if (orderIds.length) {
        const { data, error: orderError } = await supabase
          .from('orders')
          .select('id, order_no, customer, wire_type, wire_size, lot_no, quantity')
          .in('id', orderIds)
        if (orderError) throw orderError
        orderMap = Object.fromEntries((data || []).map(row => [row.id, row]))
      }

      if (userIds.length) {
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', userIds)
        if (profileError) {
          console.warn('Sales: unable to load QC names', profileError)
        } else {
          nameMap = Object.fromEntries((data || []).map(row => [row.id, row.full_name]))
        }
      }

      const enriched = rows
        .map(row => ({
          ...row,
          order: orderMap[row.order_id] || null,
          inspectorName: nameMap[row.inspected_by] || '-',
          reviewerName: nameMap[row.reviewed_by] || '-',
        }))
        .filter(row => row.order)

      const { data: sentRows, error: dispatchError } = await supabase
        .from('sales_document_dispatches')
        .select('id, qc_inspection_id, order_id, recipient_email, sent_by, sent_at, notes')
        .order('sent_at', { ascending: false })

      if (dispatchError) throw dispatchError

      const { data: deliveryRows, error: deliveryError } = await supabase
        .from('sales_delivery_records')
        .select('id, qc_inspection_id, order_id, delivery_ref, delivery_date, quantity, status, notes, recorded_by, created_at')
        .order('delivery_date', { ascending: false })
      if (deliveryError) throw deliveryError

      setDocuments(enriched)
      setDispatches(sentRows || [])
      setDeliveries(deliveryRows || [])
      setSelected(current => current ? enriched.find(row => row.id === current.id) || null : null)
    } catch (loadError) {
      console.error('Sales dashboard load error:', loadError)
      setError('โหลดเอกสารฝ่ายขายไม่สำเร็จ: ' + loadError.message)
      setDocuments([])
      setDispatches([])
      setDeliveries([])
    } finally {
      setLoading(false)
    }
  }, [profile?.role])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredDocuments = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return documents
    return documents.filter(row =>
      [row.order?.order_no, row.order?.customer, row.order?.lot_no, row.order?.wire_type]
        .some(value => String(value || '').toLowerCase().includes(keyword))
    )
  }, [documents, search])

  const selectedDispatches = selected
    ? dispatches.filter(row => row.qc_inspection_id === selected.id)
    : []

  function openEmailDraft() {
    if (!selected || selected.approval_status !== 'APPROVED') {
      setError('ส่งได้เฉพาะเอกสารที่ผ่านการอนุมัติแล้ว')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      setError('กรุณากรอกอีเมลลูกค้าให้ถูกต้อง')
      return
    }

    const subject = `เอกสารผลตรวจสอบคุณภาพ ${selected.order.order_no || ''}`
    const body = [
      `เรียน ${selected.order.customer || 'ลูกค้า'}`,
      '',
      'ขอนำส่งเอกสารผลตรวจสอบคุณภาพสำหรับรายการด้านล่าง',
      `Order No.: ${selected.order.order_no || '-'}`,
      `Lot No.: ${selected.order.lot_no || '-'}`,
      `ผลตรวจ: ${selected.inspection_result || '-'}`,
      '',
      'กรุณาดาวน์โหลดเอกสาร PDF จากระบบและแนบไปกับอีเมลฉบับนี้ก่อนส่ง',
      '',
      'ขอแสดงความนับถือ',
      profile?.full_name || 'ฝ่ายขาย',
    ].join('\n')

    window.location.href = `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    setEmailOpened(true)
    setError('')
    setMessage('เปิดโปรแกรมอีเมลแล้ว กรุณาแนบไฟล์ PDF ที่ดาวน์โหลดและกดส่งในโปรแกรมอีเมลก่อนกลับมาบันทึก')
  }

  async function recordDispatch() {
    if (!selected || selected.approval_status !== 'APPROVED' || saving) return
    if (!emailOpened) {
      setError('กรุณาเปิดอีเมลและส่งเอกสารให้ลูกค้าก่อน แล้วจึงบันทึกการส่ง')
      return
    }
    if (!window.confirm('ยืนยันว่าคุณส่งอีเมลพร้อมแนบเอกสาร PDF ให้ลูกค้าเรียบร้อยแล้วใช่หรือไม่?')) return

    setSaving(true)
    setError('')
    setMessage('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!authData?.user) throw new Error('กรุณาเข้าสู่ระบบใหม่')

      const { error: insertError } = await supabase
        .from('sales_document_dispatches')
        .insert({
          qc_inspection_id: selected.id,
          order_id: selected.order_id,
          recipient_email: recipientEmail.trim(),
          sent_by: authData.user.id,
          notes: notes.trim() || null,
        })
      if (insertError) throw insertError

      setMessage('บันทึกประวัติการส่งเอกสารแล้ว')
      setRecipientEmail('')
      setNotes('')
      setEmailOpened(false)
      await loadData()
    } catch (saveError) {
      console.error('Sales dispatch save error:', saveError)
      setError('บันทึกประวัติการส่งไม่สำเร็จ: ' + saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function recordDelivery() {
    if (!selected || selected.approval_status !== 'APPROVED' || saving) return
    if (!deliveryRef.trim()) {
      setError('กรุณากรอกเลขที่เอกสารส่งมอบ')
      return
    }
    if (!deliveryDate) {
      setError('กรุณาเลือกวันที่ส่งมอบ')
      return
    }
    if (!deliveryQuantity || Number(deliveryQuantity) <= 0) {
      setError('กรุณากรอกจำนวนสินค้าที่ส่งมอบให้ถูกต้อง')
      return
    }

    setSaving(true)
    setError('')
    setMessage('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!authData?.user) throw new Error('กรุณาเข้าสู่ระบบใหม่')

      const { error: insertError } = await supabase
        .from('sales_delivery_records')
        .insert({
          qc_inspection_id: selected.id,
          order_id: selected.order_id,
          delivery_ref: deliveryRef.trim(),
          delivery_date: deliveryDate,
          quantity: Number(deliveryQuantity),
          status: deliveryStatus,
          notes: deliveryNotes.trim() || null,
          recorded_by: authData.user.id,
        })
      if (insertError) throw insertError

      setMessage('บันทึกข้อมูลการส่งมอบสินค้าแล้ว')
      setDeliveryRef('')
      setDeliveryQuantity('')
      setDeliveryStatus('PLANNED')
      setDeliveryNotes('')
      await loadData()
    } catch (saveError) {
      console.error('Sales delivery save error:', saveError)
      setError('บันทึกข้อมูลส่งมอบไม่สำเร็จ: ' + saveError.message)
    } finally {
      setSaving(false)
    }
  }

  function printPdf() {
    if (!selected || selected.approval_status !== 'APPROVED') return
    window.print()
  }

  if (!(profile?.role === 'Sales' || profile?.role === 'ฝ่ายขาย')) {
    return <main className="qc-dashboard"><section className="qc-content"><h2>ไม่มีสิทธิ์เข้าถึง</h2></section></main>
  }

  return (
    <main className="qc-dashboard">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #sales-print-area, #sales-print-area * { visibility: visible !important; }
          #sales-print-area {
            display: block !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            padding: 24px !important;
            color: #111827 !important;
            background: #fff !important;
          }
          #sales-print-area h1, #sales-print-area h2 { color: #111827 !important; }
          .sales-no-print { display: none !important; }
        }
      `}</style>

      <header className="qc-header sales-no-print">
        <div>
          <h1>TEM QC Management System</h1>
          <p>Sales - จัดการเอกสารผลตรวจและการส่งมอบสินค้า</p>
        </div>
        <button type="button" className="qc-logout" onClick={onLogout}>ออกจากระบบ</button>
      </header>

      <section className="qc-content sales-no-print">
        <div className="qc-welcome">
          <h2>ระบบงานฝ่ายขาย</h2>
          <p>ผู้ใช้งาน: {profile?.full_name || '-'}</p>
          <p>แสดงเฉพาะเอกสารผลตรวจที่ Supervisor QC อนุมัติแล้ว</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <div className="qc-order-form"><h2>{documents.length}</h2><p>เอกสารอนุมัติแล้ว</p></div>
          <div className="qc-order-form"><h2>{dispatches.length}</h2><p>ประวัติการส่งเอกสาร</p></div>
          <div className="qc-order-form"><h2>{new Set(dispatches.map(row => row.order_id)).size}</h2><p>Order ที่มีการส่งเอกสาร</p></div>
        </div>

        <div className="qc-order-form">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h3>เอกสารผลตรวจที่พร้อมส่งลูกค้า</h3>
            <button type="button" onClick={loadData} disabled={loading || saving}>{loading ? 'กำลังโหลด...' : 'รีเฟรชข้อมูล'}</button>
          </div>
          <label htmlFor="sales-search">ค้นหา Order / ลูกค้า / Lot No.</label>
          <input id="sales-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="พิมพ์คำค้นหา..." />
          {error && <p style={{ color: '#dc2626' }}>{error}</p>}
          {message && <p style={{ color: '#15803d' }}>{message}</p>}
          {loading && <p>กำลังโหลดเอกสาร...</p>}
          {!loading && !error && filteredDocuments.length === 0 && <p>ไม่พบเอกสารที่ผ่านการอนุมัติ</p>}
          {!loading && filteredDocuments.length > 0 && (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 760, borderCollapse: 'collapse' }}>
                <thead><tr><th>Order No.</th><th>ลูกค้า</th><th>Lot No.</th><th>ประเภทลวด</th><th>วันที่อนุมัติ</th><th>การส่งเอกสาร</th><th>รายละเอียด</th></tr></thead>
                <tbody>
                  {filteredDocuments.map(row => (
                    <tr key={row.id}>
                      <td>{row.order.order_no || '-'}</td>
                      <td>{row.order.customer || '-'}</td>
                      <td>{row.order.lot_no || '-'}</td>
                      <td>{row.order.wire_type || '-'}</td>
                      <td>{dateText(row.reviewed_at)}</td>
                      <td>{dispatches.some(sent => sent.qc_inspection_id === row.id) ? 'มีประวัติส่งแล้ว' : 'ยังไม่บันทึกการส่ง'}</td>
                      <td><button type="button" onClick={() => { setSelected(row); setError(''); setMessage(''); setEmailOpened(false); setRecipientEmail(''); setNotes('') }}>เปิดเอกสาร</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="qc-order-form">
          <h3>ประวัติการส่งเอกสาร</h3>
          {dispatches.length === 0 ? <p>ยังไม่มีประวัติการส่งเอกสาร</p> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 650, borderCollapse: 'collapse' }}>
                <thead><tr><th>วันที่ส่ง</th><th>Order No.</th><th>อีเมลผู้รับ</th><th>หมายเหตุ</th></tr></thead>
                <tbody>
                  {dispatches.map(row => {
                    const doc = documents.find(item => item.id === row.qc_inspection_id)
                    return <tr key={row.id}><td>{dateText(row.sent_at)}</td><td>{doc?.order?.order_no || row.order_id}</td><td>{row.recipient_email}</td><td>{row.notes || '-'}</td></tr>
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="qc-order-form">
          <h3>เอกสารที่เกี่ยวข้องกับการส่งมอบสินค้า</h3>
          {deliveries.length === 0 ? <p>ยังไม่มีข้อมูลเอกสารส่งมอบที่บันทึกไว้</p> : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 780, borderCollapse: 'collapse' }}>
                <thead><tr><th>วันที่ส่งมอบ</th><th>เลขที่เอกสาร</th><th>Order No.</th><th>Lot No.</th><th>จำนวน</th><th>สถานะ</th><th>หมายเหตุ</th></tr></thead>
                <tbody>
                  {deliveries.map(row => {
                    const doc = documents.find(item => item.id === row.qc_inspection_id)
                    return (
                      <tr key={row.id}>
                        <td>{row.delivery_date || '-'}</td>
                        <td>{row.delivery_ref}</td>
                        <td>{doc?.order?.order_no || row.order_id}</td>
                        <td>{doc?.order?.lot_no || '-'}</td>
                        <td>{row.quantity ?? '-'}</td>
                        <td>{({ PLANNED: 'เตรียมส่ง', READY: 'พร้อมส่ง', SHIPPED: 'จัดส่งแล้ว', DELIVERED: 'ส่งมอบสำเร็จ', CANCELLED: 'ยกเลิก' })[row.status] || row.status}</td>
                        <td>{row.notes || '-'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {selected && (
        <section className="qc-content sales-no-print">
          <div className="qc-order-form">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h3>จัดการเอกสารผลตรวจ</h3>
              <button type="button" onClick={() => setSelected(null)}>ปิดรายละเอียด</button>
            </div>
            <p><strong>สถานะ:</strong> APPROVED — อนุมัติแล้ว</p>
            <p><strong>Order:</strong> {selected.order.order_no} | <strong>ลูกค้า:</strong> {selected.order.customer}</p>
            <p><strong>Lot No.:</strong> {selected.order.lot_no || '-'} | <strong>จำนวน:</strong> {selected.order.quantity ?? '-'}</p>
            <p><strong>ผู้อนุมัติ:</strong> {selected.reviewerName} | <strong>วันที่อนุมัติ:</strong> {dateText(selected.reviewed_at)}</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
              <button type="button" onClick={printPdf}>ดาวน์โหลด / บันทึก PDF</button>
            </div>
            <hr />
            <h3>ส่งเอกสารให้ลูกค้าทางอีเมล</h3>
            <p style={{ color: '#64748b' }}>ดาวน์โหลด PDF ก่อน จากนั้นเปิดอีเมล แนบไฟล์ PDF และกดส่งในโปรแกรมอีเมลของคุณ</p>
            <label htmlFor="sales-recipient">อีเมลลูกค้า</label>
            <input id="sales-recipient" type="email" value={recipientEmail} onChange={event => { setRecipientEmail(event.target.value); setEmailOpened(false) }} placeholder="customer@example.com" />
            <label htmlFor="sales-notes">หมายเหตุการส่ง (ถ้ามี)</label>
            <textarea id="sales-notes" rows={2} value={notes} onChange={event => setNotes(event.target.value)} placeholder="เช่น เอกสารประกอบการส่งมอบ..." />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
              <button type="button" onClick={openEmailDraft} disabled={!recipientEmail.trim()}>เปิดอีเมลเพื่อส่ง</button>
              <button type="button" onClick={recordDispatch} disabled={!emailOpened || saving}>{saving ? 'กำลังบันทึก...' : 'ยืนยันว่าจัดส่งแล้ว / บันทึกประวัติ'}</button>
            </div>
            <hr />
            <h3>บันทึกเอกสารที่เกี่ยวข้องกับการส่งมอบสินค้า</h3>
            <label htmlFor="sales-delivery-ref">เลขที่เอกสารส่งมอบ / Delivery No.</label>
            <input id="sales-delivery-ref" value={deliveryRef} onChange={event => setDeliveryRef(event.target.value)} placeholder="กรอกเลขที่เอกสารส่งมอบ" />
            <label htmlFor="sales-delivery-date">วันที่ส่งมอบ</label>
            <input id="sales-delivery-date" type="date" value={deliveryDate} onChange={event => setDeliveryDate(event.target.value)} />
            <label htmlFor="sales-delivery-quantity">จำนวนสินค้าที่ส่งมอบ</label>
            <input id="sales-delivery-quantity" type="number" min="0.01" step="any" value={deliveryQuantity} onChange={event => setDeliveryQuantity(event.target.value)} placeholder="กรอกจำนวน" />
            <label htmlFor="sales-delivery-status">สถานะการส่งมอบ</label>
            <select id="sales-delivery-status" value={deliveryStatus} onChange={event => setDeliveryStatus(event.target.value)}>
              <option value="PLANNED">เตรียมส่ง</option>
              <option value="READY">พร้อมส่ง</option>
              <option value="SHIPPED">จัดส่งแล้ว</option>
              <option value="DELIVERED">ส่งมอบสำเร็จ</option>
              <option value="CANCELLED">ยกเลิก</option>
            </select>
            <label htmlFor="sales-delivery-notes">หมายเหตุ</label>
            <textarea id="sales-delivery-notes" rows={2} value={deliveryNotes} onChange={event => setDeliveryNotes(event.target.value)} placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)" />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
              <button type="button" onClick={recordDelivery} disabled={saving}>{saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลส่งมอบ'}</button>
            </div>
            <p style={{ color: '#64748b', marginTop: 8 }}>ข้อมูลส่งมอบจะเชื่อมกับ Order, Lot No. และเอกสาร QC ที่ผ่านการอนุมัติฉบับนี้</p>
          </div>
        </section>
      )}

      {selected && (
        <section id="sales-print-area" style={{ display: 'none' }}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <h1>TEM QC MANAGEMENT SYSTEM</h1>
            <h2>เอกสารผลการตรวจสอบคุณภาพ</h2>
            <p>QUALITY INSPECTION REPORT</p>
          </div>
          <p><strong>Order No.:</strong> {selected.order.order_no || '-'}</p>
          <p><strong>Customer:</strong> {selected.order.customer || '-'}</p>
          <p><strong>Wire Type:</strong> {selected.order.wire_type || '-'}</p>
          <p><strong>Wire Size:</strong> {selected.order.wire_size ?? '-'} mm</p>
          <p><strong>Lot No.:</strong> {selected.order.lot_no || '-'}</p>
          <p><strong>Quantity:</strong> {selected.order.quantity ?? '-'}</p>
          <hr />
          <h3>ผลการตรวจสอบ</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th style={{ border: '1px solid #555', padding: 8 }}>รายการ</th><th style={{ border: '1px solid #555', padding: 8 }}>ผลตรวจ</th><th style={{ border: '1px solid #555', padding: 8 }}>หน่วย</th></tr></thead>
            <tbody>
              <tr><td style={{ border: '1px solid #555', padding: 8 }}>Wire Diameter</td><td style={{ border: '1px solid #555', padding: 8 }}>{selected.wire_diameter ?? '-'}</td><td style={{ border: '1px solid #555', padding: 8 }}>mm</td></tr>
              <tr><td style={{ border: '1px solid #555', padding: 8 }}>Wire Spacing</td><td style={{ border: '1px solid #555', padding: 8 }}>{selected.wire_spacing ?? '-'}</td><td style={{ border: '1px solid #555', padding: 8 }}>mm</td></tr>
              <tr><td style={{ border: '1px solid #555', padding: 8 }}>Width</td><td style={{ border: '1px solid #555', padding: 8 }}>{selected.width ?? '-'}</td><td style={{ border: '1px solid #555', padding: 8 }}>mm</td></tr>
              <tr><td style={{ border: '1px solid #555', padding: 8 }}>Length</td><td style={{ border: '1px solid #555', padding: 8 }}>{selected.length ?? '-'}</td><td style={{ border: '1px solid #555', padding: 8 }}>mm</td></tr>
              <tr><td style={{ border: '1px solid #555', padding: 8 }}>Weight</td><td style={{ border: '1px solid #555', padding: 8 }}>{selected.weight ?? '-'}</td><td style={{ border: '1px solid #555', padding: 8 }}>-</td></tr>
              <tr><td style={{ border: '1px solid #555', padding: 8 }}>Appearance</td><td style={{ border: '1px solid #555', padding: 8 }} colSpan={2}>{selected.appearance || '-'}</td></tr>
            </tbody>
          </table>
          <h3>สรุปผล: {selected.inspection_result === 'PASS' ? 'PASS' : selected.inspection_result || '-'}</h3>
          <p>ผู้ตรวจ: {selected.inspectorName}</p>
          <p>วันที่ตรวจ: {dateText(selected.created_at)}</p>
          <p>ผู้อนุมัติ: {selected.reviewerName}</p>
          <p>วันที่อนุมัติ: {dateText(selected.reviewed_at)}</p>
          <p style={{ marginTop: 48 }}>เอกสารนี้อ้างอิงจากผลตรวจ QC ที่ผ่านการอนุมัติในระบบ TEM QC Management System</p>
        </section>
      )}
    </main>
  )
}

export default SalesDashboard
