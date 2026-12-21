import { booleanTerm } from '../../compare.js'
import * as ns from '../../namespaces.js'
import { copyArg, nodeExpArg, nodeExpFuncArg } from '../../node-expr/compile.js'

const nodesArg = {
  ...nodeExpArg,
  property: ns.shnex.nodes,
  default: ({ focusNode }) => focusNode
}

function compileFindFirst (funcContext) {
  return funcContext.compile([{
    ...copyArg,
    property: ns.shnex.findFirst
  }, nodesArg], async ({ engine, focusNode, now }, findFirst, nodes) => {
    for (const node of nodes) {
      const report = await engine.validate(node, findFirst, { now })

      if (report.conforms) {
        return focusNode.node([node.term])
      }
    }

    return focusNode.node([])
  })
}

function compileFlatMap (funcContext) {
  return funcContext.compile([{
    ...nodeExpFuncArg,
    property: ns.shnex.flatMap
  }, nodesArg], async ({ focusNode }, flatMap, nodes) => {
    const results = []

    for (const node of nodes) {
      results.push(...(await flatMap({ focusNode: node })).terms)
    }

    return focusNode.node(results)
  })
}

function compileMatchAll (funcContext) {
  return funcContext.compile([{
    ...copyArg,
    property: ns.shnex.matchAll
  }, nodesArg], async ({ engine, factory, focusNode, now }, matchAll, nodes) => {
    for (const node of nodes) {
      const report = await engine.validate(node, matchAll, { now })

      if (!report.conforms) {
        return focusNode.node([booleanTerm(factory, false)])
      }
    }

    return focusNode.node([booleanTerm(factory, true)])
  })
}

export {
  compileFindFirst,
  compileFlatMap,
  compileMatchAll,
  nodesArg
}
