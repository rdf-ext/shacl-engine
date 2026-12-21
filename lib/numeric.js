import * as ns from './namespaces.js'

const numericRank = {
  integer: 0,
  decimal: 1,
  float: 2,
  double: 3
}

const integerTypes = new Map(Object.entries({
  integer: [null, null],
  nonPositiveInteger: [null, 0n],
  negativeInteger: [null, -1n],
  long: [-(2n ** 63n), 2n ** 63n - 1n],
  int: [-(2n ** 31n), 2n ** 31n - 1n],
  short: [-(2n ** 15n), 2n ** 15n - 1n],
  byte: [-(2n ** 7n), 2n ** 7n - 1n],
  nonNegativeInteger: [0n, null],
  unsignedLong: [0n, 2n ** 64n - 1n],
  unsignedInt: [0n, 2n ** 32n - 1n],
  unsignedShort: [0n, 2n ** 16n - 1n],
  unsignedByte: [0n, 2n ** 8n - 1n],
  positiveInteger: [1n, null]
}).map(([name, range]) => [ns.xsd[name].value, range]))

const integerPattern = /^[+-]?\d+$/
const decimalPattern = /^([+-]?)(\d*)(?:\.(\d*))?$/
const doublePattern = /^([+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?|[+-]?INF|NaN)$/

class Decimal {
  constructor (n, scale = 0) {
    this.n = n
    this.scale = scale
  }

  static parse (value) {
    const match = decimalPattern.exec(value)

    if (!match || (!match[2] && !match[3])) {
      return null
    }

    const [, sign, int = '', frac = ''] = match
    const n = BigInt(`${sign}${int || '0'}${frac}`)

    return new Decimal(n, frac.length).normalize()
  }

  static fromBigInt (n) {
    return new Decimal(n, 0)
  }

  static align (a, b) {
    const scale = Math.max(a.scale, b.scale)

    return [a.n * 10n ** BigInt(scale - a.scale), b.n * 10n ** BigInt(scale - b.scale), scale]
  }

  add (other) {
    const [a, b, scale] = Decimal.align(this, other)

    return new Decimal(a + b, scale).normalize()
  }

  sub (other) {
    const [a, b, scale] = Decimal.align(this, other)

    return new Decimal(a - b, scale).normalize()
  }

  mul (other) {
    return new Decimal(this.n * other.n, this.scale + other.scale).normalize()
  }

  div (other, precision = 24) {
    if (other.n === 0n) {
      throw new Error('division by zero')
    }

    const numerator = this.n * 10n ** BigInt(other.scale + precision)
    const denominator = other.n * 10n ** BigInt(this.scale)

    return new Decimal(numerator / denominator, precision).normalize()
  }

  cmp (other) {
    const [a, b] = Decimal.align(this, other)

    return a < b ? -1 : a > b ? 1 : 0
  }

  neg () {
    return new Decimal(-this.n, this.scale)
  }

  abs () {
    return this.n < 0n ? this.neg() : this
  }

  floor () {
    const factor = 10n ** BigInt(this.scale)
    let q = this.n / factor

    if (this.n < 0n && q * factor !== this.n) {
      q -= 1n
    }

    return new Decimal(q, 0)
  }

  ceil () {
    return this.neg().floor().neg()
  }

  round () {
    return this.add(new Decimal(5n, 1)).floor()
  }

  isZero () {
    return this.n === 0n
  }

  normalize () {
    let { n, scale } = this

    while (scale > 0 && n % 10n === 0n) {
      n /= 10n
      scale--
    }

    return new Decimal(n, scale)
  }

  toNumber () {
    return Number(this.toString())
  }

  toString () {
    const negative = this.n < 0n
    const digits = (negative ? -this.n : this.n).toString().padStart(this.scale + 1, '0')
    const int = digits.slice(0, digits.length - this.scale)
    const frac = digits.slice(digits.length - this.scale) || '0'

    return `${negative ? '-' : ''}${int}.${frac}`
  }
}

function numericType (term) {
  if (!term || term.termType !== 'Literal') {
    return null
  }

  const datatype = term.datatype.value

  if (integerTypes.has(datatype)) {
    return 'integer'
  }

  if (datatype === ns.xsd.decimal.value) {
    return 'decimal'
  }

  if (datatype === ns.xsd.float.value) {
    return 'float'
  }

  if (datatype === ns.xsd.double.value) {
    return 'double'
  }

  return null
}

function parseDouble (value) {
  if (!doublePattern.test(value)) {
    return null
  }

  if (value === 'INF' || value === '+INF') {
    return Infinity
  }

  if (value === '-INF') {
    return -Infinity
  }

  return Number(value)
}

function parseNumeric (term) {
  const type = numericType(term)

  if (!type) {
    return null
  }

  const value = term.value.trim()

  if (type === 'integer') {
    if (!integerPattern.test(value)) {
      return null
    }

    const integer = BigInt(value)
    const [min, max] = integerTypes.get(term.datatype.value)

    if ((min !== null && integer < min) || (max !== null && integer > max)) {
      return null
    }

    return { type, value: integer }
  }

  if (type === 'decimal') {
    const decimal = Decimal.parse(value)

    return decimal ? { type, value: decimal } : null
  }

  const number = parseDouble(value)

  if (number === null) {
    return null
  }

  return { type, value: type === 'float' ? Math.fround(number) : number }
}

function parseInteger (term) {
  const numeric = parseNumeric(term)

  return numeric?.type === 'integer' ? numeric.value : null
}

function toNonNegativeInteger (term, property) {
  const value = parseInteger(term)

  if (value === null || value < 0n) {
    throw new Error(`${property.value} requires a non-negative integer`)
  }

  return Number(value)
}

function promote (numeric, type) {
  if (numeric.type === type) {
    return numeric.value
  }

  if (type === 'decimal') {
    return Decimal.fromBigInt(numeric.value)
  }

  if (numeric.type === 'integer') {
    return Number(numeric.value)
  }

  if (numeric.type === 'decimal') {
    return numeric.value.toNumber()
  }

  return numeric.value
}

function commonType (a, b) {
  return numericRank[a.type] >= numericRank[b.type] ? a.type : b.type
}

function compareNumeric (a, b) {
  const type = commonType(a, b)
  const x = promote(a, type)
  const y = promote(b, type)

  if (type === 'integer') {
    return x < y ? -1 : x > y ? 1 : 0
  }

  if (type === 'decimal') {
    return x.cmp(y)
  }

  if (Number.isNaN(x) || Number.isNaN(y)) {
    return NaN
  }

  return x < y ? -1 : x > y ? 1 : 0
}

const numericTypeTerms = {
  integer: ns.xsd.integer,
  decimal: ns.xsd.decimal,
  float: ns.xsd.float,
  double: ns.xsd.double
}

function toNumeric (term) {
  const numeric = parseNumeric(term)

  if (!numeric) {
    throw new Error(`not a numeric value: ${term?.value}`)
  }

  return numeric
}

function formatDouble (value) {
  if (Number.isNaN(value)) {
    return 'NaN'
  }

  if (value === Infinity) {
    return 'INF'
  }

  if (value === -Infinity) {
    return '-INF'
  }

  if (Object.is(value, -0)) {
    return '-0.0E0'
  }

  const [mantissa, exponent] = value.toExponential().split('e')

  return `${mantissa.includes('.') ? mantissa : `${mantissa}.0`}E${parseInt(exponent)}`
}

function numericToTerm (factory, { type, value }) {
  let lexical

  if (type === 'integer') {
    lexical = value.toString()
  } else if (type === 'decimal') {
    lexical = value.toString()
  } else {
    lexical = formatDouble(type === 'float' ? Math.fround(value) : value)
  }

  return factory.literal(lexical, numericTypeTerms[type])
}

function arithmetic (a, b, operator) {
  const type = commonType(a, b)
  const x = promote(a, type)
  const y = promote(b, type)

  if (type === 'integer') {
    if (operator === '/') {
      return { type: 'decimal', value: Decimal.fromBigInt(x).div(Decimal.fromBigInt(y)) }
    }

    if (operator === '+') {
      return { type, value: x + y }
    }

    if (operator === '-') {
      return { type, value: x - y }
    }

    return { type, value: x * y }
  }

  if (type === 'decimal') {
    if (operator === '+') {
      return { type, value: x.add(y) }
    }

    if (operator === '-') {
      return { type, value: x.sub(y) }
    }

    if (operator === '*') {
      return { type, value: x.mul(y) }
    }

    return { type, value: x.div(y) }
  }

  let result

  if (operator === '+') {
    result = x + y
  } else if (operator === '-') {
    result = x - y
  } else if (operator === '*') {
    result = x * y
  } else {
    result = x / y
  }

  return { type, value: type === 'float' ? Math.fround(result) : result }
}

function integerTerm (factory, value) {
  return factory.literal(value.toString(), ns.xsd.integer)
}

export {
  Decimal,
  arithmetic,
  compareNumeric,
  integerTerm,
  numericToTerm,
  numericType,
  parseInteger,
  parseNumeric,
  promote,
  toNonNegativeInteger,
  toNumeric
}
