import { memo } from 'react'
import { clsx } from 'clsx'
import { reliabilityFor } from '../../lib/reliability'

/**
 * A plain label saying how far an item is checked: a group's own claim, CISA's
 * confirmation, an official advisory, or what a feed reported. Renders nothing
 * where the row carries no basis for a label.
 */
const ReliabilityLabel = memo(function ReliabilityLabel({ kind, row, className }) {
  const info = reliabilityFor(kind, row)
  if (!info) return null
  return (
    <span
      title={info.hint}
      data-testid="reliability-label"
      className={clsx(
        'inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] leading-tight whitespace-nowrap',
        info.tone,
        className
      )}
    >
      {info.label}
    </span>
  )
})

export default ReliabilityLabel
