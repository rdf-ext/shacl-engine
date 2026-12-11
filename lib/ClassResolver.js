import TermMap from '@rdfjs/term-map'
import TermSet from '@rdfjs/term-set'
import * as ns from './namespaces.js'

class ClassResolver {
  constructor ({ datasets }) {
    this.datasets = [...new Set(datasets.filter(Boolean))]
    this.subClassCache = new TermMap()
    this.superClassCache = new TermMap()
  }

  subClasses (classes) {
    return this._resolve(classes, this.subClassCache, term => this._match(null, term), quad => quad.subject)
  }

  superClasses (classes) {
    return this._resolve(classes, this.superClassCache, term => this._match(term, null), quad => quad.object)
  }

  * _match (subject, object) {
    for (const dataset of this.datasets) {
      yield * dataset.match(subject, ns.rdfs.subClassOf, object)
    }
  }

  _resolve (classes, cache, match, next) {
    const resolved = new TermSet()

    for (const term of classes) {
      let closure = cache.get(term)

      if (!closure) {
        closure = new TermSet()

        const queue = [term]

        while (queue.length > 0) {
          const current = queue.pop()

          if (closure.has(current)) {
            continue
          }

          closure.add(current)

          for (const quad of match(current)) {
            queue.push(next(quad))
          }
        }

        cache.set(term, closure)
      }

      for (const resolvedTerm of closure) {
        resolved.add(resolvedTerm)
      }
    }

    return resolved
  }

  static fromEngine (engine, dataset) {
    const datasets = [dataset]

    if (engine.options.subClassOfInShapesGraph) {
      datasets.push(engine.shapesPtr.dataset)
    }

    return new ClassResolver({ datasets })
  }
}

export default ClassResolver
