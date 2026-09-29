import { useState, useEffect } from 'react'
import api from './api/axios'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'

function App() {
  const [count, setCount] = useState(0)
  const [backendStatus, setBackendStatus] = useState({
    loading: true,
    message: '',
    error: null,
  })

  useEffect(() => {
    api
      .get('/test')
      .then((res) => {
        setBackendStatus({
          loading: false,
          message: res.data,
          error: null,
        })
      })
      .catch((err) => {
        setBackendStatus({
          loading: false,
          message: '',
          error: err.message || 'Erreur lors de la connexion au backend',
        })
      })
  }, [])

  return (
    <>
      <section id="center">

        <div>
          <h1>CBE - Application</h1>
          
          {/* Section d'état de connexion backend */}
          <div style={{
            margin: '20px auto',
            padding: '16px 24px',
            borderRadius: '12px',
            background: backendStatus.error ? '#ff4d4f20' : '#52c41a20',
            border: `1px solid ${backendStatus.error ? '#ff4d4f' : '#52c41a'}`,
            maxWidth: '450px'
          }}>
            <h3> Test Connexion Backend</h3>
            {backendStatus.loading && <p> Tentative de connexion au backend (http://localhost:8082/api/test)...</p>}
            {backendStatus.message && (
              <p style={{ color: '#52c41a', fontWeight: 'bold' }}>
                Réponse du backend : {backendStatus.message}
              </p>
            )}
            {backendStatus.error && (
              <p style={{ color: '#ff4d4f' }}>
                ❌ Erreur : {backendStatus.error}
              </p>
            )}
          </div>
        </div>

      </section>

      <div className="ticks"></div>


      <div className="ticks"></div>
      <section id="spacer"></section>
    </>
  )
}

export default App
