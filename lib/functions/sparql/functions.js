import ArithmeticValue from 'rdf-datatypes/ArithmeticValue.js'
import { langMatches, sameLanguage } from 'rdf-datatypes/language.js'
import { requireNumeric } from '../../datatypes.js'
import * as ns from '../../namespaces.js'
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

const standard = {
  plus: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(requireNumeric(datatypes, a).add(requireNumeric(datatypes, b)))],
  subtract: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(requireNumeric(datatypes, a).subtract(requireNumeric(datatypes, b)))],
  multiply: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(requireNumeric(datatypes, a).multiply(requireNumeric(datatypes, b)))],
  divide: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(requireNumeric(datatypes, a).divide(requireNumeric(datatypes, b)))],
  'unary-minus': [1, 1, ({ datatypes }, a) => datatypes.fromValue(requireNumeric(datatypes, a).negate())],
  'unary-plus': [1, 1, ({ datatypes }, a) => datatypes.fromValue(requireNumeric(datatypes, a))],

  equals: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(equals(datatypes, a, b))],
  'not-equals': [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(!equals(datatypes, a, b))],
  'greater-than': [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(lessThan(datatypes, b, a))],
  'greater-than-or-equal': [2, 2, ({ datatypes }, a, b) => {
    return datatypes.fromValue(lessThan(datatypes, b, a) || equals(datatypes, a, b))
  }],
  'less-than': [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(lessThan(datatypes, a, b))],
  'less-than-or-equal': [2, 2, ({ datatypes }, a, b) => {
    return datatypes.fromValue(lessThan(datatypes, a, b) || equals(datatypes, a, b))
  }],
  'logical-not': [1, 1, ({ datatypes }, a) => datatypes.fromValue(!ebv(datatypes, a))],

  sameTerm: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(a.equals(b))],
  sameValue: [2, 2, ({ datatypes }, a, b) => datatypes.fromValue(sameValue(datatypes, a, b))],
  isIRI: [1, 1, ({ datatypes }, a) => datatypes.fromValue(a.termType === 'NamedNode')],
  isURI: [1, 1, ({ datatypes }, a) => datatypes.fromValue(a.termType === 'NamedNode')],
  isBlank: [1, 1, ({ datatypes }, a) => datatypes.fromValue(a.termType === 'BlankNode')],
  isLiteral: [1, 1, ({ datatypes }, a) => datatypes.fromValue(a.termType === 'Literal')],
  isNumeric: [1, 1, ({ datatypes }, a) => datatypes.fromValue(datatypes.toNumeric(a) !== null)],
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
  hasLang: [1, 1, ({ datatypes }, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('hasLang requires a literal')
    }

    return datatypes.fromValue(Boolean(a.language))
  }],
  hasLangdir: [1, 1, ({ datatypes }, a) => {
    if (a.termType !== 'Literal') {
      throw new Error('hasLangdir requires a literal')
    }

    return datatypes.fromValue(Boolean(a.direction))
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

  strlen: [1, 1, ({ datatypes }, a) => datatypes.fromValue([...toStringLiteral(a).value].length)],
  substr: [2, 3, ({ datatypes, factory }, a, b, c) => {
    const chars = [...toStringLiteral(a).value]
    const start = Math.round(requireNumeric(datatypes, b).toNumber())
    const end = c ? start + Math.round(requireNumeric(datatypes, c).toNumber()) : Infinity
    const result = chars.filter((char, index) => index + 1 >= start && index + 1 < end)

    return stringLike(factory, result.join(''), a)
  }],
  ucase: [1, 1, ({ factory }, a) => stringLike(factory, toStringLiteral(a).value.toUpperCase(), a)],
  lcase: [1, 1, ({ factory }, a) => stringLike(factory, toStringLiteral(a).value.toLowerCase(), a)],
  strstarts: [2, 2, ({ datatypes }, a, b) => {
    checkCompatible(a, b)

    return datatypes.fromValue(a.value.startsWith(b.value))
  }],
  strends: [2, 2, ({ datatypes }, a, b) => {
    checkCompatible(a, b)

    return datatypes.fromValue(a.value.endsWith(b.value))
  }],
  contains: [2, 2, ({ datatypes }, a, b) => {
    checkCompatible(a, b)

    return datatypes.fromValue(a.value.includes(b.value))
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
  langMatches: [2, 2, ({ datatypes }, a, b) => {
    const tag = toSimpleString(a)
    const range = toSimpleString(b)

    return datatypes.fromValue(langMatches(tag, range))
  }],
  regex: [2, 3, ({ datatypes }, a, b, c) => {
    const regexp = toRegExp(b, c)

    return datatypes.fromValue(regexp.test(toStringLiteral(a).value))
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

  abs: [1, 1, ({ datatypes }, a) => datatypes.fromValue(requireNumeric(datatypes, a).abs())],
  round: [1, 1, ({ datatypes }, a) => datatypes.fromValue(requireNumeric(datatypes, a).round())],
  ceil: [1, 1, ({ datatypes }, a) => datatypes.fromValue(requireNumeric(datatypes, a).ceil())],
  floor: [1, 1, ({ datatypes }, a) => datatypes.fromValue(requireNumeric(datatypes, a).floor())],
  rand: [0, 0, ({ datatypes }) => datatypes.fromValue(ArithmeticValue.from(Math.random()).toDouble())],

  now: [0, 0, ({ factory, now }) => factory.literal(now.toISOString(), ns.xsd.dateTime)],
  year: [1, 1, ({ datatypes }, a) => datatypes.fromValue(toDateTime(datatypes, a, ['dateTime', 'date']).year)],
  month: [1, 1, ({ datatypes }, a) => datatypes.fromValue(toDateTime(datatypes, a, ['dateTime', 'date']).month)],
  day: [1, 1, ({ datatypes }, a) => datatypes.fromValue(toDateTime(datatypes, a, ['dateTime', 'date']).day)],
  hours: [1, 1, ({ datatypes }, a) => datatypes.fromValue(toDateTime(datatypes, a, ['dateTime', 'time']).hours)],
  minutes: [1, 1, ({ datatypes }, a) => datatypes.fromValue(toDateTime(datatypes, a, ['dateTime', 'time']).minutes)],
  seconds: [1, 1, ({ datatypes, factory }, a) => {
    return factory.literal(toDateTime(datatypes, a, ['dateTime', 'time']).seconds, ns.xsd.decimal)
  }],
  timezone: [1, 1, ({ datatypes, factory }, a) => {
    const { timezoneDuration } = toDateTime(datatypes, a)

    if (!timezoneDuration) {
      throw new Error('no timezone')
    }

    return factory.literal(timezoneDuration, ns.xsd.dayTimeDuration)
  }],
  tz: [1, 1, ({ datatypes, factory }, a) => factory.literal(toDateTime(datatypes, a).timezone)],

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
  isTriple: [1, 1, ({ datatypes }, a) => datatypes.fromValue(a.termType === 'Quad')]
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

function ebvOf (datatypes, arg) {
  try {
    return { value: ebv(datatypes, valueOf(arg)) }
  } catch (err) {
    return { error: err }
  }
}

const special = {
  bound: [1, 1, async ({ datatypes }, a) => {
    const arg = await a()

    if (arg.error) {
      throw arg.error
    }

    return datatypes.fromValue(!arg.unbound)
  }],
  if: [3, 3, async (context, condition, thenArg, elseArg) => {
    const value = ebv(context.datatypes, valueOf(await condition()))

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
  'logical-and': [2, 2, async ({ datatypes }, a, b) => {
    const [x, y] = (await Promise.all([a(), b()])).map(arg => ebvOf(datatypes, arg))

    if (x.value === false || y.value === false) {
      return datatypes.fromValue(false)
    }

    if (x.error || y.error) {
      throw x.error || y.error
    }

    return datatypes.fromValue(true)
  }],
  'logical-or': [2, 2, async ({ datatypes }, a, b) => {
    const [x, y] = (await Promise.all([a(), b()])).map(arg => ebvOf(datatypes, arg))

    if (x.value === true || y.value === true) {
      return datatypes.fromValue(true)
    }

    if (x.error || y.error) {
      throw x.error || y.error
    }

    return datatypes.fromValue(false)
  }]
}

export {
  special,
  standard
}
