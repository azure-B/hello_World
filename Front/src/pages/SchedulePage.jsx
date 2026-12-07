import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CalendarBlank, CaretLeft, CaretRight, Clock, Plus, X } from '@phosphor-icons/react'
import { Link, Navigate, useParams } from 'react-router-dom'
import SectionCard from '../components/common/SectionCard'
import CourseSearch from '../components/schedule/CourseSearch'
import { useSchedule } from '../components/schedule/ScheduleContext'
import { monthWeek, parseDate, registerCourses, removeCourse, removeEvent, shiftDate } from '../components/schedule/scheduleModel'
import ScheduleMonthlyPage from './ScheduleMonthlyPage'
import ScheduleWeeklyPage from './ScheduleWeeklyPage'
import './SchedulePage.css'

function CourseAddDialog({ existingCourses, onClose, onAdd }) {
  const dialogRef = useRef(null)
  const closeButtonRef = useRef(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.classList.add('course-dialog-open')
    document.body.style.overflow = 'hidden'
    if (!dialog.open) dialog.showModal()
    closeButtonRef.current?.focus({ preventScroll: true })
    return () => {
      if (dialog.open) dialog.close()
      document.body.classList.remove('course-dialog-open')
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="schedule-dialog schedule-dialog--course"
      aria-labelledby="add-course-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
    >
      <div className="schedule-dialog__content">
        <div className="schedule-dialog__heading">
          <h2 id="add-course-title">교과목 추가</h2>
          <button ref={closeButtonRef} type="button" className="schedule-icon-button" onClick={onClose} aria-label="교과목 추가 닫기">
            <X size={18} />
          </button>
        </div>
        <CourseSearch existingCourses={existingCourses} onClose={onClose} onAdd={onAdd} />
      </div>
    </dialog>
  )
}

function RemoveConfirmDialog({ pending, onCancel, onConfirm }) {
  const dialogRef = useRef(null)
  const noButtonRef = useRef(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined
    if (!dialog.open) dialog.showModal()
    noButtonRef.current?.focus({ preventScroll: true })
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  if (!pending) return null

  const isCourse = pending.type === 'course'
  const title = isCourse ? '수업 해제' : '일정 삭제'
  const message = isCourse
    ? `「${pending.title}」 수업을 시간표에서 해제할까요?`
    : `「${pending.title}」 일정을 삭제할까요?`

  return (
    <dialog
      ref={dialogRef}
      className="schedule-dialog schedule-dialog--confirm"
      aria-labelledby="remove-confirm-title"
      aria-describedby="remove-confirm-desc"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onCancel()
      }}
    >
      <div className="schedule-dialog__content">
        <div className="schedule-dialog__heading">
          <h2 id="remove-confirm-title">{title}</h2>
        </div>
        <p id="remove-confirm-desc" className="schedule-dialog__hint">{message}</p>
        <div className="schedule-dialog__confirm-actions">
          <button ref={noButtonRef} type="button" className="schedule-dialog__confirm-no" onClick={onCancel}>
            아니오
          </button>
          <button type="button" className="schedule-dialog__confirm-yes" onClick={onConfirm}>
            예
          </button>
        </div>
      </div>
    </dialog>
  )
}

export default function SchedulePage() {
  const { view } = useParams()
  const { state, setState, removeServerSchedule } = useSchedule()
  const [addingCourse, setAddingCourse] = useState(false)
  const [pendingRemove, setPendingRemove] = useState(null)
  const validView = view === 'weekly' || view === 'monthly'
  useEffect(() => {
    if (validView) setState((previous) => (previous.view === view ? previous : { ...previous, view }))
  }, [view, validView, setState])
  if (!validView) return <Navigate to={`/schedule/${state.view}`} replace />

  const monthly = view === 'monthly'
  const date = parseDate(state.selectedDate)
  const onSelect = (selectedDate) => setState((previous) => ({ ...previous, selectedDate }))
  const shift = (amount) => onSelect(shiftDate(state.selectedDate, monthly ? amount : amount * 7, monthly ? 'month' : 'day'))
  const ViewIcon = monthly ? Clock : CalendarBlank

  const View = monthly ? ScheduleMonthlyPage : ScheduleWeeklyPage

  const requestRemoveEvent = (id) => {
    const event = state.events.find((item) => item.id === id)
    setPendingRemove({ type: 'event', id, title: event?.title || '일정' })
  }

  const requestRemoveCourse = (id) => {
    const course = state.courses.find((item) => item.id === id)
    setPendingRemove({ type: 'course', id, title: course?.title || '수업' })
  }

  const confirmRemove = () => {
    if (!pendingRemove) return
    const { type, id } = pendingRemove
    setPendingRemove(null)
    if (type === 'event') {
      setState((previous) => removeEvent(previous, id))
      if (removeServerSchedule) removeServerSchedule(id)
      return
    }
    const course = state.courses.find((item) => item.id === id)
    setState((previous) => removeCourse(previous, id))
    if (course?.fromServer && removeServerSchedule) {
      const related = state.courses.filter((item) => item.catalogId && item.catalogId === course.catalogId)
      related.forEach((item) => removeServerSchedule(item.id))
    }
  }

  return (
    <div className="schedule-page">
      <section className="schedule-page__intro" aria-labelledby="schedule-title">
        <h1 id="schedule-title">{monthly ? '월간 일정' : '주간 시간표'}</h1>
        <p>2026학년도 2학기 · 교과목 추가/해제로 시간표를 맞춰요</p>
      </section>
      <SectionCard className="schedule-toolbar">
        <div className="schedule-toolbar__period">
          <button className="schedule-icon-button" type="button" aria-label={monthly ? '이전 달' : '이전 주'} onClick={() => shift(-1)}><CaretLeft size={16} /></button>
          <h2>{monthly ? `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}` : `${date.getMonth() + 1}월 ${monthWeek(state.selectedDate)}주차`}</h2>
          <button className="schedule-icon-button" type="button" aria-label={monthly ? '다음 달' : '다음 주'} onClick={() => shift(1)}><CaretRight size={16} /></button>
        </div>
        <div className="schedule-toolbar__actions">
          <button className="schedule-text-button" type="button" onClick={() => setAddingCourse(true)}>
            <Plus size={16} weight="bold" aria-hidden="true" />
            교과목 추가
          </button>
          <Link className="schedule-icon-button" to={`/schedule/${monthly ? 'weekly' : 'monthly'}`} aria-label={monthly ? '주간 시간표로 보기' : '월간 달력으로 보기'}>
            <ViewIcon size={18} weight="fill" />
          </Link>
        </div>
      </SectionCard>
      <View
        selectedDate={state.selectedDate}
        events={state.events}
        courses={state.courses}
        removedCourseIds={state.removedCourseIds}
        onSelect={onSelect}
        onRemoveEvent={requestRemoveEvent}
        onRemoveCourse={requestRemoveCourse}
      />
      {addingCourse && (
        <CourseAddDialog
          existingCourses={state.courses}
          onClose={() => setAddingCourse(false)}
          onAdd={(meetings) => {
            const result = registerCourses(state, meetings)
            if (result.error) return result.error
            setState(result.state)
            return null
          }}
        />
      )}
      {pendingRemove && (
        <RemoveConfirmDialog
          pending={pendingRemove}
          onCancel={() => setPendingRemove(null)}
          onConfirm={confirmRemove}
        />
      )}
    </div>
  )
}
