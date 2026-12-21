import TermSet from '@rdfjs/term-set'
import { booleanTerm } from '../../compare.js'
import * as ns from '../../namespaces.js'
import { copyArg, nodeExpArg } from '../../node-expr/compile.js'

function compileConformsToShape (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.conformsToShape,
    asArray: true
  }], async ({ engine, factory, focusNode, now }, arg) => {
    const [node, shape] = arg

    if (node.length === 0 || shape.length === 0) {
      return focusNode.node([])
    }

    const report = await engine.validate(node, shape, { now })

    return focusNode.node([booleanTerm(factory, report.conforms)])
  })
}

function compileInstanceOf (funcContext) {
  return funcContext.compile([{
    ...nodeExpArg,
    property: ns.shnex.instancesOf
  }], async ({ classResolver, focusNode }, instanceOf) => {
    if (instanceOf.terms.some(term => term.termType !== 'NamedNode')) {
      throw new Error(`${ns.shnex.instancesOf.value} requires IRIs as classes`)
    }

    const resolvedClasses = classResolver.subClasses(instanceOf.terms)

    return focusNode.node([...new TermSet(focusNode.node(resolvedClasses).in([ns.rdf.type]).terms)])
  })
}

function compileNodesMatching (funcContext) {
  return funcContext.compile([{
    ...copyArg,
    property: ns.shnex.nodesMatching
  }], async ({ engine, factory, focusNode, now }, nodesMatching) => {
    const terms = []
    const nodes = focusNode.node(new TermSet(focusNode.node([null]).in().terms))

    for (const node of nodes) {
      const report = await engine.validate(node, nodesMatching, { now })

      if (report.conforms) {
        terms.push(node.term)
      }
    }

    return focusNode.node(terms)
  })
}

export {
  compileConformsToShape,
  compileInstanceOf,
  compileNodesMatching
}
