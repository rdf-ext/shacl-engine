import { QueryEngine } from '@comunica/query-sparql-rdfjs-lite'
import { BlankNodeScoped } from '@comunica/utils-data-factory'
import { toAlgebra } from '@traqula/algebra-sparql-1-2'
import { AlgebraFactory, Types } from '@traqula/algebra-transformations-1-1'
import { Parser } from '@traqula/parser-sparql-1-2'
import { Readable } from 'readable-stream'
import * as ns from '../../namespaces.js'

// Comunica scopes blank nodes per source: a blank node _:x from the source with the id SOURCE_ID becomes
// a BlankNodeScoped with the value bc_<SOURCE_ID>_x. There is always exactly one source, so the id is 0.
const SOURCE_ID = '0'
const SKOLEM_PREFIX = `urn:comunica_skolem:source_${SOURCE_ID}:`
const SCOPED_PREFIX = `bc_${SOURCE_ID}_`

function scopeTerm (term, factory) {
  if (term.termType === 'BlankNode') {
    return new BlankNodeScoped(`${SCOPED_PREFIX}${term.value}`, factory.namedNode(`${SKOLEM_PREFIX}${term.value}`))
  }

  if (term.termType === 'Quad') {
    return factory.quad(
      scopeTerm(term.subject, factory),
      scopeTerm(term.predicate, factory),
      scopeTerm(term.object, factory),
      scopeTerm(term.graph, factory)
    )
  }

  return term
}

function unscopeTerm (term, factory) {
  if (term.termType === 'BlankNode' && term.value.startsWith(SCOPED_PREFIX)) {
    return factory.blankNode(term.value.slice(SCOPED_PREFIX.length))
  }

  if (term.termType === 'Quad') {
    return factory.quad(
      unscopeTerm(term.subject, factory),
      unscopeTerm(term.predicate, factory),
      unscopeTerm(term.object, factory),
      unscopeTerm(term.graph, factory)
    )
  }

  return term
}

function mapOperations (node, callback) {
  if (Array.isArray(node)) {
    return node.map(child => mapOperations(child, callback))
  }

  if (!node || typeof node !== 'object' || node.termType) {
    return node
  }

  const copy = {}

  for (const [key, value] of Object.entries(node)) {
    copy[key] = mapOperations(value, callback)
  }

  return callback(copy)
}

function checkPreBindingRestrictions (operation, names) {
  mapOperations(operation, op => {
    if (op.type === Types.MINUS) {
      throw new Error('SPARQL queries with pre-bound variables must not contain a MINUS clause')
    }

    if (op.type === Types.VALUES && op.variables.some(v => names.has(v.value))) {
      throw new Error('SPARQL queries must not contain a VALUES clause that mentions a pre-bound variable')
    }

    if (op.type === Types.EXTEND && names.has(op.variable.value)) {
      throw new Error(`SPARQL queries must not use AS ?${op.variable.value} for a pre-bound variable`)
    }

    return op
  })
}

function insertValues (operation, bindings, factory) {
  const algebraFactory = new AlgebraFactory(factory)
  const variables = Object.keys(bindings).map(name => factory.variable(name))
  const row = Object.fromEntries(Object.entries(bindings).map(([name, term]) => [name, scopeTerm(term, factory)]))

  return mapOperations(operation, op => {
    const isGraphVar = op.type === Types.GRAPH && op.name && op.name.termType === 'Variable'

    if (op.type === Types.BGP || op.type === Types.PATH || isGraphVar) {
      return algebraFactory.createJoin([op, algebraFactory.createValues(variables, [row])])
    }

    return op
  })
}

function prebind ({ bindings, factory, query }) {
  const parsed = new Parser().parse(query)
  const operation = toAlgebra(parsed, { quads: true, blankToVariable: true, dataFactory: factory })

  bindings = Object.fromEntries(Object.entries(bindings).filter(([, term]) => term))

  if (Object.keys(bindings).length === 0) {
    return operation
  }

  checkPreBindingRestrictions(operation, new Set(Object.keys(bindings)))

  return insertValues(operation, bindings, factory)
}

async function select ({ bindings, dataset, factory, query }) {
  const store = new DatasetSource(dataset)
  const engine = new QueryEngine()
  const operation = prebind({ bindings, factory, query })

  const stream = await engine.queryBindings(operation, { sources: [store] })

  const rows = []

  for await (const row of stream) {
    const object = {}

    for (const [key, value] of [...row]) {
      object[key.value] = unscopeTerm(value, factory)
    }

    rows.push(object)
  }

  return rows
}

function stringifyPath (path) {
  if (!path) {
    return null
  }

  return path.map(pathStep => {
    let sparqlPath = ''

    if (pathStep.start === 'object' && pathStep.end === 'subject') {
      sparqlPath += '^'
    }

    sparqlPath += pathStep.predicates.map(p => `<${p.value}>`).join('|')

    if (pathStep.quantifier === 'oneOrMore') {
      sparqlPath += '+'
    } else if (pathStep.quantifier === 'zeroOrMore') {
      sparqlPath += '*'
    } else if (pathStep.quantifier === 'zeroOrOne') {
      sparqlPath += '?'
    }

    return sparqlPath
  }).join('/')
}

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

class DatasetSource {
  constructor (dataset) {
    this.dataset = dataset
  }

  match (subject, predicate, object, graph) {
    return Readable.from(this.dataset.match(subject, predicate, object, graph))
  }
}

export {
  select,
  stringifyPath,
  stringifyPrefixes
}
