
import { useState } from 'react'
import { supabase } from '../../supabase'
import '../../styles/QC.css'

function QCInspection({ profile, order, onBack, onViewHistory }) {
  const [wireDiameter, setWireDiameter] = useState('')
  const [wireSpacing, setWireSpacing] = useState('')
  const [width, setWidth] = useState('')
  const [length, setLength] = useState('')

  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('')

  // ค่า Standard จาก Order
  const standardSize = Number(order?.wire_size)
  const standardSpacing = Number(order?.wire_spacing_standard)
  const standardWidth = Number(order?.width_standard)
  const standardLength = Number(order?.length_standard)

  // เกณฑ์ Wire Diameter
  function getTolerance(size) {
    if (size >= 2 && size <= 7) return 0.08
    if (size >= 8 && size <= 13) return 0.10
    return null
  }

  const diameterTolerance = getTolerance(standardSize)

  // ฟังก์ชันคำนวณผลตรวจ
  function calculateResult(measured, standard, tolerance) {
    if (measured === '') return null

    const measuredValue = Number(measured)

    if (!Number.isFinite(measuredValue) || measuredValue < 0) {
      return null
    }

    const deviation = Math.abs(measuredValue - standard)

    return {
      measured: measuredValue,
      deviation,
      lower: standard - tolerance,
      upper: standard + tolerance,
      result: deviation <= tolerance ? 'PASS' : 'NG'
    }
  }

  // คำนวณ Wire Diameter
  const diameterCheck =
    diameterTolerance !== null
      ? calculateResult(
          wireDiameter,
          standardSize,
          diameterTolerance
        )
      : null

  // คำนวณ Wire Spacing
  const spacingCheck =
    Number.isFinite(standardSpacing) && standardSpacing > 0
      ? calculateResult(wireSpacing, standardSpacing, 0.10)
      : null

  // คำนวณ Width
  const widthCheck =
    Number.isFinite(standardWidth) && standardWidth > 0
      ? calculateResult(width, standardWidth, 0.10)
      : null

  // คำนวณ Length
  const lengthCheck =
    Number.isFinite(standardLength) && standardLength > 0
      ? calculateResult(length, standardLength, 10)
      : null

  // ตรวจว่าทุกช่องมีผลคำนวณแล้วหรือยัง
  const allChecked =
    diameterCheck !== null &&
    spacingCheck !== null &&
    widthCheck !== null &&
    lengthCheck !== null

  // ผลรวม
  const overallResult = allChecked
    ? (
        diameterCheck.result === 'PASS' &&
        spacingCheck.result === 'PASS' &&
        widthCheck.result === 'PASS' &&
        lengthCheck.result === 'PASS'
      )
      ? 'PASS'
      : 'NG'
    : ''

  // แสดงผลตรวจแต่ละรายการ
  function ResultBox({ title, standard, check, tolerance }) {
    return (
      <div style={{
        marginTop: '10px',
        marginBottom: '20px',
        padding: '15px',
        background: '#f1f5f9',
        borderRadius: '8px'
      }}>
        <strong>{title}</strong>

        <p>Standard: {standard.toFixed(2)} mm</p>
        <p>Tolerance: ±{tolerance.toFixed(2)} mm</p>
        <p>
          ช่วงที่ยอมรับได้: {(standard - tolerance).toFixed(2)}
          {' - '}
          {(standard + tolerance).toFixed(2)} mm
        </p>

        {check ? (
          <>
            <p>ค่าที่วัดได้: {check.measured.toFixed(3)} mm</p>
            <p>ค่าคลาดเคลื่อน: {check.deviation.toFixed(3)} mm</p>

            <div style={{
              marginTop: '10px',
              padding: '12px',
              borderRadius: '6px',
              textAlign: 'center',
              fontWeight: 'bold',
              fontSize: '20px',
              color: 'white',
              backgroundColor:
                check.result === 'PASS' ? '#16a34a' : '#dc2626'
            }}>
              {check.result === 'PASS' ? 'PASS - ผ่าน' : 'NG - ไม่ผ่าน'}
            </div>
          </>
        ) : (
          <p>กรอกค่าที่วัดได้เพื่อคำนวณผลตรวจ</p>
        )}
      </div>
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()

    if (loading) return

    if (!order?.id) {
      setMessage('ไม่พบข้อมูล Order')
      setMessageType('error')
      return
    }

    if (!allChecked) {
      setMessage('กรุณากรอกค่าตรวจให้ครบทุกช่อง')
      setMessageType('error')
      return
    }

    setLoading(true)
    setMessage('')
    setMessageType('')

    try {
      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser()

      if (userError) throw userError

      if (!user) {
        throw new Error('กรุณาเข้าสู่ระบบใหม่')
      }

      const { error } = await supabase
        .from('qc_inspections')
        .insert({
          order_id: order.id,
          wire_diameter: diameterCheck.measured,
          wire_spacing: spacingCheck.measured,
          width: widthCheck.measured,
          length: lengthCheck.measured,

          // ฐานข้อมูลเดิมใช้ PASS / FAIL
          inspection_result:
            overallResult === 'PASS' ? 'PASS' : 'FAIL',

          inspected_by: user.id
        })

      if (error) throw error

      setMessage(
        overallResult === 'PASS'
          ? 'บันทึกผลตรวจ QC สำเร็จ - PASS'
          : 'บันทึกผลตรวจ QC สำเร็จ - NG'
      )
      setMessageType('success')

      setWireDiameter('')
      setWireSpacing('')
      setWidth('')
      setLength('')

    } catch (error) {
      console.error('Save QC Error:', error)
      setMessage('บันทึกไม่สำเร็จ: ' + error.message)
      setMessageType('error')

    } finally {
      setLoading(false)
    }
  }

  if (!order) {
    return (
      <main className="qc-dashboard">
        <h2>ไม่พบข้อมูล Order</h2>
        <button type="button" onClick={onBack}>
          กลับรายการ Order
        </button>
      </main>
    )
  }

  return (
    <main className="qc-dashboard">
      <header className="qc-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>QC Inspection - บันทึกผลตรวจสอบคุณภาพ</p>
        </div>

        <button
          type="button"
          className="qc-logout"
          onClick={onBack}
          disabled={loading}
        >
          กลับรายการ Order
        </button>
      </header>

      <section className="qc-content">
        <div className="qc-welcome">
          <h2>บันทึกผลตรวจ QC</h2>
          <p>ผู้ตรวจสอบ: {profile?.full_name}</p>
        </div>

        <div className="qc-order-form">
          <h3>ข้อมูล Order</h3>
          <p>Order No.: {order.order_no}</p>
          <p>Customer: {order.customer}</p>
          <p>Wire Type: {order.wire_type}</p>
          <p>Wire Size: {order.wire_size} mm</p>
          <p>Lot No.: {order.lot_no}</p>
          <p>Quantity: {order.quantity}</p>
        </div>

        <form className="qc-order-form" onSubmit={handleSubmit}>
          <h3>รายการตรวจสอบคุณภาพ</h3>

          <label>1. Wire Diameter - ขนาดลวด (mm)</label>
          <input
            type="number"
            step="0.001"
            min="0"
            value={wireDiameter}
            onChange={(e) => setWireDiameter(e.target.value)}
            required
            disabled={loading}
          />

          {diameterTolerance !== null ? (
            <ResultBox
              title="ผลตรวจ Wire Diameter"
              standard={standardSize}
              check={diameterCheck}
              tolerance={diameterTolerance}
            />
          ) : (
            <p style={{ color: '#dc2626' }}>
              ไม่พบเกณฑ์ตรวจสอบ Wire Diameter สำหรับขนาดนี้
            </p>
          )}

          <label>2. Wire Spacing - ระยะห่างระหว่างลวด (mm)</label>
          <input
            type="number"
            step="0.001"
            min="0"
            value={wireSpacing}
            onChange={(e) => setWireSpacing(e.target.value)}
            required
            disabled={loading}
          />

          <ResultBox
            title="ผลตรวจ Wire Spacing"
            standard={standardSpacing}
            check={spacingCheck}
            tolerance={0.10}
          />

          <label>3. Width - ความกว้าง (mm)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={width}
            onChange={(e) => setWidth(e.target.value)}
            required
            disabled={loading}
          />

          <ResultBox
            title="ผลตรวจ Width"
            standard={standardWidth}
            check={widthCheck}
            tolerance={0.10}
          />

          <label>4. Length - ความยาว (mm)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={length}
            onChange={(e) => setLength(e.target.value)}
            required
            disabled={loading}
          />

          <ResultBox
            title="ผลตรวจ Length"
            standard={standardLength}
            check={lengthCheck}
            tolerance={10}
          />

          {/* ผลตรวจรวม */}
          <div style={{
            marginTop: '20px',
            padding: '18px',
            borderRadius: '8px',
            textAlign: 'center',
            backgroundColor:
              overallResult === 'PASS'
                ? '#dcfce7'
                : overallResult === 'NG'
                  ? '#fee2e2'
                  : '#f1f5f9'
          }}>
            <h3>ผลตรวจ QC รวม</h3>
            <strong style={{
              fontSize: '24px',
              color:
                overallResult === 'PASS'
                  ? '#166534'
                  : overallResult === 'NG'
                    ? '#dc2626'
                    : '#64748b'
            }}>
              {overallResult || 'รอกรอกข้อมูลตรวจสอบ'}
            </strong>
          </div>

          {message && (
            <p style={{
              color: messageType === 'success' ? 'green' : 'red'
            }}>
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || !allChecked}
          >
            {loading ? 'กำลังบันทึก...' : 'บันทึกผลตรวจ QC'}
          </button>

          <button
            type="button"
            onClick={onViewHistory}
            disabled={!onViewHistory || loading}
            style={{
              display: 'block',
              width: '100%',
              marginTop: '15px',
              padding: '12px',
              backgroundColor: '#17395c',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '15px'
            }}
          >
            ประวัติผลตรวจ QC
          </button>
        </form>
      </section>
    </main>
  )
}

export default QCInspection
