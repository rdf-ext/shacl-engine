import ArithmeticValue from 'rdf-datatypes/ArithmeticValue.js'
import { requireNumeric } from '../../datatypes.js'
import * as ns from '../../namespaces.js'
import { nodeExpArg } from '../../node-expr/compile.js'

function compileCount (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.count
  }], async ({ datatypes, focusNode }, arg) => {
    return focusNode.node([datatypes.fromValue(arg.terms.length)])
  })
}

function compileExtreme (funcContext, property, sign) {
  return funcContext.compile([{
    ...nodeExpArg,
    property
  }], async ({ datatypes, focusNode }, arg) => {
    let result = null

    for (const term of arg.terms) {
      if (!result || sign * datatypes.order(term, result) > 0) {
        result = term
      }
    }

    return focusNode.node(result ? [result] : [])
  })
}

function compileMax (funcContext) {
  return compileExtreme(funcContext, ns.shnex.max, 1)
}

function compileMin (funcContext) {
  return compileExtreme(funcContext, ns.shnex.min, -1)
}

function compileSum (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.sum
  }], async ({ datatypes, focusNode }, arg) => {
    let sum = ArithmeticValue.from(0n)

    for (const term of arg.terms) {
      sum = sum.add(requireNumeric(datatypes, term))
    }

    return focusNode.node([datatypes.fromValue(sum)])
  })
}

export {
  compileCount,
  compileMax,
  compileMin,
  compileSum
}
