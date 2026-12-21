import * as ns from './namespaces.js'
import { compareNumeric, numericType, parseNumeric } from './numeric.js'

const stringTypes = new Set([
  ns.xsd.string.value,
  ns.rdf.langString.value,
  ns.rdf.dirLangString.value
])

const dateTimePattern = /^(-?\d{4,})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)(Z|[+-]\d{2}:\d{2})?$/
const datePattern = /^(-?\d{4,})-(\d{2})-(\d{2})(Z|[+-]\d{2}:\d{2})?$/
const timePattern = /^(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)(Z|[+-]\d{2}:\d{2})?$/

function parseDateTime (term) {
  if (!term || term.termType !== 'Literal') {
    return null
  }

  const datatype = term.datatype

  if (ns.xsd.dateTime.equals(datatype) || ns.xsd.dateTimeStamp.equals(datatype)) {
    const match = dateTimePattern.exec(term.value)

    if (!match) {
      return null
    }

    const [, year, month, day, hours, minutes, seconds, tz] = match

    return { type: 'dateTime', year, month, day, hours, minutes, seconds, tz }
  }

  if (ns.xsd.date.equals(datatype)) {
    const match = datePattern.exec(term.value)

    if (!match) {
      return null
    }

    const [, year, month, day, tz] = match

    return { type: 'date', year, month, day, tz }
  }

  if (ns.xsd.time.equals(datatype)) {
    const match = timePattern.exec(term.value)

    if (!match) {
      return null
    }

    const [, hours, minutes, seconds, tz] = match

    return { type: 'time', hours, minutes, seconds, tz }
  }

  return null
}

function timezoneOffsetMinutes (tz) {
  if (!tz || tz === 'Z') {
    return 0
  }

  const sign = tz[0] === '-' ? -1 : 1
  const [hours, minutes] = tz.slice(1).split(':').map(v => parseInt(v))

  return sign * (hours * 60 + minutes)
}

function dateTimeToMillis (value) {
  const year = parseInt(value.year ?? '1972')
  const month = parseInt(value.month ?? '12') - 1
  const day = parseInt(value.day ?? '31')
  const hours = parseInt(value.hours ?? '0')
  const minutes = parseInt(value.minutes ?? '0')
  const seconds = parseFloat(value.seconds ?? '0')

  const date = new Date(0)
  date.setUTCFullYear(year, month, day)
  date.setUTCHours(hours, minutes, 0, 0)

  return date.getTime() + seconds * 1000 - timezoneOffsetMinutes(value.tz) * 60000
}

function compareDateTime (a, b) {
  if (a.type !== b.type) {
    return null
  }

  const x = dateTimeToMillis(a)
  const y = dateTimeToMillis(b)

  if (Boolean(a.tz) !== Boolean(b.tz)) {
    const delta = 14 * 60 * 60 * 1000

    if (Math.abs(x - y) <= delta) {
      return null
    }
  }

  return x < y ? -1 : x > y ? 1 : 0
}

function isBoolean (term) {
  return term?.termType === 'Literal' && ns.xsd.boolean.equals(term.datatype)
}

function parseBoolean (term) {
  if (!isBoolean(term)) {
    return null
  }

  const value = term.value.trim()

  if (value === 'true' || value === '1') {
    return true
  }

  if (value === 'false' || value === '0') {
    return false
  }

  return null
}

function booleanTerm (factory, value) {
  return factory.literal(value ? 'true' : 'false', ns.xsd.boolean)
}

function isTrue (term) {
  return isBoolean(term) && term.value === 'true'
}

function isSimpleString (term) {
  return term?.termType === 'Literal' && ns.xsd.string.equals(term.datatype)
}

function isStringLiteral (term) {
  return term?.termType === 'Literal' && stringTypes.has(term.datatype.value)
}

function isLangString (term) {
  return isStringLiteral(term) && Boolean(term.language)
}

function sameLanguage (a, b) {
  return a.language.toLowerCase() === b.language.toLowerCase() && (a.direction || '') === (b.direction || '')
}

function codepointCompare (a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function isKnownDatatype (term) {
  return isStringLiteral(term) || numericType(term) !== null || isBoolean(term) || parseDateTime(term) !== null
}

function compareLiterals (a, b) {
  const numA = parseNumeric(a)
  const numB = parseNumeric(b)

  if (numA && numB) {
    return compareNumeric(numA, numB)
  }

  if (isSimpleString(a) && isSimpleString(b)) {
    return codepointCompare(a.value, b.value)
  }

  if (isLangString(a) && isLangString(b) && sameLanguage(a, b)) {
    return codepointCompare(a.value, b.value)
  }

  const boolA = parseBoolean(a)
  const boolB = parseBoolean(b)

  if (boolA !== null && boolB !== null) {
    return boolA === boolB ? 0 : boolA ? 1 : -1
  }

  const dateA = parseDateTime(a)
  const dateB = parseDateTime(b)

  if (dateA && dateB) {
    return compareDateTime(dateA, dateB)
  }

  return null
}

function compareTerms (termA, termB) {
  if (termA?.termType !== 'Literal' || termB?.termType !== 'Literal') {
    return null
  }

  const result = compareLiterals(termA, termB)

  if (Number.isNaN(result)) {
    return null
  }

  return result
}

const termTypeOrder = {
  BlankNode: 0,
  NamedNode: 1,
  Literal: 2,
  Quad: 3
}

function orderCompare (a, b) {
  if (!a || !b) {
    return (a ? 1 : 0) - (b ? 1 : 0)
  }

  const rank = termTypeOrder[a.termType] - termTypeOrder[b.termType]

  if (rank !== 0) {
    return rank
  }

  if (a.termType === 'Quad') {
    return orderCompare(a.subject, b.subject) ||
      orderCompare(a.predicate, b.predicate) ||
      orderCompare(a.object, b.object)
  }

  if (a.termType !== 'Literal') {
    return codepointCompare(a.value, b.value)
  }

  const result = compareLiterals(a, b)

  if (result !== null && !Number.isNaN(result) && result !== 0) {
    return result
  }

  if (isLangString(a) && isLangString(b)) {
    return codepointCompare(a.value, b.value) ||
      codepointCompare(a.language, b.language) ||
      codepointCompare(a.direction || '', b.direction || '')
  }

  return codepointCompare(a.datatype.value, b.datatype.value) || codepointCompare(a.value, b.value)
}

function ptrTermEquals (ptrA, ptrB) {
  const termA = ptrA.term
  const termB = ptrB.term

  return Boolean(termA && termB && termA.equals(termB))
}

export {
  booleanTerm,
  compareLiterals,
  compareTerms,
  isBoolean,
  isKnownDatatype,
  isLangString,
  isSimpleString,
  isStringLiteral,
  isTrue,
  orderCompare,
  parseBoolean,
  parseDateTime,
  ptrTermEquals,
  sameLanguage,
  timezoneOffsetMinutes
}
