import { strictEqual } from 'assert'
import grapoi from 'grapoi'
import { describe, it } from 'mocha'
import Validator from '../Validator.js'
import factory from './support/factory.js'
import { ex, rdf, sh, xsd } from './support/namespaces.js'

function createShapes () {
  return factory.dataset([
    factory.quad(ex.ShapeA, rdf.type, sh.NodeShape),
    factory.quad(ex.ShapeA, sh.targetClass, ex.ClassA),
    factory.quad(ex.ShapeA, sh.property, ex.PropertyA),
    factory.quad(ex.PropertyA, sh.path, ex.propertyA),
    factory.quad(ex.PropertyA, sh.minCount, factory.literal('1', xsd.integer)),
    factory.quad(ex.ShapeB, rdf.type, sh.NodeShape),
    factory.quad(ex.ShapeB, sh.targetClass, ex.ClassB),
    factory.quad(ex.ShapeB, sh.property, ex.PropertyB),
    factory.quad(ex.PropertyB, sh.path, ex.propertyB),
    factory.quad(ex.PropertyB, sh.minCount, factory.literal('1', xsd.integer)),
    factory.quad(ex.ShapeC, sh.property, ex.PropertyA)
  ])
}

function createData () {
  return factory.dataset([
    factory.quad(ex.a, rdf.type, ex.ClassA),
    factory.quad(ex.b, rdf.type, ex.ClassB)
  ])
}

function focusNodes (report) {
  return report.results.map(result => result.focusNode.term.value).sort()
}

describe('Validator', () => {
  describe('.validate', () => {
    it('should validate all shapes if no shapes are given', async () => {
      const validator = new Validator(createShapes(), { factory })

      const report = await validator.validate({ dataset: createData() })

      strictEqual(report.conforms, false)
      strictEqual(report.results.length, 2)
    })

    it('should validate only the given shapes', async () => {
      const validator = new Validator(createShapes(), { factory })

      const report = await validator.validate({ dataset: createData() }, [{ terms: [ex.ShapeA] }])

      strictEqual(report.results.length, 1)
      strictEqual(focusNodes(report)[0], ex.a.value)
    })

    it('should validate the shapes of a grapoi pointer', async () => {
      const shapes = createShapes()
      const validator = new Validator(shapes, { factory })
      const ptr = grapoi({ dataset: shapes, factory, terms: [ex.ShapeA, ex.ShapeB] })

      const report = await validator.validate({ dataset: createData() }, ptr)

      strictEqual(report.results.length, 2)
    })

    it('should validate all terms of a shape object with multiple terms', async () => {
      const validator = new Validator(createShapes(), { factory })

      const report = await validator.validate({ dataset: createData() }, [{ terms: [ex.ShapeA, ex.ShapeB] }])

      strictEqual(report.results.length, 2)
    })

    it('should accept shapes without type or target that exist in the shapes graph', async () => {
      const validator = new Validator(createShapes(), { factory })

      const report = await validator.validate({ dataset: createData(), terms: [ex.b] }, [{ terms: [ex.ShapeC] }])

      strictEqual(report.results.length, 1)
      strictEqual(focusNodes(report)[0], ex.b.value)
    })

    it('should conform if an empty list of shapes is given', async () => {
      const validator = new Validator(createShapes(), { factory })

      const report = await validator.validate({ dataset: createData() }, [{ terms: [] }])

      strictEqual(report.conforms, true)
      strictEqual(report.results.length, 0)
    })

    it('should ignore shapes that do not exist', async () => {
      const validator = new Validator(createShapes(), { factory })

      const report = await validator.validate({ dataset: createData() }, [{ terms: [ex.ShapeA, ex.Unknown] }])

      strictEqual(report.results.length, 1)
      strictEqual(focusNodes(report)[0], ex.a.value)
    })
  })
})
