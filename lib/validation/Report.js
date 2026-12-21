import TermSet from '@rdfjs/term-set'
import { PathList } from 'grapoi'
import once from 'lodash/once.js'
import { booleanTerm } from '../compare.js'
import * as ns from '../namespaces.js'

const defaultConformanceDisallows = new TermSet([ns.sh.Info, ns.sh.Warning, ns.sh.Violation])

class Report {
  constructor ({ details, factory, options, results = [] } = {}) {
    this.details = details
    this.factory = factory
    this.options = options
    this.results = results

    this._conforms = once(() => !this.results.some(result => {
      if (this.options.conformanceDisallows) {
        return this.options.conformanceDisallows.has(result.severity)
      } else {
        return defaultConformanceDisallows.has(result.severity)
      }
    }))

    this._ptr = once(() => this.build())
  }

  get conforms () {
    return this._conforms()
  }

  get dataset () {
    return this.ptr.dataset
  }

  get ptr () {
    return this._ptr()
  }

  get term () {
    return this.ptr.term
  }

  build () {
    const ptr = new PathList({
      dataset: this.factory.dataset(),
      factory: this.factory,
      terms: [this.factory.blankNode()]
    })

    ptr
      .addOut([ns.rdf.type], [ns.sh.ValidationReport])
      .addOut([ns.sh.conformanceDisallows], this.options.conformanceDisallows || [])
      .addOut([ns.sh.conforms], [booleanTerm(this.factory, this.conforms)])

    for (const result of this.results) {
      ptr.addOut([ns.sh.result], [this.factory.blankNode()], resultPtr => {
        result.build(resultPtr, this.options)
      })
    }

    return ptr
  }

  coverage () {
    return this.results.flatMap(result => result.coverage())
  }
}

export default Report
