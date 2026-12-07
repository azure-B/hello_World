import { Link } from 'react-router-dom'
import { CaretRight } from '@phosphor-icons/react'

export default function SectionHeading({ icon: Icon, title, badge, action, actionTo, onAction }) {
  const external = typeof actionTo === 'string' && /^https?:\/\//.test(actionTo)
  return (
    <div className="section-heading">
      <div className="section-heading__title">
        <span className="section-heading__icon"><Icon size={16} weight="fill" aria-hidden="true" /></span>
        <h2>{title}</h2>
        {badge && <span className="section-heading__badge">{badge}</span>}
      </div>
      {action && onAction && (
        <button className="text-action" type="button" onClick={onAction}>{action}<CaretRight size={14} aria-hidden="true" /></button>
      )}
      {action && actionTo && !onAction && external && (
        <a className="text-action" href={actionTo} target="_blank" rel="noreferrer">{action}<CaretRight size={14} aria-hidden="true" /></a>
      )}
      {action && actionTo && !onAction && !external && (
        <Link className="text-action" to={actionTo}>{action}<CaretRight size={14} aria-hidden="true" /></Link>
      )}
      {action && !actionTo && !onAction && (
        <button className="text-action" type="button">{action}<CaretRight size={14} aria-hidden="true" /></button>
      )}
    </div>
  )
}
