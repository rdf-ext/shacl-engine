import { booleanTerm, sameLanguage, timezoneOffsetMinutes } from '../../compare.js'
import * as ns from '../../namespaces.js'
import { arithmetic, integerTerm, numericToTerm, parseNumeric, promote, toNumeric } from '../../numeric.js'
import {
  checkCompatible,
  ebv,
  equals,
  lessThan,
  sameValue,
  stringLike,
  toDateTime,
  toSimpleString,
  toStringLiteral
} from './values.js'

function numericUnary (term, { integer, decimal, double }) {
  const numeric = toNumeric(term)

  if (numeric.type === 'integer') {
    return { type: numeric.type, value: integer(numeric.value) }
  }

  if (numeric.type === 'decimal') {
    return { type: numeric.type, value: decimal(numeric.value) }
  }

  const result = double(numeric.value)

  return { type: numeric.type, value: numeric.type === 'float' ? Math.fround(result) : result }
}

function toRegExp (patternTerm, flagsTerm) {
  let pattern = toSimpleString(patternTerm)
  const flags = flagsTerm ? toSimpleString(flagsTerm) : ''

  if (!/^[smixq]*$/.test(flags)) {
    throw new Error(`invalid regular expression flags: ${flags}`)
  }

  if (flags.includes('q')) {
    pattern = pattern.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')
  } else if (flags.includes('x')) {
    pattern = pattern.replace(/[\s]/g, '')
  }

  const jsFlags = flags.replace(/[xq]/g, '')

  try {
    return new RegExp(pattern, `${jsFlags}u`)
  } catch (err) {
    try {
      return new RegExp(pattern, jsFlags)
    } catch (err) {
      throw new Error(`invalid regular expression: ${pattern}`)
    }
  }
}

function toReplacement (replacement) {
  let result = ''

  for (let i = 0; i < replacement.length; i++) {
    const char = replacement[i]

    if (char === '\\') {
      const next = replacement[i + 1]

      if (next !== '\\' && next !== '$') {
        throw new Error(`invalid replacement string: ${replacement}`)
      }

      result += next === '$' ? '$$' : '\\'
      i++
    } else if (char === '$') {
      if (!/\d/.test(replacement[i + 1] || '')) {
        throw new Error(`invalid replacement string: ${replacement}`)
      }

      result += '$'
    } else {
      result += char
    }
  }

  return result
}

function formatDuration (tz) {
  const offset = timezoneOffsetMinutes(tz)

  if (offset === 0) {
    return 'PT0S'
  }

  const hours = Math.floor(Math.abs(offset) / 60)
  const minutes = Math.abs(offset) % 60

  return `${offset < 0 ? '-' : ''}PT${hours ? `${hours}H` : ''}${minutes ? `${minutes}M` : ''}`
}

const standard = {
  plus: [2, 2, ({ factory }, a, b) => numericToTerm(factory, arithmetic(toNumeric(a), toNumeric(b), '+'))],
  subtract: [2, 2, ({ factory }, a, b) => numericToTerm(factory, arithmetic(toNumeric(a), toNumeric(b), '-'))],
  multiply: [2, 2, ({ factory }, a, b) => numericToTerm(factory, arithmetic(toNumeric(a), toNumeric(b), '*'))],
  divide: [2, 2, ({ factory }, a, b) => numericToTerm(factory, arithmetic(toNumeric(a), toNumeric(b), '/'))],
  'unary-minus': [1, 1, ({ factory }, a) => numericToTerm(factory, numericUnary(a, {
    integer: v => -v,
    decimal: v => v.neg(),
    double: v => -v
  }))],
  'unary-plus': [1, 1, ({ factory }, a) => numericToTerm(factory, toNumeric(a))],

  equals: [2, 2, ({ factory }, a, b) => booleanTerm(factory, equals(a, b))],
  'not-equals': [2, 2, ({ factory }, a, b) => booleanTerm(factory, !equals(a, b))],
  'greater-than': [2, 2, ({ factory }, a, b) => booleanTerm(factory, lessThan(b, a))],
  'greater-than-or-equal': [2, 2, ({ factory }, a, b) => booleanTerm(factory, lessThan(b, a) || equals(a, b))],
  'less-than': [2, 2, ({ factory }, a, b) => booleanTerm(factory, lessThan(a, b))],
  'less-than-or-equal': [2, 2, ({ factory }, a, b) => booleanTerm(factory, lessThan(a, b) || equals(a, b))],
  'logical-not': [1, 1, ({ factory }, a) => booleanTerm(factory, !ebv(a))],

  sameTerm: [2, 2, ({ factory }, a, b) => booleanTerm(factory, a.equals(b))],
  sameValue: [2, 2, ({ factory }, a, b) => booleanTerm(factory, sameValue(a, b))],
  isIRI: [1, 1, ({ factory }, a) => booleanTerm(factory, a.termType === 'NamedNode')],
  isURI: [1, 1, ({ factory }, a) => booleanTerm(factory, a.termType === 'NamedNode')],
  isBlank: [1, 1, ({ factory }, a) => booleanTerm(factory, a.termType === 'BlankNode')],
  isLiteral: [1, 1, ({ factory }, a) => booleanTerm(factory, a.termType === 'Literal')],
  isNumeric: [1, 1, ({ factory }, a) => booleanTerm(factory, parseNumeric(a) !== null)],
  str: [1, 1, ({ factory }, a) => {
    if (a.termType !== 'Literal' && a.termType !== 'NamedNode') {
      throw new Error(`str is not defined for ${a.termType}`)
    }

    return factory.literal(a.value)
  }],
  lang: [1, 1, ({ factory }, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('lang requires a literal')
    }

    return factory.literal(a.language || '')
  }],
  langdir: [1, 1, ({ factory }, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('langdir requires a literal')
    }

    return factory.literal(a.direction || '')
  }],
  hasLang: [1, 1, ({ factory }, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('hasLang requires a literal')
    }

    return booleanTerm(factory, Boolean(a.language))
  }],
  hasLangdir: [1, 1, ({ factory }, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('hasLangdir requires a literal')
    }

    return booleanTerm(factory, Boolean(a.direction))
  }],
  datatype: [1, 1, (context, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('datatype requires a literal')
    }

    return a.datatype
  }],
  iri: [1, 1, iri],
  uri: [1, 1, iri],
  bnode: [0, 1, ({ factory }, a) => {
    if (a) {
      toSimpleString(a)
    }

    return factory.blankNode()
  }],
  strdt: [2, 2, ({ factory }, a, b) => {
    const value = toSimpleString(a)

    if (b.termType !== 'NamedNode') {
      throw new Error('strdt requires an IRI as datatype')
    }

    return factory.literal(value, b)
  }],
  strlang: [2, 2, ({ factory }, a, b) => {
    const value = toSimpleString(a)
    const language = toSimpleString(b)

    if (!language) {
      throw new Error('strlang requires a non-empty language tag')
    }

    return factory.literal(value, language)
  }],
  strlangdir: [3, 3, ({ factory }, a, b, c) => {
    const value = toSimpleString(a)
    const language = toSimpleString(b)
    const direction = toSimpleString(c)

    if (!language) {
      throw new Error('strlangdir requires a non-empty language tag')
    }

    if (direction !== 'ltr' && direction !== 'rtl') {
      throw new Error(`invalid direction: ${direction}`)
    }

    return factory.literal(value, { language, direction })
  }],
  uuid: [0, 0, ({ factory }) => factory.namedNode(`urn:uuid:${globalThis.crypto.randomUUID()}`)],
  struuid: [0, 0, ({ factory }) => factory.literal(globalThis.crypto.randomUUID())],

  strlen: [1, 1, ({ factory }, a) => integerTerm(factory, [...toStringLiteral(a).value].length)],
  substr: [2, 3, ({ factory }, a, b, c) => {
    const chars = [...toStringLiteral(a).value]
    const start = Math.round(promote(toNumeric(b), 'double'))
    const end = c ? start + Math.round(promote(toNumeric(c), 'double')) : Infinity
    const result = chars.filter((char, index) => index + 1 >= start && index + 1 < end)

    return stringLike(factory, result.join(''), a)
  }],
  ucase: [1, 1, ({ factory }, a) => stringLike(factory, toStringLiteral(a).value.toUpperCase(), a)],
  lcase: [1, 1, ({ factory }, a) => stringLike(factory, toStringLiteral(a).value.toLowerCase(), a)],
  strstarts: [2, 2, ({ factory }, a, b) => {
    checkCompatible(a, b)

    return booleanTerm(factory, a.value.startsWith(b.value))
  }],
  strends: [2, 2, ({ factory }, a, b) => {
    checkCompatible(a, b)

    return booleanTerm(factory, a.value.endsWith(b.value))
  }],
  contains: [2, 2, ({ factory }, a, b) => {
    checkCompatible(a, b)

    return booleanTerm(factory, a.value.includes(b.value))
  }],
  strbefore: [2, 2, ({ factory }, a, b) => {
    checkCompatible(a, b)

    const index = a.value.indexOf(b.value)

    if (index === -1) {
      return factory.literal('')
    }

    return stringLike(factory, a.value.slice(0, index), a)
  }],
  strafter: [2, 2, ({ factory }, a, b) => {
    checkCompatible(a, b)

    const index = a.value.indexOf(b.value)

    if (index === -1) {
      return factory.literal('')
    }

    return stringLike(factory, a.value.slice(index + b.value.length), a)
  }],
  concat: [0, Infinity, ({ factory }, ...args) => {
    args.forEach(toStringLiteral)

    const value = args.map(arg => arg.value).join('')
    const [first] = args
    const common = first && first.language && args.every(arg => arg.language && sameLanguage(arg, first))

    return stringLike(factory, value, common ? first : null)
  }],
  langMatches: [2, 2, ({ factory }, a, b) => {
    const tag = toSimpleString(a).toLowerCase()
    const range = toSimpleString(b).toLowerCase()

    if (range === '*') {
      return booleanTerm(factory, tag !== '')
    }

    return booleanTerm(factory, tag === range || tag.startsWith(`${range}-`))
  }],
  regex: [2, 3, ({ factory }, a, b, c) => {
    const regexp = toRegExp(b, c)

    return booleanTerm(factory, regexp.test(toStringLiteral(a).value))
  }],
  replace: [3, 4, ({ factory }, a, b, c, d) => {
    const regexp = toRegExp(b, d)
    const text = toStringLiteral(a).value
    const replacement = toReplacement(toSimpleString(c))

    if (regexp.test('')) {
      throw new Error('the pattern of replace must not match the empty string')
    }

    return stringLike(factory, text.replace(new RegExp(regexp.source, `${regexp.flags}g`), replacement), a)
  }],
  'encode-for-uri': [1, 1, ({ factory }, a) => {
    const value = encodeURIComponent(toStringLiteral(a).value)
      .replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)

    return factory.literal(value)
  }],

  abs: [1, 1, ({ factory }, a) => numericToTerm(factory, numericUnary(a, {
    integer: v => v < 0n ? -v : v,
    decimal: v => v.abs(),
    double: v => Math.abs(v)
  }))],
  round: [1, 1, ({ factory }, a) => numericToTerm(factory, numericUnary(a, {
    integer: v => v,
    decimal: v => v.round(),
    double: v => Math.round(v)
  }))],
  ceil: [1, 1, ({ factory }, a) => numericToTerm(factory, numericUnary(a, {
    integer: v => v,
    decimal: v => v.ceil(),
    double: v => Math.ceil(v)
  }))],
  floor: [1, 1, ({ factory }, a) => numericToTerm(factory, numericUnary(a, {
    integer: v => v,
    decimal: v => v.floor(),
    double: v => Math.floor(v)
  }))],
  rand: [0, 0, ({ factory }) => numericToTerm(factory, { type: 'double', value: Math.random() })],

  now: [0, 0, ({ factory, now }) => factory.literal(now.toISOString(), ns.xsd.dateTime)],
  year: [1, 1, ({ factory }, a) => integerTerm(factory, BigInt(toDateTime(a, ['dateTime', 'date']).year))],
  month: [1, 1, ({ factory }, a) => integerTerm(factory, BigInt(toDateTime(a, ['dateTime', 'date']).month))],
  day: [1, 1, ({ factory }, a) => integerTerm(factory, BigInt(toDateTime(a, ['dateTime', 'date']).day))],
  hours: [1, 1, ({ factory }, a) => integerTerm(factory, BigInt(toDateTime(a, ['dateTime', 'time']).hours))],
  minutes: [1, 1, ({ factory }, a) => integerTerm(factory, BigInt(toDateTime(a, ['dateTime', 'time']).minutes))],
  seconds: [1, 1, ({ factory }, a) => factory.literal(toDateTime(a, ['dateTime', 'time']).seconds, ns.xsd.decimal)],
  timezone: [1, 1, ({ factory }, a) => {
    const { tz } = toDateTime(a)

    if (!tz) {
      throw new Error('no timezone')
    }

    return factory.literal(formatDuration(tz), ns.xsd.dayTimeDuration)
  }],
  tz: [1, 1, ({ factory }, a) => factory.literal(toDateTime(a).tz || '')],

  triple: [3, 3, ({ factory }, s, p, o) => {
    if (s.termType !== 'NamedNode' && s.termType !== 'BlankNode') {
      throw new Error('the subject of a triple must be an IRI or a blank node')
    }

    if (p.termType !== 'NamedNode') {
      throw new Error('the predicate of a triple must be an IRI')
    }

    return factory.quad(s, p, o)
  }],
  subject: [1, 1, (context, a) => toTriple(a).subject],
  predicate: [1, 1, (context, a) => toTriple(a).predicate],
  object: [1, 1, (context, a) => toTriple(a).object],
  isTriple: [1, 1, ({ factory }, a) => booleanTerm(factory, a.termType === 'Quad')]
}

function iri ({ factory }, a) {
  if (a.termType === 'NamedNode') {
    return a
  }

  return factory.namedNode(toSimpleString(a))
}

function toTriple (term) {
  if (term.termType !== 'Quad') {
    throw new Error('not a triple term')
  }

  return term
}

function valueOf (arg) {
  if (arg.error) {
    throw arg.error
  }

  if (arg.unbound) {
    throw new Error('unbound value')
  }

  return arg.term
}

function ebvOf (arg) {
  try {
    return { value: ebv(valueOf(arg)) }
  } catch (err) {
    return { error: err }
  }
}

const special = {
  bound: [1, 1, async ({ factory }, a) => {
    const arg = await a()

    if (arg.error) {
      throw arg.error
    }

    return booleanTerm(factory, !arg.unbound)
  }],
  if: [3, 3, async (context, condition, thenArg, elseArg) => {
    const value = ebv(valueOf(await condition()))

    return valueOf(await (value ? thenArg() : elseArg()))
  }],
  coalesce: [0, Infinity, async (context, ...args) => {
    for (const arg of args) {
      const result = await arg()

      if (result.term) {
        return result.term
      }
    }

    throw new Error('all arguments of coalesce are unbound or errors')
  }],
  'logical-and': [2, 2, async ({ factory }, a, b) => {
    const [x, y] = (await Promise.all([a(), b()])).map(ebvOf)

    if (x.value === false || y.value === false) {
      return booleanTerm(factory, false)
    }

    if (x.error || y.error) {
      throw x.error || y.error
    }

    return booleanTerm(factory, true)
  }],
  'logical-or': [2, 2, async ({ factory }, a, b) => {
    const [x, y] = (await Promise.all([a(), b()])).map(ebvOf)

    if (x.value === true || y.value === true) {
      return booleanTerm(factory, true)
    }

    if (x.error || y.error) {
      throw x.error || y.error
    }

    return booleanTerm(factory, false)
  }]
}

export {
  special,
  standard
}
