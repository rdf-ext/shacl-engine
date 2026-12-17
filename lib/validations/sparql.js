import * as ns from '../namespaces.js'
import parsePath from '../parsePath.js'
import { bindingsToObject, select, stringifyPath } from '../sparql.js'

function stringifyPrefixes (ptr, prefixes = []) {
  for (const imports of ptr.out([ns.owl.imports])) {
    stringifyPrefixes(imports, prefixes)
  }

  for (const declare of ptr.out([ns.sh.declare])) {
    const prefix = declare.out([ns.sh.prefix]).value
    const namespace = declare.out([ns.sh.namespace]).value

    prefixes.push(`PREFIX ${prefix}: <${namespace}>`)
  }

  return prefixes
}

function compileSparql (shape) {
  const sparqlPath = stringifyPath(shape.path)

  const constraints = [...shape.sparql].map(sparql => {
    const select = sparql.out([ns.sh.select]).value
    const prefixes = stringifyPrefixes(sparql.out([ns.sh.prefixes]))
    const message = sparql.out([ns.sh.message]).terms

    const query = [...prefixes, select]
      .filter(Boolean)
      .join('\n')
      .split('$PATH')
      .join(sparqlPath)

    return { message, query, source: sparql.terms }
  })

  return {
    generic: validateSparql(constraints)
  }
}

function validateSparql (constraints) {
  return async context => {
    const dataset = context.focusNode.dataset
    const factory = context.factory
    const bindings = [[factory.variable('this'), context.focusNode.term]]

    for (const { message, query, source } of constraints) {
      const rows = await select({ bindings, dataset, factory, query })

      for (const row of rows) {
        const args = bindingsToObject(row)
        const path = row.has('path') && parsePath(context.focusNode.node([row.get('path')]))
        const value = context.focusNode.node([row.get('value') || context.focusNode.term])

        context.violation(ns.sh.SPARQLConstraintComponent, { args, message, path, source, value })
      }

      if (rows.length === 0) {
        context.debug(ns.sh.SPARQLConstraintComponent, { source })
      }
    }
  }
}

export {
  compileSparql
}
