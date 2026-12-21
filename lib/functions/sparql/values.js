import {
  compareLiterals,
  isBoolean,
  isKnownDatatype,
  isSimpleString,
  isStringLiteral,
  parseBoolean,
  parseDateTime,
  sameLanguage
} from '../../compare.js'
import { numericType, parseNumeric } from '../../numeric.js'

function toDateTime (term, types) {
  const value = parseDateTime(term)

  if (!value || (types && !types.includes(value.type))) {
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

function ebv (term) {
  if (term?.termType === 'Literal') {
    if (isBoolean(term)) {
      return parseBoolean(term) === true
    }

    if (isStringLiteral(term) && !term.language) {
      return term.value.length > 0
    }

    if (numericType(term)) {
      const numeric = parseNumeric(term)

      if (!numeric) {
        return false
      }

      if (numeric.type === 'integer') {
        return numeric.value !== 0n
      }

      if (numeric.type === 'decimal') {
        return !numeric.value.isZero()
      }

      return !Number.isNaN(numeric.value) && numeric.value !== 0
    }
  }

  throw new Error(`no effective boolean value for: ${term?.value}`)
}

function equals (a, b) {
  if (a.termType === 'Literal' && b.termType === 'Literal') {
    const result = compareLiterals(a, b)

    if (result === null) {
      if (a.equals(b)) {
        return true
      }

      if (isKnownDatatype(a) && isKnownDatatype(b)) {
        return false
      }

      throw new Error('cannot compare literals')
    }

    return result === 0
  }

  if (a.termType === 'Quad' && b.termType === 'Quad') {
    return equals(a.subject, b.subject) && equals(a.predicate, b.predicate) && equals(a.object, b.object)
  }

  return a.equals(b)
}

function lessThan (a, b) {
  if (a.termType !== 'Literal' || b.termType !== 'Literal') {
    throw new Error('cannot compare non-literal terms')
  }

  const result = compareLiterals(a, b)

  if (result === null) {
    throw new Error('cannot compare literals')
  }

  return result < 0
}

function sameValue (a, b) {
  const numA = parseNumeric(a)
  const numB = parseNumeric(b)

  if (numA && numB && typeof numA.value === 'number' && typeof numB.value === 'number' &&
    Number.isNaN(numA.value) && Number.isNaN(numB.value)) {
    return true
  }

  try {
    return equals(a, b)
  } catch (err) {
    return a.equals(b)
  }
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
