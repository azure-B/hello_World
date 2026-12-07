import { CalendarBlank, ChartBar, House } from '@phosphor-icons/react'
import { Link, useLocation } from 'react-router-dom'
import { useSchedule } from '../../schedule/ScheduleContext'
import './Footer.css'

export default function Footer() {
  const location = useLocation()
  const path = (location.pathname || '').toLowerCase()
  const { state } = useSchedule() || {}
  const isHome = path === '/' || path === '/home' || path === '/dashboard'
  const isSchedule = path === '/schedule' || path.startsWith('/schedule/')
  const isMl = path === '/ml' || path.startsWith('/ml/')

  return (
    <footer className="app-footer">
      <nav className="bottom-nav bottom-nav--three" aria-label="주요 메뉴">
        <Link
          className={`bottom-nav__item ${isHome ? 'bottom-nav__item--active' : ''}`}
          to="/"
          aria-current={isHome ? 'page' : undefined}
        >
          <House size={24} weight={isHome ? 'fill' : 'regular'} aria-hidden="true" />
          <span>홈</span>
        </Link>
        <Link
          className={`bottom-nav__item ${isSchedule ? 'bottom-nav__item--active' : ''}`}
          to={`/schedule/${state?.view || 'weekly'}`}
          aria-current={isSchedule ? 'page' : undefined}
        >
          <CalendarBlank size={24} weight={isSchedule ? 'fill' : 'regular'} aria-hidden="true" />
          <span>시간표</span>
        </Link>
        <Link
          className={`bottom-nav__item ${isMl ? 'bottom-nav__item--active' : ''}`}
          to="/ml/auc"
          aria-current={isMl ? 'page' : undefined}
        >
          <ChartBar size={24} weight={isMl ? 'fill' : 'regular'} aria-hidden="true" />
          <span>ML AUC</span>
        </Link>
      </nav>
    </footer>
  )
}
