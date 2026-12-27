import * as ns from './namespaces.js'

const stringTypes = new Set([
  ns.xsd.string.value,
  ns.rdf.langString.value,
  ns.rdf.dirLangString.value
])

function isBoolean (term) {
  return term?.termType === 'Literal' && ns.xsd.boolean.equals(term.datatype)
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

function ptrTermEquals (ptrA, ptrB) {
  const termA = ptrA.term
  const termB = ptrB.term

  return Boolean(termA && termB && termA.equals(termB))
}

export {
  isSimpleString,
  isStringLiteral,
  isTrue,
  ptrTermEquals
}
