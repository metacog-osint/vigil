import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'

/**
 * Tooltip component that shows informational text on hover
 * Uses portal to avoid z-index and overflow issues
 */
export function Tooltip({
  children,
  content,
  source,
  position = 'top',
  className = '',
  delay = 300,
}) {
  const [isVisible, setIsVisible] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0 })
  const triggerRef = useRef(null)
  const timeoutRef = useRef(null)

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [])

  const showTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => {
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect()
        const scrollTop = window.scrollY || document.documentElement.scrollTop
        const scrollLeft = window.scrollX || document.documentElement.scrollLeft
        setCoords(calculatePosition(rect, position, scrollTop, scrollLeft))
        setIsVisible(true)
      }
    }, delay)
  }

  const hideTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    setIsVisible(false)
  }

  // Don't render tooltip if no content
  if (!content && !source) {
    return children
  }

  const tooltipContent = isVisible && (
    <div
      className={clsx(
        'fixed z-[9999] max-w-xs px-3 py-2 text-xs rounded-lg shadow-xl',
        'bg-gray-900 border border-gray-600 text-gray-200',
        'pointer-events-none'
      )}
      style={{
        top: coords.top,
        left: coords.left,
        transform: getTransform(position),
        animation: 'tooltip-fade-in 0.15s ease-out',
      }}
    >
      {content && <div className="leading-relaxed">{content}</div>}
      {source && (
        <div className="mt-1.5 pt-1.5 border-t border-gray-700 text-gray-500 text-xs">
          Source: {source}
        </div>
      )}
    </div>
  )

  return (
    <>
      <span
        ref={triggerRef}
        className={clsx('cursor-help', className)}
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={hideTooltip}
      >
        {children}
      </span>
      {isVisible && createPortal(tooltipContent, document.body)}
    </>
  )
}

function calculatePosition(rect, position, scrollTop, scrollLeft) {
  const offset = 8
  const centerX = rect.left + rect.width / 2
  const centerY = rect.top + rect.height / 2

  switch (position) {
    case 'top':
      return { top: rect.top - offset, left: centerX }
    case 'bottom':
      return { top: rect.bottom + offset, left: centerX }
    case 'left':
      return { top: centerY, left: rect.left - offset }
    case 'right':
      return { top: centerY, left: rect.right + offset }
    default:
      return { top: rect.top - offset, left: centerX }
  }
}

function getTransform(position) {
  switch (position) {
    case 'top':
      return 'translate(-50%, -100%)'
    case 'bottom':
      return 'translate(-50%, 0)'
    case 'left':
      return 'translate(-100%, -50%)'
    case 'right':
      return 'translate(0, -50%)'
    default:
      return 'translate(-50%, -100%)'
  }
}

// Predefined tooltips for common data fields
export const FIELD_TOOLTIPS = {
  actor_name: {
    content:
      'Group name. Click a row for its full profile: its methods (TTPs), the flaws it uses (CVEs) and its indicators (IOCs).',
    source: 'RansomLook, MITRE ATT&CK, Malpedia, MISP Galaxy',
  },
  actor_type: {
    content:
      'Kind of group: ransomware (encrypt & extort), APT (state-linked spying or sabotage), cybercrime (financial), hacktivism (political), IAB (initial access broker: sells access), data extortion (steal only).',
    source: 'Curated taxonomy',
  },
  trend_status: {
    content:
      'Busier than usual (ESCALATING): claims in the last 7 complete days are unusual for this group against its own 8 weeks before (at least 5, on at least 3 days). Fewer than last week (DECLINING): more than 25% fewer than the week before, which had at least 3. STABLE: everything else. INACTIVE: none in 30 days. Updated hourly. Unusual is not a warning.',
    source: 'Calculated from ransomware.live',
  },
  incidents_7d: {
    content: 'Incidents attributed to this actor in the last 7 days.',
    source: 'ransomware.live',
  },
  incidents_prev_7d: {
    content: 'Incidents from days 8-14 ago. Used to calculate trend direction.',
    source: 'ransomware.live',
  },
  incident_velocity: {
    content: 'Average incidents per day (last 7 days). Higher = more active.',
    source: 'Calculated',
  },
  last_seen: {
    content: 'Most recent activity or incident attributed to this actor.',
    source: 'Multiple sources',
  },
  status: {
    content: 'active = currently operating. inactive = dormant. defunct = disbanded or arrested.',
    source: 'Curated',
  },
  aliases: {
    content: 'Alternative names used by different security vendors and reports.',
    source: 'MITRE ATT&CK, Malpedia, MISP Galaxy',
  },
  target_sectors: {
    content: 'Industries this actor has historically targeted.',
    source: 'Incident analysis',
  },
  cvss_score: {
    content:
      'Severity score from 0 to 10 (CVSS). Critical: 9.0+, High: 7.0-8.9, Medium: 4.0-6.9, Low: <4.0',
    source: 'NVD',
  },
  kev: {
    content:
      "In CISA's Known Exploited Vulnerabilities (KEV) catalog: attackers have been seen using this flaw.",
    source: 'CISA KEV',
  },
  escalating_summary: {
    content:
      'Groups whose claims in the last 7 complete days are unusual against their own 8 weeks before. Click to filter.',
    source: 'Calculated from ransomware.live',
  },
  stable_summary: {
    content:
      'Groups neither unusual this week nor more than 25% down on the week before. Click to filter.',
    source: 'Calculated from ransomware.live',
  },
  declining_summary: {
    content:
      'Groups with more than 25% fewer claims than the week before, which had at least 3. Click to filter.',
    source: 'Calculated from ransomware.live',
  },
}

/**
 * Column header with dropdown menu for sorting and filtering
 */
export function ColumnMenu({
  children,
  field,
  currentSort,
  onSort,
  currentFilter,
  onFilter,
  filterOptions = [],
  tooltip,
  className = '',
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [menuCoords, setMenuCoords] = useState({ top: 0, left: 0 })
  const buttonRef = useRef(null)
  const menuRef = useRef(null)

  const isActive = currentSort?.field === field
  const direction = isActive ? currentSort.direction : null
  const hasActiveFilter = filterOptions.length > 0 && currentFilter

  // Close menu when clicking outside
  useEffect(() => {
    if (!isOpen) return

    const handleClickOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target)
      ) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  const handleClick = (e) => {
    e.stopPropagation()
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setMenuCoords({
        top: rect.bottom + 4,
        left: rect.left,
      })
    }
    setIsOpen(!isOpen)
  }

  const handleSort = (dir) => {
    onSort({ field, direction: dir })
    setIsOpen(false)
  }

  const handleFilter = (value) => {
    onFilter(value)
    setIsOpen(false)
  }

  const handleClearSort = () => {
    if (isActive) onSort(null)
    setIsOpen(false)
  }

  const menu =
    isOpen &&
    createPortal(
      <div
        ref={menuRef}
        className="fixed z-[9999] min-w-[180px] bg-gray-900 border border-gray-700 rounded-lg shadow-xl py-1"
        style={{ top: menuCoords.top, left: menuCoords.left }}
      >
        {/* Sort options */}
        <div className="px-3 py-1.5 text-xs text-gray-500 font-medium uppercase tracking-wide">
          Sort
        </div>
        <button
          onClick={() => handleSort('asc')}
          className={clsx(
            'w-full px-3 py-1.5 text-left text-sm hover:bg-gray-800 flex items-center gap-2',
            isActive && direction === 'asc' ? 'text-cyan-400' : 'text-gray-300'
          )}
        >
          <span className="text-xs">▲</span>
          <span>Ascending (A→Z / Low→High)</span>
        </button>
        <button
          onClick={() => handleSort('desc')}
          className={clsx(
            'w-full px-3 py-1.5 text-left text-sm hover:bg-gray-800 flex items-center gap-2',
            isActive && direction === 'desc' ? 'text-cyan-400' : 'text-gray-300'
          )}
        >
          <span className="text-xs">▼</span>
          <span>Descending (Z→A / High→Low)</span>
        </button>
        {isActive && (
          <button
            onClick={handleClearSort}
            className="w-full px-3 py-1.5 text-left text-sm text-gray-500 hover:bg-gray-800 hover:text-gray-300"
          >
            Clear sort
          </button>
        )}

        {/* Filter options if provided */}
        {filterOptions.length > 0 && (
          <>
            <div className="border-t border-gray-700 my-1" />
            <div className="px-3 py-1.5 text-xs text-gray-500 font-medium uppercase tracking-wide">
              Filter by {children}
            </div>
            <button
              onClick={() => handleFilter('')}
              className={clsx(
                'w-full px-3 py-1.5 text-left text-sm hover:bg-gray-800 flex items-center gap-2',
                !currentFilter ? 'text-cyan-400' : 'text-gray-300'
              )}
            >
              <span className="w-2 h-2 rounded-full bg-gray-500" />
              <span>All</span>
            </button>
            {filterOptions.map((opt) => (
              <button
                key={opt.value}
                onClick={() => handleFilter(opt.value)}
                className={clsx(
                  'w-full px-3 py-1.5 text-left text-sm hover:bg-gray-800 flex items-center gap-2',
                  currentFilter === opt.value ? 'text-cyan-400' : 'text-gray-300'
                )}
              >
                {opt.color && <span className={`w-2 h-2 rounded-full ${opt.color}`} />}
                <span>{opt.label}</span>
              </button>
            ))}
          </>
        )}

        {/* Tooltip info at bottom */}
        {tooltip && (
          <>
            <div className="border-t border-gray-700 my-1" />
            <div className="px-3 py-2 text-xs text-gray-500">{tooltip.content}</div>
          </>
        )}
      </div>,
      document.body
    )

  return (
    <>
      <button
        ref={buttonRef}
        onClick={handleClick}
        className={clsx(
          'flex items-center gap-1.5 hover:text-white transition-colors group',
          isActive || hasActiveFilter ? 'text-cyan-400' : 'text-gray-400',
          className
        )}
      >
        <span className="font-medium">{children}</span>
        <span
          className={clsx(
            'text-xs transition-all',
            isActive ? 'opacity-100' : 'opacity-30 group-hover:opacity-70'
          )}
        >
          {isActive ? (direction === 'asc' ? '▲' : '▼') : '▾'}
        </span>
        {hasActiveFilter && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
      </button>
      {menu}
    </>
  )
}

/**
 * Simple sortable header (legacy, use ColumnMenu for new implementations)
 */
export function SortableHeader({ children, field, currentSort, onSort, tooltip, className = '' }) {
  const isActive = currentSort?.field === field
  const direction = isActive ? currentSort.direction : null

  const handleClick = (e) => {
    e.stopPropagation()
    if (!isActive) {
      onSort({ field, direction: 'desc' })
    } else if (direction === 'desc') {
      onSort({ field, direction: 'asc' })
    } else {
      onSort(null) // Clear sort
    }
  }

  const header = (
    <button
      onClick={handleClick}
      className={clsx(
        'flex items-center gap-1.5 hover:text-white transition-colors group',
        'border-b border-transparent hover:border-gray-500',
        isActive ? 'text-cyan-400 border-cyan-400' : 'text-gray-400',
        className
      )}
    >
      <span className="font-medium">{children}</span>
      <span
        className={clsx(
          'text-xs transition-all',
          isActive ? 'opacity-100' : 'opacity-30 group-hover:opacity-70'
        )}
      >
        {isActive ? (direction === 'asc' ? '▲' : '▼') : '▼'}
      </span>
    </button>
  )

  if (tooltip) {
    return (
      <Tooltip content={tooltip.content} source={tooltip.source} position="top">
        {header}
      </Tooltip>
    )
  }

  return header
}
