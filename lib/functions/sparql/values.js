import { sameLanguage } from 'rdf-datatypes/language.js'
import { isSimpleString, isStringLiteral } from '../../terms.js'

const components = ['subject', 'predicate', 'object', 'graph']
const dateTimeTypes = ['dateTime', 'date', 'time']

function toDateTime (datatypes, term, types) {
  const value = datatypes.toDateTime(term)

  if (!value || !(types || dateTimeTypes).includes(value.type)) {
    throw new Error(`not a valid ${types ? types.join(' or ') : 'date/time'} value: ${term?.value}`)
  }

  return value
}

function toSimpleString (term) {
  if (!isSimpleString(term)) {
    throw new Error(`not a simple string literal: ${term?.value}`)
  }

  return term.value
}

function toStringLiteral (term) {
  if (!isStringLiteral(term)) {
    throw new Error(`not a string literal: ${term?.value}`)
  }

  return term
}

function checkCompatible (a, b) {
  toStringLiteral(a)
  toStringLiteral(b)

  if (!b.language) {
    return
  }

  if (a.language && sameLanguage(a, b)) {
    return
  }

  throw new Error('incompatible string arguments')
}

function stringLike (factory, value, term) {
  if (term && term.language) {
    if (term.direction) {
      return factory.literal(value, { language: term.language, direction: term.direction })
    }

    return factory.literal(value, term.language)
  }

  return factory.literal(value)
}

// the rules of the SPARQL 1.2 operators, errors are thrown

function parseValid (datatypes, term) {
  // the lexical form must be valid as written, without any whitespace processing
  const parsed = datatypes.isValid(term) ? datatypes.parse(term) : null

  return parsed === null ? null : { parsed, space: datatypes.get(term.datatype.value).space }
}

function isNotANumber (value) {
  return value?.space?.name === 'numeric' && Number.isNaN(value.parsed.value)
}

function isIllTyped (datatypes, term) {
  return Boolean(datatypes.get(term.datatype.value)) && !datatypes.isValid(term)
}

// effective boolean value
function ebv (datatypes, term) {
  const value = term?.termType === 'Literal' && parseValid(datatypes, term)

  if (value?.space?.name === 'boolean') {
    return value.parsed
  }

  if (value?.space?.name === 'numeric') {
    const { type, value: number } = value.parsed

    return Boolean(type === 'decimal' ? number.n : number)
  }

  if (value?.space?.name === 'string' && !term.language) {
    return value.parsed.value !== ''
  }

  throw new Error(`no effective boolean value for: ${term?.value}`)
}

function literalEquals (datatypes, a, b) {
  if (a.equals(b)) {
    // NaN is the only value which is not equal to itself
    return !isNotANumber(parseValid(datatypes, a))
  }

  const result = isIllTyped(datatypes, a) || isIllTyped(datatypes, b) ? null : datatypes.equals(a, b)

  if (result === null) {
    throw new Error(`cannot compare literals: ${a.value}, ${b.value}`)
  }

  return result
}

// applies equal to literals and triple terms pair-wise, errors take precedence over false
function compareEquality (datatypes, a, b, equal) {
  if (a.termType === 'Literal' && b.termType === 'Literal') {
    return equal(datatypes, a, b)
  }

  if (a.termType === 'Quad' && b.termType === 'Quad') {
    return components
      .map(component => compareEquality(datatypes, a[component], b[component], equal))
      .every(Boolean)
  }

  return a.equals(b)
}

// the = operator
function equals (datatypes, a, b) {
  return compareEquality(datatypes, a, b, literalEquals)
}

// like =, but the function never fails: every term is the same value as itself, NaN is the same value as NaN,
// and terms which can't be compared are different values
function sameValue (datatypes, a, b) {
  return compareEquality(datatypes, a, b, (datatypes, a, b) => {
    if (a.equals(b) || (isNotANumber(parseValid(datatypes, a)) && isNotANumber(parseValid(datatypes, b)))) {
      return true
    }

    try {
      return literalEquals(datatypes, a, b)
    } catch (err) {
      return false
    }
  })
}

// the < operator, extended to all datatypes which have an order
function lessThan (datatypes, a, b) {
  const x = parseValid(datatypes, a)
  const y = parseValid(datatypes, b)

  if (x && y) {
    const result = datatypes.compare(a, b)

    if (result !== null) {
      return result < 0
    }

    if (x.space.name === 'numeric' && y.space.name === 'numeric') {
      return false
    }
  }

  throw new Error(`cannot compare terms: ${a.value}, ${b.value}`)
}

export {
  checkCompatible,
  ebv,
  equals,
  lessThan,
  sameValue,
  stringLike,
  toDateTime,
  toSimpleString,
  toStringLiteral
}
