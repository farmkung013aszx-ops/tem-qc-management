
import { useEffect, useState } from 'react'
import { supabase } from '../../supabase'
import '../../styles/QC.css'

function QCOrderList({ profile, onBack, onSelectOrder }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  // โหลดรายการ Order จาก Supabase
  useEffect(() => {
    fetchOrders()
  }, [])

  async function fetchOrders() {
    setLoading(true)
    setError('')

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setError('ไม่สามารถโหลดรายการ Order ได้: ' + error.message)
      setOrders([])
    } else {
      setOrders(data || [])
    }

    setLoading(false)
  }

  // ค้นหา Order
  const filteredOrders = orders.filter((order) => {
    const keyword = search.toLowerCase()

    return (
      String(order.order_no || '').toLowerCase().includes(keyword) ||
      String(order.customer || '').toLowerCase().includes(keyword) ||
      String(order.lot_no || '').toLowerCase().includes(keyword)
    )
  })

  return (
    <main className="qc-dashboard">
      <header className="qc-header">
        <div>
          <h1>TEM QC Management System</h1>
          <p>ระบบตรวจสอบคุณภาพลวด Wire Mesh</p>
        </div>

        <button className="qc-logout" onClick={onBack}>
          กลับหน้ากรอก Order
        </button>
      </header>

      <section className="qc-content">
        <div className="qc-welcome">
          <h2>รายการ Order</h2>
          <p>ผู้ใช้งาน: {profile?.full_name || '-'}</p>
          <p>จำนวน Order ทั้งหมด: {orders.length} รายการ</p>
        </div>

        <div className="qc-order-form">
          <label>ค้นหา Order</label>

          <input
            type="text"
            placeholder="ค้นหาเลข Order / ลูกค้า / Lot No."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <button type="button" onClick={fetchOrders}>
            รีเฟรชรายการ
          </button>
        </div>

        {loading && <p>กำลังโหลดข้อมูล...</p>}

        {error && (
          <div className="qc-message">
            {error}
          </div>
        )}

        {!loading && !error && (
          <div className="qc-order-form">
            {filteredOrders.length === 0 ? (
              <p>ไม่พบรายการ Order</p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  minWidth: '750px'
                }}>
                  <thead>
                    <tr>
                      <th>เลขที่ Order</th>
                      <th>ลูกค้า</th>
                      <th>ประเภทลวด</th>
                      <th>ขนาดลวด</th>
                      <th>Lot No.</th>
                      <th>จำนวนผลิต</th>
                      <th>รายละเอียด</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredOrders.map((order) => (
                      <tr key={order.id}>
                        <td>{order.order_no}</td>
                        <td>{order.customer}</td>
                        <td>{order.wire_type}</td>
                        <td>{order.wire_size} mm</td>
                        <td>{order.lot_no}</td>
                        <td>{order.quantity}</td>
                        <td>
                          <button
                            type="button"
                            onClick={() => onSelectOrder?.(order)}
                          >
                            เลือก
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  )
}

export default QCOrderList
