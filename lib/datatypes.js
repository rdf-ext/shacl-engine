// helpers for the registry of the context which throw instead of returning null
function requireNumeric (datatypes, term) {
  const value = datatypes.toNumeric(term)

  if (!value) {
    throw new Error(`not a numeric value: ${term?.value}`)
  }

  return value
}

function toNonNegativeInteger (datatypes, term, property) {
  const value = datatypes.toNumeric(term)

  if (!value?.isInteger() || value.value < 0n) {
    throw new Error(`${property.value} requires a non-negative integer`)
  }

  return value.toNumber()
}

export {
  requireNumeric,
  toNonNegativeInteger
}
