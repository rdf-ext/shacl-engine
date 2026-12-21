import { orderCompare } from '../../compare.js'
import * as ns from '../../namespaces.js'
import { nodeExpArg } from '../../node-expr/compile.js'
import { arithmetic, integerTerm, numericToTerm, toNumeric } from '../../numeric.js'

function compileCount (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.count
  }], async ({ factory, focusNode }, arg) => {
    return focusNode.node([integerTerm(factory, arg.terms.length)])
  })
}

function compileExtreme (funcContext, property, sign) {
  return funcContext.compile([{
    ...nodeExpArg,
    property
  }], async ({ focusNode }, arg) => {
    let result = null

    for (const term of arg.terms) {
      if (!result || sign * orderCompare(term, result) > 0) {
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
  }], async ({ factory, focusNode }, arg) => {
    let sum = { type: 'integer', value: 0n }

    for (const term of arg.terms) {
      sum = arithmetic(sum, toNumeric(term), '+')
    }

    return focusNode.node([numericToTerm(factory, sum)])
  })
}

export {
  compileCount,
  compileMax,
  compileMin,
  compileSum
}
