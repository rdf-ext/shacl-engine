import TermSet from '@rdfjs/term-set'
import { toNonNegativeInteger } from '../../datatypes.js'
import * as ns from '../../namespaces.js'
import { copyArg, nodeExpArg, nodeExpFuncArg } from '../../node-expr/compile.js'
import { isTrue } from '../../terms.js'
import { nodesArg } from './advanced-sequence.js'

function compileConcat (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.concat,
    asArray: true
  }], async ({ focusNode }, arg) => {
    if (!Array.isArray(arg)) {
      return focusNode.node([])
    }

    return focusNode.node(arg.flatMap(list => list.terms))
  })
}

function compileDistinct (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.distinct
  }], async ({ focusNode }, nodes) => {
    return focusNode.node([...new TermSet(nodes.terms)])
  })
}

function compileFilterShape (funcContext) {
  return funcContext.compile([{
    ...copyArg,
    property: ns.shnex.filterShape
  }, nodesArg], async ({ engine, focusNode, now }, filterShape, nodes) => {
    const terms = []

    for (const node of nodes) {
      const report = await engine.validate(node, filterShape, { now })

      if (report.conforms) {
        terms.push(node.term)
      }
    }

    return focusNode.node(terms)
  })
}

function compileIntersection (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.intersection,
    asArray: true
  }], async ({ focusNode }, arg) => {
    if (!Array.isArray(arg) || arg.length === 0) {
      return focusNode.node([])
    }

    const sets = arg.slice(1).map(arg => new TermSet(arg.terms))
    const intersections = new TermSet()

    for (const term of arg[0].terms) {
      if (sets.every(set => set.has(term))) {
        intersections.add(term)
      }
    }

    return focusNode.node([...intersections])
  })
}

function compileLimit (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.limit
  }, nodesArg], async ({ datatypes, focusNode }, limit, nodes) => {
    const terms = nodes.terms

    return focusNode.node(terms.slice(0, toNonNegativeInteger(datatypes, limit.term, ns.shnex.limit)))
  })
}

function compileOffset (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.offset
  }, nodesArg], async ({ datatypes, focusNode }, offset, nodes) => {
    const terms = nodes.terms

    return focusNode.node(terms.slice(toNonNegativeInteger(datatypes, offset.term, ns.shnex.offset)))
  })
}

function compileOrderBy (funcContext) {
  return funcContext.compile([{
    ...nodeExpFuncArg,
    property: ns.shnex.orderBy
  }, {
    ...nodeExpArg,
    property: ns.shnex.desc
  }, nodesArg], async ({ datatypes, focusNode }, orderBy, desc, nodes) => {
    const sign = isTrue(desc.term) ? -1 : 1
    const items = []

    for (const node of nodes) {
      const key = await orderBy({ focusNode: node })

      items.push({ key: key.terms[0], term: node.term })
    }

    // negate the comparison instead of reversing the result, so nodes with equal keys keep their order
    items.sort((a, b) => sign * datatypes.order(a.key, b.key))

    return focusNode.node(items.map(item => item.term))
  })
}

function compileRemove (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.remove
  }, nodesArg], async ({ focusNode }, remove, nodes) => {
    const toRemove = new TermSet(remove.terms)

    return focusNode.node(nodes.terms.filter(term => !toRemove.has(term)))
  })
}

export {
  compileConcat,
  compileDistinct,
  compileFilterShape,
  compileIntersection,
  compileLimit,
  compileOffset,
  compileOrderBy,
  compileRemove
}
