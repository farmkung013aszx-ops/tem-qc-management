
import { useState } from 'react'
import { supabase } from '../../supabase'
import '../../styles/QC.css'

function QCOrder({ profile, wireType, onBack, onViewOrders }) {
  const [orderNo, setOrderNo] = useState('')
  const [customer, setCustomer] = useState('')
  const [wireSize, setWireSize] = useState('')
  const [lotNo, setLotNo] = useState('')
  const [quantity, setQuantity] = useState('')

  // ค่า Standard ตามใบสั่งผลิตของลูกค้า
  const [wireSpacingStandard, setWireSpacingStandard] = useState('')
  const [widthStandard, setWidthStandard] = useState('')
  const [lengthStandard, setLengthStandard] = useState('')

  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('')

  const wireSizes =
    wireType === 'CDR'
      ? Array.from({ length: 23 }, (_, i) => (2 + i * 0.5).toFixed(2))
      : Array.from({ length: 23 }, (_, i) => (3 + i * 0.5).toFixed(2))

  async function handleSubmit(e) {
    e.preventDefault()

    if (loading) return

    setLoading(true)
    setMessage('')
    setMessageType('')

    try {
      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser()

      if (authError) throw authError

      if (!user) {
        throw new Error('กรุณาเข้าสู่ระบบใหม่อีกครั้ง')
      }

      const { error } = await supabase
        .from('orders')
        .insert([
          {
            order_no: orderNo.trim(),
            customer: customer.trim(),
            wire_type: wireType,
            wire_size: Number(wireSize),
            lot_no: lotNo.trim(),
            quantity: Number(quantity),

            // บันทึกค่า Standard ของแต่ละ Order
            wire_spacing_standard: Number(wireSpacingStandard),
            width_standard: Number(widthStandard),
            length_standard: Number(lengthStandard),

            created_by: user.id
          }
        ])

      if (error) throw error

      setMessage('บันทึกข้อมูล Order สำเร็จแล้ว')
      setMessageType('success')

      setOrderNo('')
      setCustomer('')
      setWireSize('')
      setLotNo('')
      setQuantity('')
      setWireSpacingStandard('')
      setWidthStandard('')
      setLengthStandard('')

    } catch (error) {
      console.error('Save Order Error:', error)
      setMessage(error.message || 'ไม่สามารถบันทึกข้อมูลได้')
      setMessageType('error')

    } finally {
      setLoading(false)
    }
  }

  function handleViewOrders() {
    alert('ปุ่มดูรายการ Order ทำงานแล้ว')

    if (typeof onViewOrders === 'function') {
      onViewOrders()
    } else {
      alert('ไม่พบคำสั่ง onViewOrders จาก App.jsx')
    }
  }

  return (
    <main className="qc-dashboard">
      <header className="qc-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>ระบบตรวจสอบคุณภาพลวด Wire Mesh</p>
        </div>

        <button
          className="qc-logout"
          onClick={onBack}
          disabled={loading}
        >
          กลับหน้าหลัก
        </button>
      </header>

      <section className="qc-content">
        <div className="qc-welcome">
          <h2>กรอกข้อมูล Order</h2>
          <p>ผู้ใช้งาน: {profile?.full_name || 'QC'}</p>
          <p>
            ประเภทลวด: <strong>{wireType}</strong>
          </p>
        </div>

        <form className="qc-order-form" onSubmit={handleSubmit}>
          <label>เลขที่ Order</label>
          <input
            value={orderNo}
            onChange={(e) => setOrderNo(e.target.value)}
            required
            placeholder="กรอกเลขที่ Order"
            disabled={loading}
          />

          <label>ชื่อลูกค้า</label>
          <input
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            required
            placeholder="กรอกชื่อลูกค้า"
            disabled={loading}
          />

          <label>ขนาดลวด (mm)</label>
          <select
            value={wireSize}
            onChange={(e) => setWireSize(e.target.value)}
            required
            disabled={loading}
          >
            <option value="">-- เลือกขนาดลวด --</option>
            {wireSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>

          <label>Lot No.</label>
          <input
            value={lotNo}
            onChange={(e) => setLotNo(e.target.value)}
            required
            placeholder="กรอก Lot No."
            disabled={loading}
          />

          <label>จำนวนผลิต</label>
          <input
            type="number"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
            placeholder="กรอกจำนวนผลิต"
            disabled={loading}
          />

          <hr />

          <h3>ค่า Standard ตามใบสั่งผลิต</h3>
          <p>
            กรอกค่ามาตรฐานตามข้อกำหนดของลูกค้า หน่วยเป็น mm
          </p>

          <label>Wire Spacing Standard (mm)</label>
          <input
            type="number"
            min="0"
            step="0.001"
            value={wireSpacingStandard}
            onChange={(e) => setWireSpacingStandard(e.target.value)}
            required
            placeholder="กรอกค่า Wire Spacing"
            disabled={loading}
          />

          <label>Width Standard (mm)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={widthStandard}
            onChange={(e) => setWidthStandard(e.target.value)}
            required
            placeholder="กรอกค่า Width"
            disabled={loading}
          />

          <label>Length Standard (mm)</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={lengthStandard}
            onChange={(e) => setLengthStandard(e.target.value)}
            required
            placeholder="กรอกค่า Length"
            disabled={loading}
          />

          {message && (
            <div
              style={{
                padding: '12px',
                marginTop: '12px',
                borderRadius: '8px',
                backgroundColor:
                  messageType === 'success' ? '#dcfce7' : '#fee2e2',
                color:
                  messageType === 'success' ? '#166534' : '#991b1b'
              }}
              role="alert"
            >
              {message}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันข้อมูล Order'}
          </button>

          <button
            type="button"
            onClick={handleViewOrders}
            disabled={loading}
          >
            ดูรายการ Order
          </button>
        </form>
      </section>
    </main>
  )
}

export default QCOrder
