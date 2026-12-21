import TermMap from '@rdfjs/term-map'
import { isTrue } from '../../compare.js'
import * as ns from '../../namespaces.js'

function compileExpression (shape, context) {
  const expressionPtr = shape.ptr.out([ns.sh.expression])
  const expressionFunc = context.functionRegistry.compile(expressionPtr)

  return {
    node: validateExpression(expressionFunc, expressionPtr),
    value: validateExpression(expressionFunc, expressionPtr)
  }
}

function validateExpression (expressionFunc, expressionPtr) {
  return async context => {
    const value = context.focusNode.node([context.valueOrNode.term])
    const result = await expressionFunc(context.create({ variables: new Map([['value', value]]) }))
    const success = result.terms.length === 1 && isTrue(result.term)

    context.test(success, ns.sh.ExpressionConstraintComponent, {
      args: { expression: result.value },
      copySource: true,
      message: [context.factory.literal('Expression is {$expression}, expected true')],
      source: expressionPtr.terms,
      value: context.valueOrNode
    })
  }
}

const constraints = new TermMap([
  [ns.sh.expression, compileExpression]
])

export {
  constraints as default,
  compileExpression
}
