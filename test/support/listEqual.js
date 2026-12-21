import { strictEqual } from 'assert'
import toNT from '@rdfjs/to-ntriples'

function listEqual (actual, expected, { ignoreOrder = false } = {}) {
  let actualStrs = actual.map(a => toNT(a))
  let expectedStrs = expected.map(b => toNT(b))

  if (ignoreOrder) {
    actualStrs = actualStrs.sort()
    expectedStrs = expectedStrs.sort()
  }

  strictEqual(actualStrs.join('\n'), expectedStrs.join('\n'))
}

export default listEqual
