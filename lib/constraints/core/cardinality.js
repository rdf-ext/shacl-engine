import { toNonNegativeInteger } from '../../datatypes.js'
import * as ns from '../../namespaces.js'

function compileMaxCount (shape, context) {
  const maxCounts = shape.ptr.out([ns.sh.maxCount]).terms.map(term => toNonNegativeInteger(context.datatypes, term, ns.sh.maxCount))
  const maxCount = Math.min(...maxCounts)

  return {
    values: validateMaxCountValues(maxCount)
  }
}

function validateMaxCountValues (maxCount) {
  return context => {
    const count = context.values.length

    context.test(count <= maxCount, ns.sh.MaxCountConstraintComponent, {
      args: { count, maxCount },
      message: [context.factory.literal('More than {$maxCount} values')]
    })
  }
}

function compileMinCount (shape, context) {
  const minCounts = shape.ptr.out([ns.sh.minCount]).terms.map(term => toNonNegativeInteger(context.datatypes, term, ns.sh.minCount))
  const minCount = Math.max(...minCounts)

  return {
    values: validateMinCountValues(minCount)
  }
}

function validateMinCountValues (minCount) {
  return context => {
    const count = context.values.length

    context.test(count >= minCount, ns.sh.MinCountConstraintComponent, {
      args: { count, minCount },
      message: [context.factory.literal('Less than {$minCount} values')]
    })
  }
}

export {
  compileMaxCount,
  compileMinCount
}
