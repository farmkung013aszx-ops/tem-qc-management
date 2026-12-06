
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import '../styles/Login.css'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function getView() {
  const hash = window.location.hash.replace('#', '')
  return ['login', 'forgot', 'signup'].includes(hash)
    ? hash
    : 'login'
}

function Login() {
  const [view, setView] = useState(getView)
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const [terms, setTerms] = useState(false)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState({})
  const [loading, setLoading] = useState(false)

  const [values, setValues] = useState({
    loginUser: '',
    loginPass: '',
    forgotEmail: '',
    signupName: '',
    signupEmail: '',
    signupPass: '',
    signupPass2: '',
  })

  useEffect(() => {
    const changeView = () => {
      setView(getView())
      setErrors({})
      setStatus({})
    }

    window.addEventListener('hashchange', changeView)

    return () => {
      window.removeEventListener('hashchange', changeView)
    }
  }, [])

  useEffect(() => {
    const titles = {
      login: 'เข้าสู่ระบบ | TEM',
      forgot: 'ลืมรหัสผ่าน | TEM',
      signup: 'สมัครสมาชิก | TEM',
    }

    document.title = titles[view]
  }, [view])

  function update(field, value) {
    setValues(prev => ({ ...prev, [field]: value }))
    setErrors(prev => ({ ...prev, [field]: '' }))
    setStatus(prev => ({ ...prev, [view]: '' }))
  }

  function validateLogin() {
    const e = {}
    const user = values.loginUser.trim()
    const pass = values.loginPass

    if (!user) {
      e.loginUser = 'กรอกอีเมล'
    } else if (!EMAIL.test(user)) {
      e.loginUser = 'รูปแบบอีเมลไม่ถูกต้อง'
    }

    if (!pass) {
      e.loginPass = 'กรอกรหัสผ่าน'
    } else if (pass.length < 8) {
      e.loginPass = 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'
    }

    setErrors(e)
    return Object.keys(e).length === 0
  }

  function validateSignup() {
    const e = {}

    if (!values.signupName.trim()) {
      e.signupName = 'กรุณากรอกชื่อ-นามสกุล'
    }

    if (!values.signupEmail.trim()) {
      e.signupEmail = 'กรุณากรอกอีเมล'
    } else if (!EMAIL.test(values.signupEmail.trim())) {
      e.signupEmail = 'รูปแบบอีเมลไม่ถูกต้อง'
    }

    if (!values.signupPass) {
      e.signupPass = 'กรุณากรอกรหัสผ่าน'
    } else if (values.signupPass.length < 8) {
      e.signupPass = 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'
    }

    if (!values.signupPass2) {
      e.signupPass2 = 'กรุณายืนยันรหัสผ่าน'
    } else if (values.signupPass !== values.signupPass2) {
      e.signupPass2 = 'รหัสผ่านไม่ตรงกัน'
    }

    if (!terms) {
      e.terms = 'กรุณายอมรับข้อกำหนดการใช้งาน'
    }

    setErrors(e)
    return Object.keys(e).length === 0
  }

  function validateForgot() {
    const e = {}
    const email = values.forgotEmail.trim()

    if (!email) {
      e.forgotEmail = 'กรอกอีเมล'
    } else if (!EMAIL.test(email)) {
      e.forgotEmail = 'รูปแบบอีเมลไม่ถูกต้อง'
    }

    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handleLogin(e) {
    e.preventDefault()

    if (!validateLogin()) return

    setLoading(true)
    setStatus({ login: 'กำลังเข้าสู่ระบบ...' })

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.loginUser.trim(),
        password: values.loginPass,
      })

      if (error) throw error

      setStatus({ login: 'เข้าสู่ระบบสำเร็จ!' })
    } catch (error) {
      setStatus({
        login: 'เข้าสู่ระบบไม่สำเร็จ: ' + error.message,
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleSignup(e) {
    e.preventDefault()

    if (!validateSignup()) return

    setLoading(true)
    setStatus({ signup: 'กำลังสมัครสมาชิก...' })

    try {
      const { data, error } = await supabase.auth.signUp({
        email: values.signupEmail.trim(),
        password: values.signupPass,
        options: {
          data: {
            full_name: values.signupName.trim(),
          },
        },
      })

      if (error) throw error

      if (data.session) {
        setStatus({
          signup: 'สมัครสมาชิกสำเร็จ! สามารถเข้าสู่ระบบได้แล้ว',
        })
      } else {
        setStatus({
          signup: 'สมัครสมาชิกสำเร็จ! กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี',
        })
      }
    } catch (error) {
      setStatus({
        signup: 'สมัครสมาชิกไม่สำเร็จ: ' + error.message,
      })
    } finally {
      setLoading(false)
    }
  }

  async function handleForgot(e) {
    e.preventDefault()

    if (!validateForgot()) return

    setLoading(true)
    setStatus({ forgot: 'กำลังส่งอีเมล...' })

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        values.forgotEmail.trim(),
        {
          redirectTo: window.location.origin,
        }
      )

      if (error) throw error

      setStatus({
        forgot: 'ส่งลิงก์รีเซ็ตรหัสผ่านแล้ว กรุณาตรวจสอบอีเมล',
      })
    } catch (error) {
      setStatus({
        forgot: 'ส่งอีเมลไม่สำเร็จ: ' + error.message,
      })
    } finally {
      setLoading(false)
    }
  }

  function ErrorText({ name }) {
    return (
      <p className="error" role="alert">
        {errors[name] || ''}
      </p>
    )
  }

  return (
    <main className="panel">
      <div className="logo-wrap">
        <span className="logo">
          <img src="/tem-logo.png" alt="โลโก้ TEM" />
        </span>
      </div>

      {/* LOGIN */}
      {view === 'login' && (
        <section>
          <div className="head">
            <h1>เข้าสู่ระบบ</h1>
            <p className="sub">
              กรอกข้อมูลบัญชีของคุณเพื่อดำเนินการต่อ
            </p>
          </div>

          <form onSubmit={handleLogin} noValidate>
            <div className="field">
              <label htmlFor="login-user">อีเมล</label>
              <div className="control">
                <input
                  id="login-user"
                  type="email"
                  autoComplete="username"
                  value={values.loginUser}
                  onChange={e => update('loginUser', e.target.value)}
                />
              </div>
              <ErrorText name="loginUser" />
            </div>

            <div className="field">
              <label htmlFor="login-pass">รหัสผ่าน</label>
              <div className="control">
                <input
                  id="login-pass"
                  type={showPassword ? 'text' : 'password'}
                  className="has-toggle"
                  autoComplete="current-password"
                  value={values.loginPass}
                  onChange={e => update('loginPass', e.target.value)}
                />
                <button
                  type="button"
                  className="toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'ซ่อน' : 'แสดง'}
                </button>
              </div>
              <ErrorText name="loginPass" />
            </div>

            <div className="row">
              <label className="check">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={e => setRemember(e.target.checked)}
                />
                จดจำฉันไว้
              </label>
              <a href="#forgot">ลืมรหัสผ่าน?</a>
            </div>

            <button type="submit" className="submit" disabled={loading}>
              {loading ? 'กำลังดำเนินการ...' : 'เข้าสู่ระบบ'}
            </button>

            <p className="status" role="status" aria-live="polite">
              {status.login}
            </p>
          </form>

          <p className="foot">
            ยังไม่มีบัญชี? <a href="#signup">สมัครสมาชิก</a>
          </p>
        </section>
      )}

      {/* FORGOT PASSWORD */}
      {view === 'forgot' && (
        <section>
          <div className="head">
            <h1>ลืมรหัสผ่าน</h1>
            <p className="sub">
              กรอกอีเมลที่ใช้สมัคร เราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปให้
            </p>
          </div>

          <form onSubmit={handleForgot} noValidate>
            <div className="field">
              <label htmlFor="forgot-email">อีเมล</label>
              <div className="control">
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  value={values.forgotEmail}
                  onChange={e => update('forgotEmail', e.target.value)}
                />
              </div>
              <ErrorText name="forgotEmail" />
            </div>

            <button type="submit" className="submit" disabled={loading}>
              {loading ? 'กำลังส่ง...' : 'ส่งลิงก์รีเซ็ตรหัสผ่าน'}
            </button>

            <p className="status" role="status" aria-live="polite">
              {status.forgot}
            </p>
          </form>

          <p className="foot">
            <a href="#login">← กลับไปเข้าสู่ระบบ</a>
          </p>
        </section>
      )}

      {/* SIGNUP */}
      {view === 'signup' && (
        <section>
          <div className="head">
            <h1>สมัครสมาชิก</h1>
            <p className="sub">
              สร้างบัญชีใหม่ใช้เวลาไม่ถึงนาที
            </p>
          </div>

          <form onSubmit={handleSignup} noValidate>
            <div className="field">
              <label htmlFor="signup-name">ชื่อ-นามสกุล</label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={values.signupName}
                onChange={e => update('signupName', e.target.value)}
              />
              <ErrorText name="signupName" />
            </div>

            <div className="field">
              <label htmlFor="signup-email">อีเมล</label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={values.signupEmail}
                onChange={e => update('signupEmail', e.target.value)}
              />
              <ErrorText name="signupEmail" />
            </div>

            <div className="field">
              <label htmlFor="signup-pass">รหัสผ่าน</label>
              <div className="control">
                <input
                  id="signup-pass"
                  type={showPassword ? 'text' : 'password'}
                  className="has-toggle"
                  autoComplete="new-password"
                  value={values.signupPass}
                  onChange={e => update('signupPass', e.target.value)}
                />
                <button
                  type="button"
                  className="toggle"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'ซ่อน' : 'แสดง'}
                </button>
              </div>
              <p className="hint">อย่างน้อย 8 ตัวอักษร</p>
              <ErrorText name="signupPass" />
            </div>

            <div className="field">
              <label htmlFor="signup-pass2">ยืนยันรหัสผ่าน</label>
              <input
                id="signup-pass2"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={values.signupPass2}
                onChange={e => update('signupPass2', e.target.value)}
              />
              <ErrorText name="signupPass2" />
            </div>

            <div className="field">
              <label className="check">
                <input
                  type="checkbox"
                  checked={terms}
                  onChange={e => setTerms(e.target.checked)}
                />
                ฉันยอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว
              </label>
              <ErrorText name="terms" />
            </div>

            <button type="submit" className="submit" disabled={loading}>
              {loading ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิก'}
            </button>

            <p className="status" role="status" aria-live="polite">
              {status.signup}
            </p>
          </form>

          <p className="foot">
            มีบัญชีอยู่แล้ว? <a href="#login">เข้าสู่ระบบ</a>
          </p>
        </section>
      )}
    </main>
  )
} 

export default Login
