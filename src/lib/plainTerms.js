/**
 * Everyday words for Vigil's labels, with the analyst's term kept as hover text.
 *
 * Each trend label below is what a reader sees; `term` is the word an analyst
 * would search for, and `hint` is the hover text that carries it. The rules
 * behind the trends are unchanged: see doctrine/method.md.
 */

export const GLOSSARY_URL = 'https://theintelligence.company/glossary/'

/** A link to one entry of The Intelligence Company's glossary. */
export const glossaryUrl = (id) => `${GLOSSARY_URL}#${id}`

export const TREND_TERMS = {
  ESCALATING: {
    label: 'Busier than usual',
    term: 'Escalating',
    hint: 'Escalating: at least 5 victim claims on at least 3 of the last 7 days, unusually many for this group',
  },
  DECLINING: {
    label: 'Fewer than last week',
    term: 'Declining',
    hint: "Declining: under three quarters of the week before's victim claims, from at least 3",
  },
  INACTIVE: {
    label: 'Inactive',
    term: 'Inactive',
    hint: 'Inactive: no victim claims in 30 days',
  },
  STABLE: {
    label: 'Stable',
    term: 'Stable',
    hint: 'Stable: neither busier than usual nor down on last week',
  },
}

/** The plain label and hover text for a trend status; unknown values read as stable. */
export function trendTerm(status) {
  return TREND_TERMS[status] || TREND_TERMS.STABLE
}

/** Hover text for an ATT&CK technique code such as T1059 or T1059.001. */
export function techniqueHint(id) {
  return `MITRE ATT&CK technique ${id}: one documented way attackers work (a TTP)`
}
