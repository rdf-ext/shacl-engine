import TermSet from '@rdfjs/term-set'
import { booleanTerm, isTrue } from '../../compare.js'
import * as ns from '../../namespaces.js'
import { nodeExpArg, nodeExpFuncArg, pathArg } from '../../node-expr/compile.js'

function compileEmpty () {
  return ({ focusNode }) => focusNode.node([])
}

function compileExists (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.exists
  }], async ({ factory, focusNode }, arg) => {
    const exists = arg.length !== 0

    return focusNode.node([booleanTerm(factory, exists)])
  })
}

function compileIf (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.if
  }, {
    ...nodeExpFuncArg,
    property: ns.shnex.then
  }, {
    ...nodeExpFuncArg,
    property: ns.shnex.else
  }], async (context, condition, thenFunc, elseFunc) => {
    if (condition.terms.length === 1 && isTrue(condition.term)) {
      return thenFunc()
    }

    return elseFunc()
  })
}

function compilePathValues (funcContext) {
  return funcContext.compile([{
    ...pathArg,
    property: ns.shnex.pathValues
  }, {
    ...nodeExpArg,
    property: ns.shnex.focusNode,
    default: ({ focusNode }) => focusNode
  }], async ({ focusNode }, steps, start) => {
    if (start.terms.length === 0) {
      return focusNode.node([])
    }

    if (start.terms.length > 1) {
      throw new Error(`${ns.shnex.pathValues.value} requires at most one focus node`)
    }

    return focusNode.node([...new TermSet(start.executeAll(steps).terms)])
  })
}

function compileVar (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.var
  }], async ({ focusNode, variables }, arg) => {
    if (arg.value === 'focusNode') {
      return focusNode.node(focusNode.terms)
    }

    return variables.get(arg.value) || focusNode.node([])
  })
}

export {
  compileEmpty,
  compileExists,
  compileIf,
  compilePathValues,
  compileVar
}
