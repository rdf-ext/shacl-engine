import { strictEqual, throws } from 'node:assert'
import factory from '@rdfjs/data-model'
import { describe, it } from 'mocha'
import { Registry } from 'rdf-datatypes/core.js'
import builtins from 'rdf-datatypes/datatypes.js'
import { ebv, equals, lessThan, sameValue } from '../lib/functions/sparql/values.js'
import * as ns from './support/namespaces.js'

const datatypes = new Registry(builtins, { factory })
const literal = (value, type = 'string') => factory.literal(value, ns.xsd[type])

const unknown = value => factory.literal(value, factory.namedNode('http://example.org/unknown'))
const quad = object => factory.quad(factory.namedNode('s'), factory.namedNode('p'), object)
const iri = factory.namedNode('a')
const nan = literal('NaN', 'double')
const one = literal('1', 'integer')
const two = literal('2', 'integer')

describe('SPARQL operators', () => {
  describe('ebv', () => {
    const check = (value, type) => ebv(datatypes, literal(value, type))

    it('should use booleans, numbers and strings', () => {
      strictEqual(check('true', 'boolean'), true)
      strictEqual(check('0', 'boolean'), false)
      strictEqual(check('0', 'byte'), false)
      strictEqual(check('0.0', 'decimal'), false)
      strictEqual(check('0.1', 'decimal'), true)
      strictEqual(check('-0', 'double'), false)
      strictEqual(check('NaN', 'float'), false)
      strictEqual(check('-2E10', 'double'), true)
      strictEqual(check('', 'string'), false)
      strictEqual(check('false', 'token'), true)
    })

    it('should throw for everything else', () => {
      for (const term of [
        literal('a', 'boolean'),
        literal(' 1', 'integer'),
        literal('300', 'byte'),
        literal('2025-08-18', 'date'),
        literal('a', 'anyURI'),
        factory.literal('a', 'en'),
        unknown('a'),
        iri,
        undefined
      ]) {
        throws(() => ebv(datatypes, term), /no effective boolean value/)
      }
    })
  })

  describe('equals', () => {
    it('should compare values and terms', () => {
      strictEqual(equals(datatypes, one, literal('1.0', 'decimal')), true)
      strictEqual(equals(datatypes, one, two), false)
      strictEqual(equals(datatypes, nan, nan), false)
      strictEqual(equals(datatypes, unknown('a'), unknown('a')), true)
      strictEqual(equals(datatypes, literal('a', 'integer'), literal('a', 'integer')), true)
      strictEqual(equals(datatypes, iri, iri), true)
      strictEqual(equals(datatypes, iri, one), false)
      strictEqual(equals(datatypes, quad(one), quad(literal('01', 'integer'))), true)
      strictEqual(equals(datatypes, quad(one), quad(two)), false)
    })

    it('should throw if it can not be decided', () => {
      throws(() => equals(datatypes, unknown('a'), unknown('b')), /cannot compare/)
      throws(() => equals(datatypes, literal(' 1', 'integer'), one), /cannot compare/)
      throws(() => equals(datatypes, one, literal('a', 'integer')), /cannot compare/)
      throws(() => equals(datatypes, quad(unknown('a')), quad(unknown('b'))), /cannot compare/)
    })
  })

  describe('sameValue', () => {
    it('should handle NaN as the same value', () => {
      strictEqual(sameValue(datatypes, nan, nan), true)
      strictEqual(sameValue(datatypes, nan, literal('NaN', 'float')), true)
      strictEqual(sameValue(datatypes, nan, one), false)
      strictEqual(sameValue(datatypes, one, nan), false)
      strictEqual(sameValue(datatypes, quad(nan), quad(nan)), true)
    })

    it('should return false if it can not be decided', () => {
      strictEqual(sameValue(datatypes, unknown('a'), unknown('b')), false)
      strictEqual(sameValue(datatypes, quad(unknown('a')), quad(unknown('b'))), false)
      strictEqual(sameValue(datatypes, literal('a', 'integer'), one), false)
    })
  })

  describe('lessThan', () => {
    it('should compare values', () => {
      strictEqual(lessThan(datatypes, one, two), true)
      strictEqual(lessThan(datatypes, two, one), false)
      strictEqual(lessThan(datatypes, nan, one), false)
      strictEqual(lessThan(datatypes, literal('a', 'token'), literal('b')), true)
      strictEqual(lessThan(datatypes, literal('2024-01-01', 'date'), literal('2024-01-02', 'date')), true)
    })

    it('should throw if there is no order', () => {
      for (const [a, b] of [
        [iri, iri],
        [one, literal('a')],
        [literal('a'), one],
        [literal(' 1', 'integer'), two],
        [literal('P1M', 'duration'), literal('P30D', 'duration')]
      ]) {
        throws(() => lessThan(datatypes, a, b), /cannot compare/)
      }
    })
  })
})
